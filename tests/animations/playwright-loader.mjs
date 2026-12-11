import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PLAYWRIGHT_CANDIDATES = [
  process.env.PLAYWRIGHT_CORE_PATH,
  path.join(__dirname, 'node_modules/playwright-core'),
  path.join(__dirname, 'node_modules/playwright'),
  '/home/sysadmin/dev/material-site/node_modules/playwright-core',
].filter(Boolean);

const CHROMIUM_CANDIDATES = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  '/home/sysadmin/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].filter(Boolean);

export function loadPlaywright() {
  for (const candidate of PLAYWRIGHT_CANDIDATES) {
    try {
      return require(candidate);
    } catch {
      // try next candidate
    }
  }
  try {
    return require('playwright-core');
  } catch {
    return require('playwright');
  }
}

export function resolveChromiumExecutable() {
  for (const bin of CHROMIUM_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  return undefined;
}
