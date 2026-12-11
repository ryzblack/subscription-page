import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadPlaywright, resolveChromiumExecutable } from './playwright-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const FIXTURES = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/mock-remnawave-2.8.json'), 'utf8'));
const { chromium } = loadPlaywright();
const EXECUTABLE_PATH = resolveChromiumExecutable();

const panelDataB64 = Buffer.from(JSON.stringify(FIXTURES.subscriptions['active-unlimited']), 'utf8').toString('base64');

const DEV_PORT = Number(process.env.DEV_PARITY_PORT || 3335);
const vite = spawn(process.execPath, [path.join(REPO_ROOT, 'frontend/node_modules/vite/bin/vite.js'), '--port', String(DEV_PORT), '--host', '127.0.0.1'], {
  cwd: path.join(REPO_ROOT, 'frontend'),
  env: {
    ...process.env,
    NODE_ENV: 'development',
    PANEL_DATA: panelDataB64,
    META_TITLE: 'Dev Parity Check',
    META_DESCRIPTION: 'Dev server parity check',
  },
  stdio: 'ignore',
  detached: true,
});

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Vite dev server did not start within ${timeoutMs}ms`);
}

let browser;
try {
  await waitForServer(`http://127.0.0.1:${DEV_PORT}/`);
  browser = await chromium.launch({
    headless: true,
    ...(EXECUTABLE_PATH ? { executablePath: EXECUTABLE_PATH } : {}),
  });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  await page.route('**/assets/.app-config-v2.json*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(FIXTURES.appConfig),
    });
  });

  await page.goto(`http://127.0.0.1:${DEV_PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('article[class*="step"]', { timeout: 10000 });
  await page.waitForTimeout(2600);

  const devCheck = await page.evaluate(() => {
    const running = document.getAnimations({ subtree: true }).filter((a) => a.playState === 'running');
    const durOf = (sel) => document.querySelector(sel)?.getAnimations().find((a) => a.playState === 'running')?.effect?.getTiming?.().duration ?? null;
    const wave = document.querySelector('path[class*="waveFlow"]');
    const morphDur = document.querySelector('#bentoMorph animate')?.getAttribute('dur') || null;
    const flowDur = document.querySelector('#bentoFlow animate')?.getAttribute('dur') || null;
    const flow2Dur = document.querySelector('#bentoFlow2 animate')?.getAttribute('dur') || null;
    return {
      runningCount: running.length,
      durations: {
        blobA: durOf('[class*="blobA"]'),
        blobB: durOf('[class*="blobB"]'),
        blobD: durOf('[class*="blobD"]'),
        blobE: durOf('[class*="blobE"]'),
        heroShape: durOf('[class*="heroShape"]'),
        avatarHalo: durOf('[class*="avatarHalo"]'),
        waveFlow: durOf('path[class*="waveFlow"]'),
        expiryShape: durOf('[class*="expiryShape"]'),
      },
      smil: { morphDur, flowDur, flow2Dur },
      waveLen: wave ? Number(wave.getTotalLength().toFixed(2)) : 0,
    };
  });

  console.log('DEV SERVER PARITY:', JSON.stringify(devCheck, null, 2));
  assert.equal(errors.length, 0, `Dev server errors: ${errors.join('; ')}`);
  assert.equal(devCheck.runningCount, 11, `Expected 11 running animations in dev, got ${devCheck.runningCount}`);
  assert.equal(devCheck.durations.blobA, 30000);
  assert.equal(devCheck.durations.blobB, 36000);
  assert.equal(devCheck.durations.blobD, 19000);
  assert.equal(devCheck.durations.blobE, 23000);
  assert.equal(devCheck.durations.heroShape, 20000);
  assert.equal(devCheck.durations.avatarHalo, 6000);
  assert.equal(devCheck.durations.waveFlow, 6000);
  assert.equal(devCheck.durations.expiryShape, 21000);
  assert.equal(devCheck.smil.morphDur, '17s');
  assert.equal(devCheck.smil.flowDur, '26s');
  assert.equal(devCheck.smil.flow2Dur, '19s');
  console.log('DEV-VS-PROD PARITY: PASS');
} finally {
  if (browser) await browser.close();
  try {
    process.kill(-vite.pid, 'SIGTERM');
  } catch {
    vite.kill('SIGKILL');
  }
}
