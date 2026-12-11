import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { startProductionTestServer } from './fixtures/test-server.mjs';
import { loadPlaywright, resolveChromiumExecutable } from './playwright-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASELINE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/reference-baseline.json'), 'utf8'));
const PHASE = process.env.AUDIT_PHASE || 'current';
const ARTIFACTS_DIR = path.join(__dirname, 'artifacts');
const SNAP_DIR = path.join(ARTIFACTS_DIR, PHASE);
const REPORTS_DIR = path.join(ARTIFACTS_DIR, 'reports');
const VIDEOS_DIR = path.join(ARTIFACTS_DIR, 'videos');
const FRAMES_DIR = path.join(ARTIFACTS_DIR, 'frames', PHASE);

fs.mkdirSync(SNAP_DIR, { recursive: true });
fs.mkdirSync(REPORTS_DIR, { recursive: true });
fs.mkdirSync(VIDEOS_DIR, { recursive: true });
fs.mkdirSync(FRAMES_DIR, { recursive: true });

const { chromium } = loadPlaywright();
const EXECUTABLE_PATH = resolveChromiumExecutable();

let serverHandle = null;
let baseUrl = process.env.TEST_BASE_URL || '';
let browser = null;

const auditReport = {
  phase: PHASE,
  timestamp: new Date().toISOString(),
  targetUrl: '',
  checks: {},
};

// --- Geometry helper: sample polar profile of an SVG path (supports M, L, C, Q, Z) ---
function sampleSvgPathPolar72(d) {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
  const pts = [];
  let i = 0;
  let cmd = '';
  let cur = [0, 0];
  let start = [0, 0];

  const evalCubic = (p0, p1, p2, p3, t) => {
    const mt = 1 - t;
    return [
      mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
      mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
    ];
  };

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
    }
    if (cmd === 'M') {
      cur = [Number(tokens[i++]), Number(tokens[i++])];
      start = [...cur];
      pts.push(cur);
      cmd = 'L';
    } else if (cmd === 'L') {
      const next = [Number(tokens[i++]), Number(tokens[i++])];
      for (let s = 1; s <= 4; s++) {
        pts.push([cur[0] + (next[0] - cur[0]) * (s / 4), cur[1] + (next[1] - cur[1]) * (s / 4)]);
      }
      cur = next;
    } else if (cmd === 'C') {
      const p1 = [Number(tokens[i++]), Number(tokens[i++])];
      const p2 = [Number(tokens[i++]), Number(tokens[i++])];
      const p3 = [Number(tokens[i++]), Number(tokens[i++])];
      for (let s = 1; s <= 8; s++) {
        pts.push(evalCubic(cur, p1, p2, p3, s / 8));
      }
      cur = p3;
    } else if (cmd === 'Q') {
      const p1 = [Number(tokens[i++]), Number(tokens[i++])];
      const p2 = [Number(tokens[i++]), Number(tokens[i++])];
      for (let s = 1; s <= 6; s++) {
        const t = s / 6;
        const mt = 1 - t;
        pts.push([
          mt * mt * cur[0] + 2 * mt * t * p1[0] + t * t * p2[0],
          mt * mt * cur[1] + 2 * mt * t * p1[1] + t * t * p2[1],
        ]);
      }
      cur = p2;
    } else if (cmd === 'Z' || cmd === 'z') {
      cur = [...start];
    } else {
      i++;
    }
  }

  const bins = 72;
  const sums = new Array(bins).fill(0);
  const counts = new Array(bins).fill(0);
  for (const [x, y] of pts) {
    let ang = Math.atan2(y - 0.5, x - 0.5);
    if (ang < 0) ang += Math.PI * 2;
    const idx = Math.min(bins - 1, Math.floor((ang / (Math.PI * 2)) * bins));
    sums[idx] += Math.hypot(x - 0.5, y - 0.5);
    counts[idx]++;
  }
  return sums.map((s, idx) => (counts[idx] ? s / counts[idx] : 0.45));
}

// Radial IoU between two 72-bin polar profiles (rotation-preserving area overlap)
function polarIoU(profA, profB) {
  let inter = 0;
  let union = 0;
  for (let i = 0; i < profA.length; i++) {
    const rA = profA[i];
    const rB = profB[i];
    const rMin = Math.min(rA, rB);
    const rMax = Math.max(rA, rB);
    inter += rMin * rMin;
    union += rMax * rMax;
  }
  return union > 0 ? inter / union : 0;
}

// Helper: query elements by CSS module class prefix
const SEL = {
  blobA: '[class*="blobA"]',
  blobB: '[class*="blobB"]',
  blobC: '[class*="blobC"]',
  blobD: '[class*="blobD"]',
  blobE: '[class*="blobE"]',
  topbar: 'header[class*="topbar"]',
  brandMark: '[class*="brandMark"]',
  eqBar: '[class*="eqBar"]',
  hero: '[class*="hero_"]',
  heroShape: '[class*="heroShape"]',
  avatarWrap: '[class*="avatarWrap"]',
  avatarHalo: '[class*="avatarHalo"]',
  avatarFace: '[class*="avatarFace"]',
  username: 'h2[class*="username"]',
  statusChip: '[class*="statusChip"]',
  trafficBlock: '[class*="trafficBlock"]',
  trafficUsed: '[class*="trafficUsed"]',
  waveSvg: 'svg[class*="wave"]',
  waveTrack: 'path[class*="waveTrack"]',
  waveFlow: 'path[class*="waveFlow"]',
  waveFill: 'path[class*="waveFill"]',
  tile: '[class*="tiles"] > [class*="tile"]',
  expiry: '[class*="expiry_"]',
  expiryShape: '[class*="expiryShape"]',
  installHead: '[class*="installHead"]',
  platTabs: '[class*="platTabs"]',
  plat: 'button[role="tab"]',
  platCheck: '[class*="platCheck"]',
  appCard: '[class*="appsGrid"] > button',
  step: 'article[class*="step"]',
  stepShape: '[class*="stepShape"]',
  btnTonal: 'button[class*="btnTonal"]',
  actionBtn: 'button[class*="actionBtn"]',
  fab: 'button[class*="fab"]',
};

async function createPage(viewport = { width: 1920, height: 1080 }, options = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    reducedMotion: options.reducedMotion || 'no-preference',
    ...(options.recordVideo ? { recordVideo: { dir: VIDEOS_DIR, size: viewport } } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on('requestfailed', (req) => {
    errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText})`);
  });
  return { context, page, errors };
}

before(async () => {
  if (!baseUrl) {
    serverHandle = await startProductionTestServer();
    baseUrl = serverHandle.baseUrl;
  }
  auditReport.targetUrl = baseUrl;
  browser = await chromium.launch({
    headless: true,
    ...(EXECUTABLE_PATH ? { executablePath: EXECUTABLE_PATH } : {}),
  });
});

after(async () => {
  fs.writeFileSync(path.join(REPORTS_DIR, `audit-${PHASE}.json`), JSON.stringify(auditReport, null, 2));
  if (browser) await browser.close();
  if (serverHandle) await serverHandle.close();
});

describe('Remnawave Subscription Page — Comprehensive Animation Audit', () => {
  test('1. All infinite CSS keyframe animations are genuinely running in Web Animations API with exact durations and real motion', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Animation.enable');
    const cdpStarted = [];
    cdp.on('Animation.animationStarted', (evt) => {
      cdpStarted.push({
        name: evt.animation.name,
        type: evt.animation.type,
        duration: evt.animation.source?.duration,
      });
    });

    await page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
    await page.waitForSelector(SEL.step, { timeout: 10000 });
    await page.waitForTimeout(2600);

    await page.screenshot({ path: path.join(SNAP_DIR, 'desktop-1920x1080.png') });

    const animState = await page.evaluate((selectors) => {
      const inspect = (sel) => {
        const els = Array.from(document.querySelectorAll(sel));
        return els.map((el) => {
          const cs = getComputedStyle(el);
          const anims = el.getAnimations().map((a) => ({
            name: a.animationName || a.transitionProperty || a.id,
            playState: a.playState,
            duration: a.effect?.getTiming?.().duration,
            iterations: a.effect?.getTiming?.().iterations,
            delay: a.effect?.getTiming?.().delay,
            currentTime: a.currentTime,
            keyframes: a.effect?.getKeyframes?.().map((k) => ({
              offset: k.offset,
              easing: k.easing,
              transform: k.transform,
              opacity: k.opacity,
              strokeDashoffset: k.strokeDashoffset,
            })),
          }));
          return {
            cls: typeof el.className === 'string' ? el.className : (el.className?.baseVal || ''),
            cssAnimName: cs.animationName,
            transform: cs.transform,
            opacity: parseFloat(cs.opacity),
            strokeDashoffset: cs.strokeDashoffset,
            runningAnims: anims.filter((a) => a.playState === 'running'),
            allAnims: anims,
          };
        });
      };

      return {
        totalRunningAnimations: document.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
        blobA: inspect(selectors.blobA)[0] || null,
        blobB: inspect(selectors.blobB)[0] || null,
        blobD: inspect(selectors.blobD)[0] || null,
        blobE: inspect(selectors.blobE)[0] || null,
        heroShape: inspect(selectors.heroShape)[0] || null,
        avatarHalo: inspect(selectors.avatarHalo)[0] || null,
        waveFlow: inspect(selectors.waveFlow)[0] || null,
        expiryShape: inspect(selectors.expiryShape)[0] || null,
        stepShapes: inspect(selectors.stepShape),
      };
    }, SEL);

    // Wait 700ms and re-read live transform/opacity/dashoffset to prove actual real-time motion
    await page.waitForTimeout(700);
    const animStateLater = await page.evaluate((selectors) => ({
      blobA: getComputedStyle(document.querySelector(selectors.blobA)).transform,
      blobB: getComputedStyle(document.querySelector(selectors.blobB)).transform,
      heroShape: getComputedStyle(document.querySelector(selectors.heroShape)).transform,
      avatarHaloOpacity: parseFloat(getComputedStyle(document.querySelector(selectors.avatarHalo)).opacity),
      avatarHaloTransform: getComputedStyle(document.querySelector(selectors.avatarHalo)).transform,
      expiryShape: getComputedStyle(document.querySelector(selectors.expiryShape)).transform,
      waveDashoffset: parseFloat(getComputedStyle(document.querySelector(selectors.waveFlow)).strokeDashoffset),
    }), SEL);

    auditReport.checks.infiniteCssAnimations = {
      totalRunningAnimations: animState.totalRunningAnimations,
      cdpStartedCount: cdpStarted.length,
      durations: {
        blobA: animState.blobA?.runningAnims[0]?.duration ?? null,
        blobB: animState.blobB?.runningAnims[0]?.duration ?? null,
        blobD: animState.blobD?.runningAnims[0]?.duration ?? null,
        blobE: animState.blobE?.runningAnims[0]?.duration ?? null,
        heroShape: animState.heroShape?.runningAnims[0]?.duration ?? null,
        avatarHalo: animState.avatarHalo?.runningAnims[0]?.duration ?? null,
        waveFlow: animState.waveFlow?.runningAnims[0]?.duration ?? null,
        expiryShape: animState.expiryShape?.runningAnims[0]?.duration ?? null,
        stepShapes: animState.stepShapes.map((s) => s.runningAnims[0]?.duration ?? null),
      },
      motionChanged: {
        blobA: animState.blobA?.transform !== animStateLater.blobA,
        heroShape: animState.heroShape?.transform !== animStateLater.heroShape,
        avatarHalo: animState.avatarHalo?.transform !== animStateLater.avatarHaloTransform,
        expiryShape: animState.expiryShape?.transform !== animStateLater.expiryShape,
        waveFlow: parseFloat(animState.waveFlow?.strokeDashoffset || '0') !== animStateLater.waveDashoffset,
      },
      errors,
    };

    await context.close();

    assert.equal(errors.length, 0, `Unexpected browser errors: ${errors.join('; ')}`);
    assert.ok(animState.blobA?.runningAnims.length > 0, 'blobA CSS animation is NOT running in Web Animations API (likely hashed keyframe mismatch)');
    assert.equal(animState.blobA.runningAnims[0].duration, BASELINE.cssAnimations.blobA.durationMs, 'blobA duration must be 30000ms');
    assert.ok(animState.blobB?.runningAnims.length > 0, 'blobB CSS animation is NOT running');
    assert.equal(animState.blobB.runningAnims[0].duration, BASELINE.cssAnimations.blobB.durationMs, 'blobB duration must be 36000ms');
    assert.ok(animState.blobD?.runningAnims.length > 0, 'blobD CSS animation is NOT running');
    assert.equal(animState.blobD.runningAnims[0].duration, BASELINE.cssAnimations.blobD.durationMs, 'blobD duration must be 19000ms');
    assert.ok(animState.blobE?.runningAnims.length > 0, 'blobE CSS animation is NOT running');
    assert.equal(animState.blobE.runningAnims[0].duration, BASELINE.cssAnimations.blobE.durationMs, 'blobE duration must be 23000ms');

    assert.ok(animState.heroShape?.runningAnims.length > 0, 'heroShape CSS sway animation is NOT running');
    assert.equal(animState.heroShape.runningAnims[0].duration, BASELINE.cssAnimations.heroShape.durationMs, 'heroShape duration must be 20000ms');
    assert.notEqual(animState.heroShape.transform, animStateLater.heroShape, 'heroShape transform must change over time');

    assert.ok(animState.avatarHalo?.runningAnims.length > 0, 'avatarHalo CSS pulse animation is NOT running');
    assert.equal(animState.avatarHalo.runningAnims[0].duration, BASELINE.cssAnimations.avatarHaloPulse.durationMs, 'avatarHalo pulse duration must be 6000ms');
    assert.notEqual(animState.avatarHalo.transform, animStateLater.avatarHaloTransform, 'avatarHalo scale must pulse over time');

    assert.ok(animState.waveFlow?.runningAnims.length > 0, 'waveFlow CSS dash animation is NOT running');
    assert.equal(animState.waveFlow.runningAnims[0].duration, BASELINE.cssAnimations.waveFlow.durationMs, 'waveFlow duration must be 6000ms');

    assert.ok(animState.expiryShape?.runningAnims.length > 0, 'expiryShape CSS swayr animation is NOT running');
    assert.equal(animState.expiryShape.runningAnims[0].duration, BASELINE.cssAnimations.expiryShape.durationMs, 'expiryShape duration must be 21000ms');
    assert.notEqual(animState.expiryShape.transform, animStateLater.expiryShape, 'expiryShape transform must change over time');

    const stepDurs = animState.stepShapes.map((s) => s.runningAnims[0]?.duration ?? null);
    assert.ok(stepDurs.includes(22000), `Expected install stepShape 22000ms, got ${JSON.stringify(stepDurs)}`);
    assert.ok(stepDurs.includes(24000), `Expected add stepShape 24000ms, got ${JSON.stringify(stepDurs)}`);
    assert.ok(stepDurs.includes(25000), `Expected connect stepShape 25000ms, got ${JSON.stringify(stepDurs)}`);
  });

  test('2. Brand equalizer fallback runs 4 staggered bars (1100ms, 0/180/360/540ms, center origin, scaleY 0.3..1)', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 });
    await page.goto(`${baseUrl}/no-logo`, { waitUntil: 'networkidle' });
    await page.waitForSelector(SEL.eqBar, { timeout: 10000 });

    const eq = await page.evaluate((sel) => {
      return Array.from(document.querySelectorAll(sel)).map((el) => {
        const cs = getComputedStyle(el);
        const anim = el.getAnimations().find((a) => a.playState === 'running');
        const kfs = anim?.effect?.getKeyframes?.() || [];
        return {
          running: !!anim,
          duration: anim?.effect?.getTiming?.().duration ?? null,
          delay: anim?.effect?.getTiming?.().delay ?? null,
          transformOrigin: cs.transformOrigin,
          heightPx: parseFloat(cs.height),
          keyframes: kfs.map((k) => k.transform),
        };
      });
    }, SEL.eqBar);

    auditReport.checks.brandEqualizer = eq;
    await context.close();

    assert.equal(errors.length, 0);
    assert.equal(eq.length, 4, 'Expected 4 equalizer bars');
    const expectedDelays = BASELINE.cssAnimations.brandEqualizer.delaysMs;
    eq.forEach((bar, idx) => {
      assert.ok(bar.running, `Equalizer bar ${idx} is NOT running`);
      assert.equal(bar.duration, 1100, `Bar ${idx} duration must be 1100ms`);
      assert.equal(bar.delay, expectedDelays[idx], `Bar ${idx} delay must be ${expectedDelays[idx]}ms`);
      assert.ok(
        bar.keyframes.some((t) => typeof t === 'string' && /scaleY\(0\.3\)/.test(t)),
        `Bar ${idx} must scaleY(0.3) at min, got ${JSON.stringify(bar.keyframes)}`
      );
      const originY = parseFloat(bar.transformOrigin.split(' ')[1]);
      assert.ok(
        Math.abs(originY - bar.heightPx / 2) <= 1.5,
        `Equalizer bar transformOrigin Y should be centered (~${bar.heightPx / 2}px), got ${bar.transformOrigin}`
      );
    });
  });

  test('3. Wavy traffic line (unlimited): exact geometry, velocity (-100 u/s), left-to-right motion, and 2-cycle visual continuity', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 });
    await page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
    await page.waitForSelector(SEL.waveFlow, { timeout: 10000 });
    await page.waitForTimeout(2200);

    // Measure geometry and real-time velocity over 1.8s
    const waveMetrics = await page.evaluate((sel) => {
      return new Promise((resolve) => {
        const el = document.querySelector(sel);
        const totalLength = el.getTotalLength();
        const cs0 = getComputedStyle(el);
        const samples = [];
        const t0 = performance.now();
        function tick() {
          const dt = performance.now() - t0;
          samples.push({ t: Math.round(dt), offset: parseFloat(getComputedStyle(el).strokeDashoffset) });
          if (dt < 1800) requestAnimationFrame(tick);
          else resolve({ totalLength, strokeDasharray: cs0.strokeDasharray, samples });
        }
        requestAnimationFrame(tick);
      });
    }, SEL.waveFlow);

    // Capture wave frames 0ms, +400ms, +800ms to prove visual bright segment travel
    const waveBox = await page.locator(SEL.waveSvg).boundingBox();
    const clip = {
      x: Math.max(0, Math.floor(waveBox.x)),
      y: Math.max(0, Math.floor(waveBox.y)),
      width: Math.ceil(waveBox.width),
      height: Math.ceil(waveBox.height),
    };
    const wf0 = await page.screenshot({ clip });
    await page.waitForTimeout(450);
    const wf1 = await page.screenshot({ clip });
    await page.waitForTimeout(450);
    const wf2 = await page.screenshot({ clip });
    fs.writeFileSync(path.join(FRAMES_DIR, 'wave-t0.png'), wf0);
    fs.writeFileSync(path.join(FRAMES_DIR, 'wave-t450.png'), wf1);
    fs.writeFileSync(path.join(FRAMES_DIR, 'wave-t900.png'), wf2);

    // Verify 2-cycle continuity using Web Animations API currentTime scrub (0s -> 12s)
    const twoCycleCheck = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const anim = el.getAnimations().find((a) => a.playState === 'running');
      if (!anim) return { ok: false, reason: 'no running animation' };
      const points = [];
      for (const tMs of [0, 1500, 3000, 4500, 6000, 7500, 9000, 10500, 11990]) {
        anim.currentTime = tMs;
        points.push({ tMs, offset: Number(parseFloat(getComputedStyle(el).strokeDashoffset).toFixed(2)) });
      }
      return { ok: true, points };
    }, SEL.waveFlow);

    // Unwrap modulo-600 delta across real-time samples
    let unwrappedDelta = 0;
    for (let i = 1; i < waveMetrics.samples.length; i++) {
      let d = waveMetrics.samples[i].offset - waveMetrics.samples[i - 1].offset;
      if (d > 300) d -= 600;
      if (d < -300) d += 600;
      unwrappedDelta += d;
    }
    const elapsedSec = (waveMetrics.samples[waveMetrics.samples.length - 1].t - waveMetrics.samples[0].t) / 1000;
    const velocityPerSec = elapsedSec > 0 ? unwrappedDelta / elapsedSec : 0;

    auditReport.checks.waveUnlimited = {
      totalLength: Number(waveMetrics.totalLength.toFixed(2)),
      strokeDasharray: waveMetrics.strokeDasharray,
      velocityPerSec: Number(velocityPerSec.toFixed(2)),
      visualChanged0vs450: !wf0.equals(wf1),
      visualChanged450vs900: !wf1.equals(wf2),
      twoCycleCheck,
    };
    await context.close();

    assert.equal(errors.length, 0);
    assert.ok(
      Math.abs(waveMetrics.totalLength - BASELINE.cssAnimations.waveFlow.pathTotalLength) <= BASELINE.tolerances.wavePathLength,
      `Wave path length ${waveMetrics.totalLength} out of tolerance vs ${BASELINE.cssAnimations.waveFlow.pathTotalLength}`
    );
    assert.match(waveMetrics.strokeDasharray, /^26(px)?,\s*74(px)?$|^26\s+74$/, `Expected stroke-dasharray 26 74, got ${waveMetrics.strokeDasharray}`);
    assert.ok(
      Math.abs(velocityPerSec - BASELINE.cssAnimations.waveFlow.velocityPerSec) <= BASELINE.tolerances.waveVelocityPerSec,
      `Wave velocity ${velocityPerSec.toFixed(2)} u/s does not match reference -100 ± 6 u/s`
    );
    assert.ok(!wf0.equals(wf1) && !wf1.equals(wf2), 'Wave bright segments did not visually move between frames');
    assert.ok(twoCycleCheck.ok, `2-cycle continuity check failed: ${twoCycleCheck.reason}`);
    // At t=3000ms and t=9000ms (mid of cycle 1 and cycle 2), offset must be ~ -300
    const p3000 = twoCycleCheck.points.find((p) => p.tMs === 3000);
    const p9000 = twoCycleCheck.points.find((p) => p.tMs === 9000);
    assert.ok(Math.abs(p3000.offset - -300) <= 5, `Cycle 1 midpoint expected -300, got ${p3000.offset}`);
    assert.ok(Math.abs(p9000.offset - -300) <= 5, `Cycle 2 midpoint expected -300, got ${p9000.offset}`);
  });

  test('4. Capped traffic wave: waveFlow keeps running at 0.35 opacity, fill reveals after 350ms over 1400ms, and trafficUsed counts up', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 });

    await page.addInitScript((selectors) => {
      window.__cappedTrace = [];
      let t0 = null;
      function sample() {
        const usedEl = document.querySelector(selectors.trafficUsed);
        const waveSvg = document.querySelector(selectors.waveSvg);
        if (!usedEl || !waveSvg) {
          requestAnimationFrame(sample);
          return;
        }
        if (t0 === null) t0 = performance.now();
        const dt = Math.round(performance.now() - t0);
        const clipRect = waveSvg.querySelector('clipPath rect');
        const flow = document.querySelector(selectors.waveFlow);
        const fill = document.querySelector(selectors.waveFill);
        window.__cappedTrace.push({
          t: dt,
          usedText: usedEl.textContent?.trim(),
          clipWidth: clipRect ? parseFloat(clipRect.getAttribute('width') || '0') : null,
          fillClipPath: fill ? getComputedStyle(fill).clipPath : null,
          flowOpacity: flow ? parseFloat(getComputedStyle(flow).opacity) : null,
          flowRunning: flow ? flow.getAnimations().some((a) => a.playState === 'running') : false,
        });
        if (dt < 2400) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }, SEL);

    await page.goto(`${baseUrl}/capped-warn`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2600);
    await page.screenshot({ path: path.join(SNAP_DIR, 'capped-warn-1920x1080.png') });

    const trace = await page.evaluate(() => window.__cappedTrace);
    const uniqueUsedTexts = [...new Set(trace.map((x) => x.usedText).filter(Boolean))];
    const early = trace.find((x) => x.t >= 50 && x.t <= 220) || trace[0];
    const mid = trace.find((x) => x.t >= 850 && x.t <= 1150);
    const late = trace[trace.length - 1];

    auditReport.checks.waveCapped = {
      sampleCount: trace.length,
      uniqueUsedTextsCount: uniqueUsedTexts.length,
      firstUsedText: uniqueUsedTexts[0],
      lastUsedText: uniqueUsedTexts[uniqueUsedTexts.length - 1],
      early,
      mid,
      late,
    };
    await context.close();

    assert.equal(errors.length, 0);
    assert.ok(late.flowRunning, 'Capped mode must keep waveFlow running continuously');
    assert.ok(
      late.flowOpacity !== null && Math.abs(late.flowOpacity - BASELINE.cappedTrafficReveal.waveFlowOpacity) <= 0.08,
      `Capped waveFlow opacity expected ~0.35, got ${late.flowOpacity}`
    );
    assert.ok(
      uniqueUsedTexts.length >= 6,
      `trafficUsed should smoothly count up from 0 to 64.00 GiB (observed only ${uniqueUsedTexts.length} unique values: ${JSON.stringify(uniqueUsedTexts)})`
    );
    assert.equal(late.usedText, '64.00 GiB', 'Final trafficUsed must preserve exact Remnawave formatted value');
    // Check clip width starts near 0, rises in mid, ends near 240 * 0.64 = 153.6
    assert.ok(early.clipWidth !== null && early.clipWidth < 15, `Capped wave clipRect should start near 0 before 350ms delay, got ${early.clipWidth}`);
    assert.ok(mid && mid.clipWidth > 40 && mid.clipWidth < 145, `Capped wave clipRect at ~1000ms should be mid-reveal (40..145), got ${mid?.clipWidth}`);
    assert.ok(Math.abs(late.clipWidth - 153.6) <= 3.5, `Final capped clipRect width expected ~153.6, got ${late.clipWidth}`);
  });

  test('5. SVG ClipPath SMIL morphing (#bentoMorph, #bentoFlow, #bentoFlow2): exact periods, splines, cubic Beziers, silhouette IoU, and live pixel morph', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 });
    await page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
    await page.waitForSelector(SEL.avatarFace, { timeout: 10000 });
    await page.waitForTimeout(2600);

    const defsInfo = await page.evaluate((selectors) => {
      const getCp = (id) => {
        const cp = document.getElementById(id);
        if (!cp) return null;
        const p = cp.querySelector('path');
        const anim = cp.querySelector('animate');
        return {
          id,
          d: p?.getAttribute('d') || '',
          hasCubicBezier: /C/i.test(p?.getAttribute('d') || ''),
          animate: anim
            ? {
                attributeName: anim.getAttribute('attributeName'),
                dur: anim.getAttribute('dur'),
                repeatCount: anim.getAttribute('repeatCount'),
                calcMode: anim.getAttribute('calcMode'),
                keyTimes: anim.getAttribute('keyTimes'),
                keySplines: anim.getAttribute('keySplines'),
                values: (anim.getAttribute('values') || '').split(';').map((s) => s.trim()).filter(Boolean),
              }
            : null,
        };
      };
      return {
        bentoMorph: getCp('bentoMorph'),
        bentoFlow: getCp('bentoFlow'),
        bentoFlow2: getCp('bentoFlow2'),
        avatarFaceClip: getComputedStyle(document.querySelector(selectors.avatarFace)).clipPath,
        avatarHaloClip: getComputedStyle(document.querySelector(selectors.avatarHalo)).clipPath,
        brandMarkClip: getComputedStyle(document.querySelector(selectors.brandMark)).clipPath,
        heroShapeClip: getComputedStyle(document.querySelector(selectors.heroShape)).clipPath,
        expiryShapeClip: getComputedStyle(document.querySelector(selectors.expiryShape)).clipPath,
      };
    }, SEL);

    // Compute polar silhouette IoU of every keyframe against reference-baseline.json
    const computeShapeIoUs = (localCp, refKey) => {
      const refProfiles = BASELINE.smilShapes[refKey].polarProfiles72;
      if (!localCp?.animate?.values?.length) return [];
      return localCp.animate.values.map((val, idx) => {
        const refProf = refProfiles[idx] || refProfiles[0];
        const localProf = sampleSvgPathPolar72(val);
        return Number(polarIoU(localProf, refProf).toFixed(4));
      });
    };

    const morphIoUs = computeShapeIoUs(defsInfo.bentoMorph, 'shMorph');
    const flowIoUs = computeShapeIoUs(defsInfo.bentoFlow, 'shFlow');
    const flow2IoUs = computeShapeIoUs(defsInfo.bentoFlow2, 'shFlow2');

    // Capture live avatar, brandMark, heroShape frames across 3s to confirm actual visual rendering changes
    const boxes = await page.evaluate((selectors) => {
      const box = (s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { x: Math.max(0, Math.floor(r.x)), y: Math.max(0, Math.floor(r.y)), width: Math.ceil(r.width), height: Math.ceil(r.height) };
      };
      const heroR = document.querySelector(selectors.hero).getBoundingClientRect();
      return {
        avatar: box(selectors.avatarWrap),
        brandMark: box(selectors.brandMark),
        heroTopRight: { x: Math.floor(heroR.right - 160), y: Math.floor(heroR.top), width: 160, height: 160 },
      };
    }, SEL);

    const av0 = await page.screenshot({ clip: boxes.avatar });
    const bm0 = await page.screenshot({ clip: boxes.brandMark });
    const hs0 = await page.screenshot({ clip: boxes.heroTopRight });
    await page.waitForTimeout(2200);
    const av1 = await page.screenshot({ clip: boxes.avatar });
    const bm1 = await page.screenshot({ clip: boxes.brandMark });
    const hs1 = await page.screenshot({ clip: boxes.heroTopRight });

    fs.writeFileSync(path.join(FRAMES_DIR, 'avatar-t0.png'), av0);
    fs.writeFileSync(path.join(FRAMES_DIR, 'avatar-t2200.png'), av1);
    fs.writeFileSync(path.join(FRAMES_DIR, 'brandmark-t0.png'), bm0);
    fs.writeFileSync(path.join(FRAMES_DIR, 'brandmark-t2200.png'), bm1);
    fs.writeFileSync(path.join(FRAMES_DIR, 'heroshape-t0.png'), hs0);
    fs.writeFileSync(path.join(FRAMES_DIR, 'heroshape-t2200.png'), hs1);

    auditReport.checks.svgSmilMorphing = {
      bentoMorphMeta: defsInfo.bentoMorph ? { hasCubicBezier: defsInfo.bentoMorph.hasCubicBezier, animate: defsInfo.bentoMorph.animate ? { ...defsInfo.bentoMorph.animate, valuesCount: defsInfo.bentoMorph.animate.values.length, values: undefined } : null } : null,
      bentoFlowMeta: defsInfo.bentoFlow ? { hasCubicBezier: defsInfo.bentoFlow.hasCubicBezier, animate: defsInfo.bentoFlow.animate ? { ...defsInfo.bentoFlow.animate, valuesCount: defsInfo.bentoFlow.animate.values.length, values: undefined } : null } : null,
      bentoFlow2Meta: defsInfo.bentoFlow2 ? { hasCubicBezier: defsInfo.bentoFlow2.hasCubicBezier, animate: defsInfo.bentoFlow2.animate ? { ...defsInfo.bentoFlow2.animate, valuesCount: defsInfo.bentoFlow2.animate.values.length, values: undefined } : null } : null,
      clips: {
        avatarFaceClip: defsInfo.avatarFaceClip,
        avatarHaloClip: defsInfo.avatarHaloClip,
        brandMarkClip: defsInfo.brandMarkClip,
        heroShapeClip: defsInfo.heroShapeClip,
        expiryShapeClip: defsInfo.expiryShapeClip,
      },
      morphIoUs,
      flowIoUs,
      flow2IoUs,
      visualChanged: {
        avatar: !av0.equals(av1),
        brandMark: !bm0.equals(bm1),
        heroTopRight: !hs0.equals(hs1),
      },
    };
    await context.close();

    assert.equal(errors.length, 0);
    assert.ok(defsInfo.bentoMorph?.animate, '#bentoMorph must use SVG SMIL <animate attributeName="d">');
    assert.equal(defsInfo.bentoMorph.animate.dur, '17s', '#bentoMorph duration must be 17s');
    assert.equal(defsInfo.bentoMorph.animate.keyTimes, '0;0.5;1');
    assert.equal(defsInfo.bentoMorph.animate.keySplines, '0.4 0 0.2 1;0.4 0 0.2 1');
    assert.ok(defsInfo.bentoMorph.hasCubicBezier, '#bentoMorph path must use smooth cubic Bezier C segments');
    assert.ok(defsInfo.brandMarkClip.includes('#bentoMorph'), `brandMark must use #bentoMorph clip-path, got ${defsInfo.brandMarkClip}`);

    assert.ok(defsInfo.bentoFlow?.animate, '#bentoFlow must use SVG SMIL <animate attributeName="d">');
    assert.equal(defsInfo.bentoFlow.animate.dur, '26s', '#bentoFlow duration must be 26s');
    assert.equal(defsInfo.bentoFlow.animate.keyTimes, '0;0.2;0.4;0.6;0.8;1');
    assert.equal(defsInfo.bentoFlow.animate.values.length, 6);

    assert.ok(defsInfo.bentoFlow2?.animate, '#bentoFlow2 must use SVG SMIL <animate attributeName="d">');
    assert.equal(defsInfo.bentoFlow2.animate.dur, '19s', '#bentoFlow2 duration must be 19s');
    assert.equal(defsInfo.bentoFlow2.animate.keyTimes, '0;0.25;0.5;0.75;1');
    assert.equal(defsInfo.bentoFlow2.animate.values.length, 5);

    assert.ok(morphIoUs.length === 3 && morphIoUs.every((v) => v >= BASELINE.tolerances.morphSilhouetteIoU), `#bentoMorph silhouette IoUs ${JSON.stringify(morphIoUs)} below ${BASELINE.tolerances.morphSilhouetteIoU}`);
    assert.ok(flowIoUs.length === 6 && flowIoUs.every((v) => v >= BASELINE.tolerances.flowSilhouetteIoU), `#bentoFlow silhouette IoUs ${JSON.stringify(flowIoUs)} below ${BASELINE.tolerances.flowSilhouetteIoU}`);
    assert.ok(flow2IoUs.length === 5 && flow2IoUs.every((v) => v >= BASELINE.tolerances.flowSilhouetteIoU), `#bentoFlow2 silhouette IoUs ${JSON.stringify(flow2IoUs)} below ${BASELINE.tolerances.flowSilhouetteIoU}`);

    assert.ok(!av0.equals(av1), 'Avatar pixels did not morph over 2.2s');
    assert.ok(!bm0.equals(bm1), 'Brand mark pixels did not morph over 2.2s');
    assert.ok(!hs0.equals(hs1), 'Hero decorative shape pixels did not change over 2.2s');
  });

  test('6. Ambient background blobs: exact visibility and layout positions on mobile (390x844) and desktop (1920x1080)', async () => {
    // Desktop check
    const d = await createPage({ width: 1920, height: 1080 });
    await d.page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
    await d.page.waitForSelector(SEL.blobA);
    const deskBlobs = await d.page.evaluate((selectors) => {
      const info = (s) => {
        const el = document.querySelector(s);
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { display: cs.display, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), running: el.getAnimations().some((a) => a.playState === 'running') };
      };
      return { a: info(selectors.blobA), b: info(selectors.blobB), c: info(selectors.blobC), d: info(selectors.blobD), e: info(selectors.blobE) };
    }, SEL);
    await d.context.close();

    // Mobile check
    const m = await createPage({ width: 390, height: 844 });
    await m.page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
    await m.page.waitForSelector(SEL.blobA);
    await m.page.waitForTimeout(1800);
    await m.page.screenshot({ path: path.join(SNAP_DIR, 'mobile-390x844.png') });
    const mobBlobs = await m.page.evaluate((selectors) => {
      const info = (s) => {
        const el = document.querySelector(s);
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { display: cs.display, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), running: el.getAnimations().some((a) => a.playState === 'running') };
      };
      return { a: info(selectors.blobA), b: info(selectors.blobB), c: info(selectors.blobC), d: info(selectors.blobD), e: info(selectors.blobE) };
    }, SEL);
    await m.context.close();

    auditReport.checks.ambientBlobs = { desktop: deskBlobs, mobile: mobBlobs };

    // Desktop expectations matching reference
    assert.equal(deskBlobs.c.display, 'none', 'Desktop blobC must be hidden');
    assert.equal(deskBlobs.d.display, 'block', 'Desktop blobD must be visible');
    assert.equal(deskBlobs.e.display, 'block', 'Desktop blobE must be visible');
    assert.ok(deskBlobs.e.x >= 450 && deskBlobs.e.x <= 600, `Desktop blobE should sit near left:520px, got x=${deskBlobs.e.x}`);
    assert.ok(deskBlobs.d.x > 1500, `Desktop blobD should sit top-right, got x=${deskBlobs.d.x}`);

    // Mobile expectations matching reference
    assert.equal(mobBlobs.d.display, 'none', 'Mobile blobD must be hidden');
    assert.equal(mobBlobs.e.display, 'none', 'Mobile blobE must be hidden');
    assert.equal(mobBlobs.c.display, 'block', 'Mobile blobC must be visible');
    assert.ok(mobBlobs.c.running, 'Mobile blobC animation must be running');
    assert.ok(mobBlobs.a.x > 100, `Mobile blobA must be on right side (right:-140px), got x=${mobBlobs.a.x}`);
    assert.ok(mobBlobs.b.x < 0, `Mobile blobB must be on left side (left:-140px), got x=${mobBlobs.b.x}`);
    assert.ok(mobBlobs.c.x < 0, `Mobile blobC must be on left side (left:-130px), got x=${mobBlobs.c.x}`);
  });

  test('7. Initial page load choreography: actual motion, exact cascade order, avatar keeps opacity 1, traffic fades only, and transforms clear on settle', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 });

    await page.addInitScript((selectors) => {
      window.__entrance = [];
      const targets = {
        topbar: selectors.topbar,
        hero: selectors.hero,
        avatar: selectors.avatarWrap,
        username: selectors.username,
        chip: selectors.statusChip,
        traffic: selectors.trafficBlock,
        tile1: `${selectors.tile}:nth-child(1)`,
        tile2: `${selectors.tile}:nth-child(2)`,
        expiry: selectors.expiry,
        installHead: selectors.installHead,
        platTabs: selectors.platTabs,
        app1: `${selectors.appCard}:nth-child(1)`,
        step1: `${selectors.step}:nth-child(1)`,
      };
      let t0 = null;
      function sample() {
        const hero = document.querySelector(targets.hero);
        if (!hero) {
          requestAnimationFrame(sample);
          return;
        }
        if (t0 === null) t0 = performance.now();
        const t = Math.round(performance.now() - t0);
        const snap = { t, els: {} };
        for (const [key, sel] of Object.entries(targets)) {
          const el = document.querySelector(sel);
          if (!el) continue;
          const cs = getComputedStyle(el);
          snap.els[key] = {
            op: Number(parseFloat(cs.opacity).toFixed(3)),
            tr: cs.transform,
          };
        }
        window.__entrance.push(snap);
        if (t < 3000) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }, SEL);

    await page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(3200);

    const trace = await page.evaluate(() => window.__entrance);
    const keys = Object.keys(trace[trace.length - 1]?.els || {});
    const stats = {};
    for (const k of keys) {
      let minOp = 1;
      let onsetMs = null;
      let firstTransform = null;
      let hadNonIdentityTransform = false;
      for (const s of trace) {
        const v = s.els[k];
        if (!v) continue;
        if (v.op < minOp) minOp = v.op;
        if (v.tr !== 'none' && v.tr !== 'matrix(1, 0, 0, 1, 0, 0)') {
          hadNonIdentityTransform = true;
          if (!firstTransform) firstTransform = v.tr;
        }
        if (onsetMs === null && minOp < 0.9 && v.op > 0.15) {
          onsetMs = s.t;
        }
      }
      const last = trace[trace.length - 1].els[k];
      stats[k] = { minOp, onsetMs, firstTransform, hadNonIdentityTransform, finalOp: last.op, finalTr: last.tr };
    }

    auditReport.checks.entranceChoreography = stats;
    await context.close();

    assert.equal(errors.length, 0);
    // Every element except avatar must fade in from < 0.3 opacity
    for (const k of ['topbar', 'hero', 'username', 'chip', 'traffic', 'tile1', 'tile2', 'expiry', 'installHead', 'platTabs', 'app1', 'step1']) {
      assert.ok(stats[k].minOp < 0.3, `Entrance element "${k}" never faded in (minOp=${stats[k].minOp})`);
      assert.equal(stats[k].finalOp, 1, `Entrance element "${k}" did not settle to opacity 1`);
      assert.equal(stats[k].finalTr, 'none', `Entrance element "${k}" transform was not cleared after animation (got ${stats[k].finalTr})`);
    }
    // Avatar stays opacity 1 inside fading hero and animates scale/rotation
    assert.ok(stats.avatar.minOp >= 0.95, `Avatar should keep opacity 1 during spin-pop, got minOp=${stats.avatar.minOp}`);
    assert.ok(stats.avatar.hadNonIdentityTransform, 'Avatar did not animate scale/rotation on entrance');
    assert.equal(stats.avatar.finalTr, 'none', 'Avatar transform must clear after entrance');

    // Traffic is pure fade (no translateY)
    assert.equal(stats.traffic.hadNonIdentityTransform, false, `Traffic block should be pure fade (no transform), got ${stats.traffic.firstTransform}`);

    // Verify exact cascade ordering (notably expiry <= installHead <= platTabs <= app1 <= step1)
    assert.ok(stats.hero.onsetMs <= stats.username.onsetMs + 40, `hero (${stats.hero.onsetMs}) must precede username (${stats.username.onsetMs})`);
    assert.ok(stats.username.onsetMs <= stats.traffic.onsetMs + 40, `username (${stats.username.onsetMs}) must precede traffic (${stats.traffic.onsetMs})`);
    assert.ok(stats.traffic.onsetMs <= stats.tile1.onsetMs + 40, `traffic (${stats.traffic.onsetMs}) must precede tile1 (${stats.tile1.onsetMs})`);
    assert.ok(stats.tile1.onsetMs <= stats.expiry.onsetMs + 40, `tile1 (${stats.tile1.onsetMs}) must precede expiry (${stats.expiry.onsetMs})`);
    assert.ok(stats.expiry.onsetMs <= stats.installHead.onsetMs + 40, `expiry (${stats.expiry.onsetMs}) must precede installHead (${stats.installHead.onsetMs})`);
    assert.ok(stats.installHead.onsetMs <= stats.app1.onsetMs + 40, `installHead (${stats.installHead.onsetMs}) must precede app1 (${stats.app1.onsetMs})`);
    assert.ok(stats.app1.onsetMs <= stats.step1.onsetMs + 40, `app1 (${stats.app1.onsetMs}) must precede step1 (${stats.step1.onsetMs})`);
  });

  test('8. Interactive animations: 2-phase client switch (exit -> enter), platform switch, active press scales, and modal sheet', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 });
    await page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
    await page.waitForSelector(SEL.step);
    await page.waitForTimeout(2600);

    // 8a. App switch: verify 2-phase exit (upward y < -2, opacity drop) -> enter (y > 4 -> 0, opacity 0 -> 1)
    const appSwitchTrace = await page.evaluate((selectors) => {
      return new Promise((resolve) => {
        const apps = document.querySelectorAll(selectors.appCard);
        const initialCount = document.querySelectorAll(selectors.step).length;
        const trace = [];
        const t0 = performance.now();
        apps[1].click();
        function tick() {
          const dt = Math.round(performance.now() - t0);
          const steps = Array.from(document.querySelectorAll(selectors.step)).map((el) => {
            const cs = getComputedStyle(el);
            const m = cs.transform && cs.transform !== 'none' ? cs.transform.match(/matrix\(([^)]+)\)/) : null;
            const ty = m ? parseFloat(m[1].split(',')[5]) : 0;
            return { op: Number(parseFloat(cs.opacity).toFixed(2)), ty: Number(ty.toFixed(2)) };
          });
          trace.push({ dt, count: steps.length, initialCount, first: steps[0], last: steps[steps.length - 1] });
          if (dt < 1100) requestAnimationFrame(tick);
          else resolve(trace);
        }
        requestAnimationFrame(tick);
      });
    }, SEL);

    const sawExitPhase = appSwitchTrace.some(
      (f) => f.dt >= 20 && f.dt <= 280 && f.count === f.initialCount && ((f.last && f.last.ty < -1.5 && f.last.op < 0.85) || (f.first && f.first.ty < -1.5 && f.first.op < 0.85))
    );
    const sawEnterPhase = appSwitchTrace.some(
      (f) => f.dt >= 150 && f.dt <= 700 && f.count !== f.initialCount && f.first && f.first.ty > 3
    );
    const settledAfterSwitch = appSwitchTrace[appSwitchTrace.length - 1];

    // 8b. Platform switch: click Windows tab, verify plat transition + appCards enter animation
    const platCheckInfo = await page.evaluate((selectors) => {
      const plat = document.querySelector(selectors.plat);
      const check = document.querySelector(selectors.platCheck);
      const btn = document.querySelector(selectors.btnTonal);
      return {
        platTransition: getComputedStyle(plat).transition,
        checkTransition: getComputedStyle(check).transition,
        btnTransition: getComputedStyle(btn).transition,
      };
    }, SEL);

    const winTab = page.locator(SEL.plat, { hasText: 'Windows' });
    await winTab.click();
    await page.waitForTimeout(800);
    const winAppsCount = await page.locator(SEL.appCard).count();

    // 8c. Active press scale on .appCard (must NOT be blocked by animation-fill-mode!) and button
    const appBox = await page.locator(SEL.appCard).first().boundingBox();
    await page.mouse.move(appBox.x + appBox.width / 2, appBox.y + appBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(180);
    const appActiveTransform = await page.locator(SEL.appCard).first().evaluate((el) => getComputedStyle(el).transform);
    await page.mouse.up();

    const btnBox = await page.locator(SEL.btnTonal).first().boundingBox();
    await page.mouse.move(btnBox.x + btnBox.width / 2, btnBox.y + btnBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(450);
    const btnActive = await page.locator(SEL.btnTonal).first().evaluate((el) => ({
      transform: getComputedStyle(el).transform,
      borderRadius: getComputedStyle(el).borderRadius,
    }));
    await page.mouse.up();

    // 8d. Releasing mouse on btnTonal opens the Get Link modal sheet; verify open & Escape close
    await page.waitForTimeout(550);
    const modalVisible = await page.locator('.mantine-Modal-content').isVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);

    auditReport.checks.interactions = {
      sawExitPhase,
      sawEnterPhase,
      settledAfterSwitch,
      platCheckInfo,
      winAppsCount,
      appActiveTransform,
      btnActive,
      modalVisible,
    };
    await context.close();

    assert.equal(errors.length, 0);
    assert.ok(sawExitPhase, 'App switch is missing Phase 1 exit animation (steps fading & moving upward before swap)');
    assert.ok(sawEnterPhase, 'App switch is missing Phase 2 enter animation (new steps rising from below)');
    assert.equal(settledAfterSwitch.first?.op, 1, 'Steps did not settle to opacity 1 after switch');
    assert.equal(winAppsCount, 2, 'Platform switch to Windows should render 2 apps');

    // Verify .appCard:active actually scales (~0.985)
    assert.notEqual(appActiveTransform, 'none', '.appCard:active transform is blocked (likely by CSS animation-fill-mode: both!)');
    const appScaleMatch = appActiveTransform.match(/matrix\(([^,]+),/);
    assert.ok(appScaleMatch && parseFloat(appScaleMatch[1]) < 0.995, `Expected .appCard:active scale ~0.985, got ${appActiveTransform}`);

    // Verify button :active scale (~0.97) and border-radius (28px) and 120ms transform transition
    const btnScaleMatch = btnActive.transform.match(/matrix\(([^,]+),/);
    assert.ok(btnScaleMatch && Math.abs(parseFloat(btnScaleMatch[1]) - 0.97) <= 0.015, `Expected button :active scale ~0.97, got ${btnActive.transform}`);
    assert.equal(btnActive.borderRadius, '28px', `Expected button :active border-radius 28px, got ${btnActive.borderRadius}`);
    assert.ok(platCheckInfo.btnTransition.includes('transform 0.12s'), `Button transform transition must be 0.12s, got: ${platCheckInfo.btnTransition}`);
    assert.ok(platCheckInfo.platTransition.includes('border-radius 0.3s'), `Platform tab border-radius transition must be 0.3s, got: ${platCheckInfo.platTransition}`);
    assert.ok(platCheckInfo.checkTransition.includes('width 0.3s'), `Platform check width transition must be 0.3s, got: ${platCheckInfo.checkTransition}`);
    assert.ok(modalVisible, 'Get link modal should open');
  });

  test('9. prefers-reduced-motion: reduce disables decorative/wave/halo/SMIL motion and renders final states immediately', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 }, { reducedMotion: 'reduce' });
    await page.goto(`${baseUrl}/capped-warn`, { waitUntil: 'networkidle' });
    await page.waitForSelector(SEL.waveFlow);
    await page.waitForTimeout(200);

    const reduced = await page.evaluate((selectors) => {
      const checkAnim = (s) => {
        const el = document.querySelector(s);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { animName: cs.animationName, animDur: cs.animationDuration, running: el.getAnimations().some((a) => a.playState === 'running') };
      };
      const defsSvg = document.querySelector('svg[class*="defsSvg"]');
      const clipRect = document.querySelector(`${selectors.waveSvg} clipPath rect`);
      return {
        waveFlow: checkAnim(selectors.waveFlow),
        avatarHalo: checkAnim(selectors.avatarHalo),
        blobA: checkAnim(selectors.blobA),
        blobD: checkAnim(selectors.blobD),
        heroShape: checkAnim(selectors.heroShape),
        smilPaused: defsSvg && typeof defsSvg.animationsPaused === 'function' ? defsSvg.animationsPaused() : null,
        clipWidth: clipRect ? parseFloat(clipRect.getAttribute('width') || '0') : null,
        usedText: document.querySelector(selectors.trafficUsed)?.textContent?.trim(),
      };
    }, SEL);

    auditReport.checks.reducedMotion = reduced;
    await context.close();

    assert.equal(errors.length, 0);
    assert.equal(reduced.waveFlow.running, false, 'waveFlow must NOT run under prefers-reduced-motion: reduce');
    assert.equal(reduced.avatarHalo.running, false, 'avatarHalo must NOT run under prefers-reduced-motion: reduce');
    assert.equal(reduced.blobA.running, false, 'blobA must NOT run under prefers-reduced-motion: reduce');
    assert.equal(reduced.smilPaused, true, 'SVG SMIL morph animations must be paused under prefers-reduced-motion: reduce');
    assert.equal(reduced.usedText, '64.00 GiB', 'Under reduced-motion trafficUsed must show final value immediately');
    assert.ok(Math.abs(reduced.clipWidth - 153.6) <= 3.5, `Under reduced-motion wave clipWidth must be final (~153.6), got ${reduced.clipWidth}`);
  });

  test('10. Multi-viewport responsiveness (8 viewports), resize stability, reload, accordion mode, and always-expanded user card', async () => {
    const viewports = [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 430, height: 932 },
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ];
    const results = [];
    for (const vp of viewports) {
      const { context, page, errors } = await createPage(vp);
      await page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
      await page.waitForSelector(SEL.hero);
      await page.waitForTimeout(400);
      const metrics = await page.evaluate((selectors) => {
        const overflowX = document.documentElement.scrollWidth - window.innerWidth;
        const tilesVisible = document.querySelectorAll(selectors.tile).length === 2;
        const expiryVisible = !!document.querySelector(selectors.expiry);
        const waveRunning = document.querySelector(selectors.waveFlow)?.getAnimations().some((a) => a.playState === 'running') ?? false;
        return { overflowX, tilesVisible, expiryVisible, waveRunning };
      }, SEL);
      results.push({ vp: `${vp.width}x${vp.height}`, ...metrics, errors });
      await context.close();
    }

    // Verify collapsed-mode still shows full always-expanded user card (no collapse toggle!)
    const col = await createPage({ width: 1440, height: 900 });
    await col.page.goto(`${baseUrl}/collapsed-mode`, { waitUntil: 'networkidle' });
    await col.page.waitForSelector(SEL.hero);
    const collapsedCheck = await col.page.evaluate((selectors) => ({
      tilesCount: document.querySelectorAll(selectors.tile).length,
      expiryVisible: !!document.querySelector(selectors.expiry),
    }), SEL);
    await col.context.close();

    // Verify accordion mode opens/closes instructions smoothly
    const acc = await createPage({ width: 1440, height: 900 });
    await acc.page.goto(`${baseUrl}/accordion`, { waitUntil: 'networkidle' });
    await acc.page.waitForSelector('.mantine-Accordion-control', { timeout: 10000 });
    await acc.page.locator('.mantine-Accordion-control').first().click();
    await acc.page.waitForTimeout(300);
    const accErrors = acc.errors;
    await acc.context.close();

    auditReport.checks.responsiveness = { viewports: results, collapsedCheck, accErrors };

    for (const r of results) {
      assert.equal(r.errors.length, 0, `${r.vp} had console/network errors: ${r.errors.join('; ')}`);
      assert.ok(r.overflowX <= 0, `${r.vp} has horizontal overflow: ${r.overflowX}px`);
      assert.ok(r.tilesVisible && r.expiryVisible, `${r.vp} missing always-expanded user tiles/expiry`);
      assert.ok(r.waveRunning, `${r.vp} waveFlow animation not running`);
    }
    assert.equal(collapsedCheck.tilesCount, 2, 'collapsed config mode must still render always-expanded user tiles');
    assert.ok(collapsedCheck.expiryVisible, 'collapsed config mode must still render expiry card');
    assert.equal(accErrors.length, 0, `Accordion mode errors: ${accErrors.join('; ')}`);
  });

  test('11. Stability: reload replay, window resize cycle, rapid interruption clicks, tab return, and production resource MIME types', async () => {
    const { context, page, errors } = await createPage({ width: 1920, height: 1080 });
    const badResponses = [];
    page.on('response', (res) => {
      const url = res.url();
      const ct = res.headers()['content-type'] || '';
      if (res.status() >= 400) badResponses.push(`${res.status()} ${url}`);
      if (url.endsWith('.js') && !ct.includes('javascript')) badResponses.push(`bad JS MIME ${ct} for ${url}`);
      if (url.endsWith('.css') && !ct.includes('text/css')) badResponses.push(`bad CSS MIME ${ct} for ${url}`);
    });

    await page.goto(`${baseUrl}/active-unlimited`, { waitUntil: 'networkidle' });
    await page.waitForSelector(SEL.step);
    await page.waitForTimeout(2200);

    // 11a. Rapid interruption clicks across apps and platforms
    const apps = page.locator(SEL.appCard);
    await apps.nth(1).click();
    await page.waitForTimeout(80);
    await apps.nth(2).click();
    await page.waitForTimeout(70);
    await apps.nth(0).click();
    await page.waitForTimeout(80);
    await page.locator(SEL.plat, { hasText: 'Windows' }).click();
    await page.waitForTimeout(90);
    await page.locator(SEL.plat, { hasText: 'Linux' }).click();
    await page.waitForTimeout(1300);

    const afterRapid = await page.evaluate((selectors) => {
      const steps = Array.from(document.querySelectorAll(selectors.step));
      return {
        stepsCount: steps.length,
        allOpaque: steps.every((s) => parseFloat(getComputedStyle(s).opacity) >= 0.99),
        allTransformsClear: steps.every((s) => getComputedStyle(s).transform === 'none'),
      };
    }, SEL);

    // 11b. Window resize cycle: desktop -> mobile -> laptop -> desktop
    for (const vp of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(200);
    }
    const afterResize = await page.evaluate((selectors) => ({
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      runningCount: document.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
    }), SEL);

    // 11c. Tab hide/return simulation via CDP lifecycle state
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.setWebLifecycleState', { state: 'frozen' }).catch(() => {});
    await page.waitForTimeout(150);
    await cdp.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
    await page.waitForTimeout(250);
    const afterTabReturn = await page.evaluate((selectors) => ({
      waveRunning: document.querySelector(selectors.waveFlow)?.getAnimations().some((a) => a.playState === 'running') ?? false,
      haloRunning: document.querySelector(selectors.avatarHalo)?.getAnimations().some((a) => a.playState === 'running') ?? false,
    }), SEL);

    // 11d. Full page reload check
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector(SEL.step);
    await page.waitForTimeout(2200);
    const afterReload = await page.evaluate((selectors) => ({
      runningCount: document.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
      heroOpacity: parseFloat(getComputedStyle(document.querySelector(selectors.hero)).opacity),
    }), SEL);

    auditReport.checks.stability = { badResponses, afterRapid, afterResize, afterTabReturn, afterReload, errors };
    await context.close();

    assert.equal(errors.length, 0, `Stability errors: ${errors.join('; ')}`);
    assert.equal(badResponses.length, 0, `Bad HTTP responses/MIME: ${badResponses.join('; ')}`);
    assert.ok(afterRapid.stepsCount >= 3 && afterRapid.allOpaque && afterRapid.allTransformsClear, `Rapid click interruption left dirty state: ${JSON.stringify(afterRapid)}`);
    assert.ok(afterResize.overflowX <= 0 && afterResize.runningCount >= 10, `Resize cycle broke animations/layout: ${JSON.stringify(afterResize)}`);
    assert.ok(afterTabReturn.waveRunning && afterTabReturn.haloRunning, `Tab return broke running animations: ${JSON.stringify(afterTabReturn)}`);
    assert.ok(afterReload.runningCount >= 10 && afterReload.heroOpacity === 1, `Reload broke animations: ${JSON.stringify(afterReload)}`);
  });
});
