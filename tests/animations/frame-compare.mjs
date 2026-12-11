import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { startProductionTestServer } from './fixtures/test-server.mjs';
import { loadPlaywright, resolveChromiumExecutable } from './playwright-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REF_URL = process.env.REF_URL || '';
const ARTIFACTS = path.join(__dirname, 'artifacts');
const FRAMES_DIR = path.join(ARTIFACTS, 'frames', 'compare');
const VIDEOS_DIR = path.join(ARTIFACTS, 'videos');
const REPORTS_DIR = path.join(ARTIFACTS, 'reports');
const FFMPEG_BIN = '/home/sysadmin/.cache/ms-playwright/ffmpeg-1013/ffmpeg-linux';

fs.mkdirSync(FRAMES_DIR, { recursive: true });
fs.mkdirSync(VIDEOS_DIR, { recursive: true });
fs.mkdirSync(REPORTS_DIR, { recursive: true });

const { chromium } = loadPlaywright();
const EXECUTABLE_PATH = resolveChromiumExecutable();

/**
 * Extracts a color-normalized binary silhouette mask from a PNG buffer via an offscreen canvas
 * inside Chromium (zero external image-processing dependencies required).
 */
async function computeNormalizedSilhouetteIoU(helperPage, pngA, pngB, mode = 'foreground') {
  const b64A = pngA.toString('base64');
  const b64B = pngB.toString('base64');
  return helperPage.evaluate(
    async ({ a, b, mode }) => {
      const loadImg = (b64) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = `data:image/png;base64,${b64}`;
        });
      const [imgA, imgB] = await Promise.all([loadImg(a), loadImg(b)]);
      const w = Math.min(imgA.width, imgB.width);
      const h = Math.min(imgA.height, imgB.height);
      const getLuma = (img) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        const lumas = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) {
          lumas[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
        }
        return lumas;
      };
      const lA = getLuma(imgA);
      const lB = getLuma(imgB);

      const toMask = (lumas) => {
        // Estimate background luma from corner pixels
        const bg = (lumas[0] + lumas[w - 1] + lumas[(h - 1) * w] + lumas[h * w - 1]) / 4;
        let maxDiff = 1;
        for (let i = 0; i < lumas.length; i++) {
          const d = mode === 'bright' ? lumas[i] - bg : Math.abs(lumas[i] - bg);
          if (d > maxDiff) maxDiff = d;
        }
        const thresh = mode === 'bright' ? maxDiff * 0.55 : maxDiff * 0.35;
        const mask = new Uint8Array(lumas.length);
        let sumX = 0;
        let count = 0;
        for (let i = 0; i < lumas.length; i++) {
          const d = mode === 'bright' ? lumas[i] - bg : Math.abs(lumas[i] - bg);
          if (d >= thresh) {
            mask[i] = 1;
            sumX += i % w;
            count++;
          }
        }
        return { mask, count, centroidX: count ? sumX / count : 0 };
      };

      const mA = toMask(lA);
      const mB = toMask(lB);
      let inter = 0;
      let union = 0;
      for (let i = 0; i < mA.mask.length; i++) {
        if (mA.mask[i] && mB.mask[i]) inter++;
        if (mA.mask[i] || mB.mask[i]) union++;
      }
      return {
        iou: union > 0 ? Number((inter / union).toFixed(4)) : 0,
        centroidDiffPx: Number(Math.abs(mA.centroidX - mB.centroidX).toFixed(2)),
        fillRatioA: Number((mA.count / (w * h)).toFixed(4)),
        fillRatioB: Number((mB.count / (w * h)).toFixed(4)),
      };
    },
    { a: b64A, b: b64B, mode }
  );
}

const server = await startProductionTestServer();
const browser = await chromium.launch({
  headless: true,
  ...(EXECUTABLE_PATH ? { executablePath: EXECUTABLE_PATH } : {}),
});

const report = {
  timestamp: new Date().toISOString(),
  viewport: '1920x1080',
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
  referenceAvailable: Boolean(REF_URL),
  avatarMorphTwoCycles: [],
  waveTwoCycles: [],
  screencastVideo: null,
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const localPage = await ctx.newPage();
  const helperPage = await ctx.newPage();

  // 1. Capture high-FPS screencast of local production build (entrance + wave + morph + app switch)
  const cdp = await ctx.newCDPSession(localPage);
  const castDir = path.join(FRAMES_DIR, 'screencast');
  fs.mkdirSync(castDir, { recursive: true });
  const castFrames = [];
  cdp.on('Page.screencastFrame', async (evt) => {
    const idx = castFrames.length;
    const fPath = path.join(castDir, `frame-${String(idx).padStart(4, '0')}.jpg`);
    fs.writeFileSync(fPath, Buffer.from(evt.data, 'base64'));
    castFrames.push({ idx, ts: evt.metadata.timestamp });
    await cdp.send('Page.screencastFrameAck', { sessionId: evt.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, everyNthFrame: 1 });

  await localPage.goto(`${server.baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
  await localPage.waitForSelector('article[class*="step"]');
  await localPage.waitForTimeout(3200);
  // Trigger interactive client switch during recording
  await localPage.locator('[class*="appsGrid"] > button').nth(1).click();
  await localPage.waitForTimeout(1300);
  await cdp.send('Page.stopScreencast');

  let videoPath = null;
  if (fs.existsSync(FFMPEG_BIN) && castFrames.length >= 10) {
    const mjpegPath = path.join(castDir, 'stream.mjpeg');
    const chunks = castFrames.map((f) => fs.readFileSync(path.join(castDir, `frame-${String(f.idx).padStart(4, '0')}.jpg`)));
    fs.writeFileSync(mjpegPath, Buffer.concat(chunks));
    videoPath = path.join(VIDEOS_DIR, 'local-after-1920x1080.webm');
    try {
      execFileSync(FFMPEG_BIN, [
        '-y',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-r',
        '25',
        '-i',
        mjpegPath,
        '-c:v',
        'libvpx-vp9',
        '-b:v',
        '2M',
        '-deadline',
        'realtime',
        '-cpu-used',
        '8',
        videoPath,
      ], { stdio: 'pipe' });
    } catch (e) {
      console.warn('Video encode skipped:', e.stderr?.toString().slice(-200) || e.message);
      videoPath = null;
    }
  }
  report.screencastVideo = {
    framesCaptured: castFrames.length,
    videoPath: videoPath ? path.relative(path.resolve(__dirname, '../..'), videoPath) : null,
  };

  // Switch back to first client for steady-state comparison
  await localPage.locator('[class*="appsGrid"] > button').nth(0).click();
  await localPage.waitForTimeout(1000);

  // 2. Synchronized frame-by-frame comparison vs live reference (if REF_URL provided)
  if (REF_URL) {
    const refPage = await ctx.newPage();
    await refPage.goto(REF_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await refPage.waitForSelector('.step', { timeout: 15000 });
    await refPage.waitForTimeout(3000);

    // Pause SMIL & CSS halo pulse on both for deterministic frame-locked comparison of #shMorph vs #bentoMorph
    await refPage.evaluate(() => {
      document.getElementById('m3-defs')?.pauseAnimations();
      const face = document.querySelector('.avatar-face');
      if (face) face.textContent = ''; // remove user initial glyph so pure shape silhouette is compared
      const halo = document.querySelector('.avatar-halo');
      if (halo) halo.style.visibility = 'hidden';
    });
    await localPage.evaluate(() => {
      document.getElementById('bento-defs')?.pauseAnimations();
      const face = document.querySelector('[class*="avatarFace"]');
      if (face) face.textContent = '';
      const halo = document.querySelector('[class*="avatarHalo"]');
      if (halo) halo.style.visibility = 'hidden';
    });

    const refAvBox = await refPage.locator('.avatar').boundingBox();
    const locAvBox = await localPage.locator('[class*="avatarWrap"]').boundingBox();

    // 2 full cycles of 17s morph = 0..34s (every 3.4s -> 11 synchronized timestamps)
    for (let step = 0; step <= 10; step++) {
      const sec = Number((step * 3.4).toFixed(2));
      await refPage.evaluate((t) => document.getElementById('m3-defs')?.setCurrentTime(t), sec);
      await localPage.evaluate((t) => document.getElementById('bento-defs')?.setCurrentTime(t), sec);
      await localPage.waitForTimeout(40);

      const refBuf = await refPage.screenshot({
        clip: { x: Math.floor(refAvBox.x), y: Math.floor(refAvBox.y), width: Math.ceil(refAvBox.width), height: Math.ceil(refAvBox.height) },
      });
      const locBuf = await localPage.screenshot({
        clip: { x: Math.floor(locAvBox.x), y: Math.floor(locAvBox.y), width: Math.ceil(locAvBox.width), height: Math.ceil(locAvBox.height) },
      });

      if (step <= 5) {
        fs.writeFileSync(path.join(FRAMES_DIR, `ref-morph-t${sec}s.png`), refBuf);
        fs.writeFileSync(path.join(FRAMES_DIR, `local-morph-t${sec}s.png`), locBuf);
      }

      const cmp = await computeNormalizedSilhouetteIoU(helperPage, refBuf, locBuf, 'foreground');
      report.avatarMorphTwoCycles.push({ tSec: sec, ...cmp });
    }

    // Synchronized 2-cycle comparison of waveFlow (0..12s, every 1.0s -> 13 timestamps)
    const refWaveBox = await refPage.locator('svg.wave').boundingBox();
    const locWaveBox = await localPage.locator('svg[class*="wave"]').boundingBox();

    await refPage.evaluate(() => {
      const a = document.getElementById('waveFlow')?.getAnimations()[0];
      a?.pause();
    });
    await localPage.evaluate(() => {
      const a = document.querySelector('path[class*="waveFlow"]')?.getAnimations()[0];
      a?.pause();
    });

    for (let sec = 0; sec <= 12; sec++) {
      const ms = sec * 1000;
      const refOff = await refPage.evaluate((t) => {
        const el = document.getElementById('waveFlow');
        const a = el?.getAnimations()[0];
        if (a) a.currentTime = t;
        return Number(parseFloat(getComputedStyle(el).strokeDashoffset).toFixed(2));
      }, ms);
      const locOff = await localPage.evaluate((t) => {
        const el = document.querySelector('path[class*="waveFlow"]');
        const a = el?.getAnimations()[0];
        if (a) a.currentTime = t;
        return Number(parseFloat(getComputedStyle(el).strokeDashoffset).toFixed(2));
      }, ms);
      await localPage.waitForTimeout(30);

      const refW = await refPage.screenshot({
        clip: { x: Math.floor(refWaveBox.x), y: Math.floor(refWaveBox.y), width: Math.ceil(refWaveBox.width), height: Math.ceil(refWaveBox.height) },
      });
      const locW = await localPage.screenshot({
        clip: { x: Math.floor(locWaveBox.x), y: Math.floor(locWaveBox.y), width: Math.ceil(locWaveBox.width), height: Math.ceil(locWaveBox.height) },
      });

      if (sec <= 6) {
        fs.writeFileSync(path.join(FRAMES_DIR, `ref-wave-t${sec}s.png`), refW);
        fs.writeFileSync(path.join(FRAMES_DIR, `local-wave-t${sec}s.png`), locW);
      }

      const cmp = await computeNormalizedSilhouetteIoU(helperPage, refW, locW, 'bright');
      report.waveTwoCycles.push({
        tSec: sec,
        refDashoffset: refOff,
        localDashoffset: locOff,
        dashoffsetDiff: Number(Math.abs(refOff - locOff).toFixed(2)),
        ...cmp,
      });
    }
  }

  fs.writeFileSync(path.join(REPORTS_DIR, 'frame-comparison.json'), JSON.stringify(report, null, 2));
  console.log('=== FRAME-BY-FRAME COMPARISON SUMMARY ===');
  console.log('Screencast:', JSON.stringify(report.screencastVideo));
  if (report.avatarMorphTwoCycles.length) {
    const minIoU = Math.min(...report.avatarMorphTwoCycles.map((x) => x.iou));
    const avgIoU = report.avatarMorphTwoCycles.reduce((s, x) => s + x.iou, 0) / report.avatarMorphTwoCycles.length;
    console.log(`Avatar #bentoMorph vs #shMorph (2 full cycles, 11 frames): minIoU=${minIoU.toFixed(4)}, avgIoU=${avgIoU.toFixed(4)}`);
  }
  if (report.waveTwoCycles.length) {
    const maxDashDiff = Math.max(...report.waveTwoCycles.map((x) => x.dashoffsetDiff));
    const minWaveIoU = Math.min(...report.waveTwoCycles.map((x) => x.iou));
    const avgWaveIoU = report.waveTwoCycles.reduce((s, x) => s + x.iou, 0) / report.waveTwoCycles.length;
    console.log(`Wave #waveFlow (2 full cycles, 13 frames): maxDashoffsetDiff=${maxDashDiff}, minBrightMaskIoU=${minWaveIoU.toFixed(4)}, avgBrightMaskIoU=${avgWaveIoU.toFixed(4)}`);
  }
} finally {
  await browser.close();
  await server.close();
}
