import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const DIST_DIR = path.join(REPO_ROOT, 'frontend/dist');
const FIXTURES = JSON.parse(fs.readFileSync(path.join(__dirname, 'mock-remnawave-2.8.json'), 'utf8'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function buildConfigForRoute(routeHint) {
  const cfg = structuredClone(FIXTURES.appConfig);
  if (routeHint === 'accordion') {
    cfg.uiConfig.installationGuidesBlockType = 'accordion';
  } else if (routeHint === 'no-logo') {
    cfg.brandingSettings.logoUrl = '';
  } else if (routeHint === 'collapsed-mode') {
    cfg.uiConfig.subscriptionInfoBlockType = 'collapsed';
  }
  return cfg;
}

function buildSubscriptionForRoute(routeName) {
  if (routeName === 'capped-warn') return FIXTURES.subscriptions['capped-warn'];
  if (routeName === 'expired') return FIXTURES.subscriptions.expired;
  return FIXTURES.subscriptions['active-unlimited'];
}

export async function startProductionTestServer({ port = 0, distDir = DIST_DIR } = {}) {
  const indexTemplatePath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexTemplatePath)) {
    throw new Error(`Production frontend dist not found at ${indexTemplatePath}. Run "cd frontend && npm run start:build" first.`);
  }

  let lastRouteHint = 'active-unlimited';

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = url.pathname;

    // App config endpoint matching Remnawave 2.8.0 contract
    if (pathname === '/assets/.app-config-v2.json') {
      const mode = url.searchParams.get('mode') || lastRouteHint;
      const cfg = buildConfigForRoute(mode);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(cfg));
      return;
    }

    // Serve static assets from frontend/dist
    if (pathname.startsWith('/assets/') || /\.(js|css|woff2?|png|svg|ico|json)$/i.test(pathname)) {
      const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const filePath = path.join(distDir, safeRel);
      if (filePath.startsWith(distDir) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    // Subscription HTML route: /active-unlimited, /capped-warn, /expired, /accordion, /no-logo, /collapsed-mode
    const routeName = pathname.replace(/^\/+/, '').split('/')[0] || 'active-unlimited';
    lastRouteHint = routeName;

    const subPayload = buildSubscriptionForRoute(routeName);
    const panelDataB64 = Buffer.from(JSON.stringify(subPayload), 'utf8').toString('base64');
    const rawHtml = fs.readFileSync(indexTemplatePath, 'utf8');
    const renderedHtml = rawHtml
      .replace(/<%-\s*panelData\s*%>/g, panelDataB64)
      .replace(/<%=\s*metaTitle\s*%>/g, 'Demo Rose VPN Subscription')
      .replace(/<%=\s*metaDescription\s*%>/g, 'Local Remnawave 2.8.0 verification build');

    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(renderedHtml);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    server,
    baseUrl,
    port: address.port,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

// Allow standalone CLI execution: node tests/animations/fixtures/test-server.mjs
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.TEST_PORT || 4173);
  const srv = await startProductionTestServer({ port });
  console.log(`Test production server listening at ${srv.baseUrl}`);
}
