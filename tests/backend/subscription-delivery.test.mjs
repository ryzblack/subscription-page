import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const BACKEND_DIR = path.join(REPO_ROOT, 'backend');
const BACKEND_MAIN = path.join(BACKEND_DIR, 'dist/main.js');
const FRONTEND_DIST = path.join(REPO_ROOT, 'frontend/dist');
const FIXTURE = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'tests/animations/fixtures/mock-remnawave-2.8.json'), 'utf8'),
);

const DEFAULT_SUBPAGE_CONFIG_UUID = '00000000-0000-0000-0000-000000000000';
const TEST_JWT_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

/**
 * Low-level HTTP request helper using node:http so we control exact headers
 * (including omitting User-Agent) and observe raw TCP resets (ECONNRESET).
 */
function rawRequest({ port, path: urlPath, method = 'GET', headers = {}, agent }) {
    return new Promise((resolve) => {
        const req = http.request(
            {
                host: '127.0.0.1',
                port,
                path: urlPath,
                method,
                headers,
                agent,
            },
            (res) => {
                const chunks = [];
                res.on('data', (chunk) => chunks.push(chunk));
                res.on('end', () => {
                    resolve({
                        dropped: false,
                        status: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(chunks).toString('utf8'),
                        socketReused: req.reusedSocket,
                    });
                });
            },
        );
        req.on('error', (err) => {
            resolve({
                dropped: true,
                errorCode: err.code || err.message,
            });
        });
        req.end();
    });
}

async function startMockPanel() {
    const hits = [];

    const server = http.createServer((req, res) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
            const rawBody = Buffer.concat(chunks).toString('utf8');
            hits.push({
                method: req.method,
                url: req.url,
                headers: { ...req.headers },
                body: rawBody,
            });

            if (req.url === '/api/system/metadata') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(
                    JSON.stringify({
                        response: {
                            version: '2.8.0',
                            build: { time: '2026-06-01T00:00:00Z', number: '1' },
                            git: {
                                backend: {
                                    commitSha: 'abc1234',
                                    branch: 'main',
                                    commitUrl: 'https://example.com',
                                },
                                frontend: {
                                    commitSha: 'def5678',
                                    commitUrl: 'https://example.com',
                                },
                            },
                        },
                    }),
                );
            }

            if (req.url === '/api/subscription-page-configs/') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(
                    JSON.stringify({
                        response: {
                            total: 1,
                            configs: [
                                {
                                    uuid: DEFAULT_SUBPAGE_CONFIG_UUID,
                                    viewPosition: 1,
                                    name: 'Default',
                                    config: FIXTURE.appConfig,
                                    createdAt: '2026-01-01T00:00:00Z',
                                    updatedAt: '2026-01-01T00:00:00Z',
                                },
                            ],
                        },
                    }),
                );
            }

            if (req.url === `/api/subscription-page-configs/${DEFAULT_SUBPAGE_CONFIG_UUID}`) {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(
                    JSON.stringify({
                        response: {
                            uuid: DEFAULT_SUBPAGE_CONFIG_UUID,
                            viewPosition: 1,
                            name: 'Default',
                            config: FIXTURE.appConfig,
                            createdAt: '2026-01-01T00:00:00Z',
                            updatedAt: '2026-01-01T00:00:00Z',
                        },
                    }),
                );
            }

            if (req.url === '/api/sub/valid123') {
                res.writeHead(200, {
                    'Content-Type': 'text/plain; charset=utf-8',
                    'Subscription-Userinfo': 'upload=0; download=100; total=1000; expire=1900000000',
                    'Profile-Title': 'base64:VGVzdA==',
                    'Profile-Update-Interval': '12',
                    'Content-Disposition': 'attachment; filename="sub.txt"',
                    'Set-Cookie': ['panel_internal=secret; Path=/; HttpOnly'],
                    Via: '1.1 internal-panel-proxy',
                });
                return res.end('dmxlc3M6Ly90ZXN0');
            }

            if (req.url === '/api/sub/gzip123') {
                const compressed = zlib.gzipSync(Buffer.from('vless://gzip-subscription'));
                res.writeHead(200, {
                    'Content-Type': 'text/plain; charset=utf-8',
                    'Content-Encoding': 'gzip',
                    'Subscription-Userinfo': 'upload=1; download=2; total=100; expire=1900000000',
                    'Set-Cookie': 'internal_session=abc',
                    Via: '1.1 panel-edge',
                });
                return res.end(compressed);
            }

            if (req.url === '/api/sub/valid123/singbox') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ outbounds: [{ tag: 'proxy' }] }));
            }

            if (req.url === '/api/sub/error500') {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ message: 'Internal Panel Error' }));
            }

            if (req.url === '/api/sub/slow123') {
                setTimeout(() => {
                    if (!res.writableEnded) {
                        res.writeHead(200, { 'Content-Type': 'text/plain' });
                        res.end('too-late');
                    }
                }, 2500);
                return;
            }

            if (req.url === '/api/sub/valid123/info') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify(FIXTURE.subscriptions['active-unlimited']));
            }

            if (req.url === '/api/subscriptions/subpage-config/valid123') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(
                    JSON.stringify({
                        response: {
                            webpageAllowed: true,
                            subpageConfigUuid: DEFAULT_SUBPAGE_CONFIG_UUID,
                        },
                    }),
                );
            }

            if (req.url === '/api/sub/error500/info') {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ message: 'Panel error' }));
            }

            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ message: 'Not Found' }));
        });
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    return {
        port,
        hits,
        clearHits: () => {
            hits.length = 0;
        },
        close: () => new Promise((resolve) => server.close(resolve)),
    };
}

async function getFreePort() {
    const srv = http.createServer();
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = srv.address().port;
    await new Promise((resolve) => srv.close(resolve));
    return port;
}

async function startBackend(panelPort, extraEnv = {}) {
    const appPort = await getFreePort();
    const env = {
        ...process.env,
        NODE_ENV: 'production',
        APP_PORT: String(appPort),
        REMNAWAVE_PANEL_URL: `http://127.0.0.1:${panelPort}`,
        REMNAWAVE_API_TOKEN: 'test-panel-token',
        INTERNAL_JWT_SECRET: TEST_JWT_SECRET,
        FRONTEND_DIST_PATH: FRONTEND_DIST,
        TRUST_PROXY: '1',
        ...extraEnv,
    };

    const child = spawn('node', [BACKEND_MAIN], {
        cwd: BACKEND_DIR,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
    });

    let logs = '';
    child.stdout.on('data', (d) => {
        logs += d.toString();
    });
    child.stderr.on('data', (d) => {
        logs += d.toString();
    });

    let ready = false;
    for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 200));
        if (child.exitCode !== null) break;
        const health = await rawRequest({ port: appPort, path: '/internal/health' });
        if (!health.dropped && health.status === 200) {
            ready = true;
            break;
        }
    }

    if (!ready) {
        child.kill('SIGTERM');
        throw new Error(`Backend failed to start (exit=${child.exitCode}). Logs:\n${logs}`);
    }

    return {
        port: appPort,
        getLogs: () => logs,
        stop: async () => {
            if (child.exitCode === null) {
                child.kill('SIGTERM');
                await new Promise((resolve) => {
                    const timer = setTimeout(() => {
                        child.kill('SIGKILL');
                        resolve();
                    }, 3000);
                    child.once('exit', () => {
                        clearTimeout(timer);
                        resolve();
                    });
                });
            }
        },
    };
}

describe('Subscription delivery & DDoS proxy compatibility (default stealth mode)', () => {
    let panel;
    let backend;

    before(async () => {
        assert.ok(
            fs.existsSync(BACKEND_MAIN),
            `Compiled backend not found at ${BACKEND_MAIN}. Run "cd backend && npm run build" first.`,
        );
        panel = await startMockPanel();
        backend = await startBackend(panel.port, {
            EGAMES_COOKIE: 'egames_auth=valid_cookie',
            TRUST_PROXY: '2',
            HTTP_KEEP_ALIVE_TIMEOUT_MS: '65000',
            PANEL_REQUEST_TIMEOUT_MS: '1200',
        });
    });

    after(async () => {
        if (backend) await backend.stop();
        if (panel) await panel.close();
    });

    it('1. serves VPN subscription when User-Agent header is omitted (v8.0.0 regression)', async () => {
        panel.clearHits();
        const res = await rawRequest({
            port: backend.port,
            path: '/valid123',
            headers: {
                'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                'X-Forwarded-Proto': 'https',
            },
        });

        assert.equal(res.dropped, false, `Expected 200, got socket drop: ${res.errorCode}`);
        assert.equal(res.status, 200);
        assert.equal(res.body, 'dmxlc3M6Ly90ZXN0');
    });

    it('2. accepts multi-hop DDoS proxy HTTPS headers (https, https / HTTPS / X-Forwarded-Scheme / Forwarded)', async () => {
        const cases = [
            {
                name: 'comma-separated X-Forwarded-Proto',
                headers: {
                    'User-Agent': 'Happ/2.0',
                    'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                    'X-Forwarded-Proto': 'https, https',
                },
            },
            {
                name: 'uppercase X-Forwarded-Proto',
                headers: {
                    'User-Agent': 'Happ/2.0',
                    'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                    'X-Forwarded-Proto': 'HTTPS',
                },
            },
            {
                name: 'X-Forwarded-Scheme fallback',
                headers: {
                    'User-Agent': 'Happ/2.0',
                    'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                    'X-Forwarded-Scheme': 'https',
                },
            },
            {
                name: 'RFC 7239 Forwarded header',
                headers: {
                    'User-Agent': 'Happ/2.0',
                    Forwarded: 'for=203.0.113.55;proto=https, for=198.51.100.2;proto=https',
                },
            },
        ];

        for (const tc of cases) {
            const res = await rawRequest({
                port: backend.port,
                path: '/valid123',
                headers: tc.headers,
            });
            assert.equal(res.dropped, false, `${tc.name}: unexpected socket drop (${res.errorCode})`);
            assert.equal(res.status, 200, `${tc.name}: expected 200`);
            assert.equal(res.body, 'dmxlc3M6Ly90ZXN0');
        }
    });

    it('3. preserves reverse-proxy & HTTPS protection (rejects plain HTTP and unproxied requests)', async () => {
        const plainHttp = await rawRequest({
            port: backend.port,
            path: '/valid123',
            headers: {
                'User-Agent': 'Happ/2.0',
                'X-Forwarded-For': '203.0.113.55',
                'X-Forwarded-Proto': 'http',
            },
        });
        assert.equal(plainHttp.dropped, true, 'Plain HTTP must be rejected in default stealth mode');

        const direct = await rawRequest({
            port: backend.port,
            path: '/valid123',
            headers: {
                'User-Agent': 'Happ/2.0',
            },
        });
        assert.equal(direct.dropped, true, 'Unproxied request must be rejected in default stealth mode');
    });

    it('4. sends x-subpage-version, resolves TRUST_PROXY=2 real IP, strips DDoS/cookie headers, and preserves EGAMES_COOKIE', async () => {
        panel.clearHits();
        const res = await rawRequest({
            port: backend.port,
            path: '/valid123',
            headers: {
                'User-Agent': 'Happ/2.0',
                'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                'X-Forwarded-Proto': 'https',
                'X-Forwarded-Host': 'sub.example.com',
                'X-Forwarded-Port': '443',
                Via: '1.1 ddos-guard',
                'CDN-Loop': 'cloudflare',
                'CF-Visitor': '{"scheme":"https"}',
                'CF-IPCountry': 'DE',
                'DGuard-Test': '1',
                Cookie: '__ddg1_=abc123; cf_clearance=xyz789',
                Authorization: 'Bearer spoofed-token',
            },
        });

        assert.equal(res.dropped, false);
        assert.equal(res.status, 200);

        const subHit = panel.hits.find((h) => h.url === '/api/sub/valid123');
        assert.ok(subHit, 'Expected panel to receive /api/sub/valid123');
        assert.equal(subHit.headers['x-subpage-version'], '8.0.1');
        assert.equal(subHit.headers['x-remnawave-real-ip'], '203.0.113.55');
        assert.equal(subHit.headers['authorization'], undefined);
        assert.equal(subHit.headers['cookie'], 'egames_auth=valid_cookie');
        assert.equal(subHit.headers['x-forwarded-host'], undefined);
        assert.equal(subHit.headers['x-forwarded-port'], undefined);
        assert.equal(subHit.headers['via'], undefined);
        assert.equal(subHit.headers['cdn-loop'], undefined);
        assert.equal(subHit.headers['cf-visitor'], undefined);
        assert.equal(subHit.headers['cf-ipcountry'], undefined);
        assert.equal(subHit.headers['dguard-test'], undefined);
    });

    it('5. sanitizes panel response headers (strips Set-Cookie/Via/transport headers, preserves subscription metadata & gzip body)', async () => {
        const res = await rawRequest({
            port: backend.port,
            path: '/gzip123',
            headers: {
                'User-Agent': 'Happ/2.0',
                'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                'X-Forwarded-Proto': 'https',
            },
        });

        assert.equal(res.dropped, false);
        assert.equal(res.status, 200);
        assert.equal(res.body, 'vless://gzip-subscription');
        assert.equal(
            res.headers['subscription-userinfo'],
            'upload=1; download=2; total=100; expire=1900000000',
        );
        assert.equal(res.headers['set-cookie'], undefined, 'Must not leak upstream Set-Cookie');
        assert.equal(res.headers['via'], undefined, 'Must not leak upstream Via');
        assert.equal(res.headers['content-encoding'], undefined, 'Must not send stale Content-Encoding');
    });

    it('6. passes original request headers intact to Remnawave SRR (getSubpageConfig)', async () => {
        panel.clearHits();
        const res = await rawRequest({
            port: backend.port,
            path: '/valid123',
            headers: {
                Host: 'sub.example.com',
                'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64)',
                'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                'X-Forwarded-Proto': 'https',
                'CF-Connecting-IP': '203.0.113.55',
            },
        });

        assert.equal(res.dropped, false);
        assert.equal(res.status, 200);

        const srrHit = panel.hits.find((h) => h.url === '/api/subscriptions/subpage-config/valid123');
        assert.ok(srrHit, 'Expected SRR call to /api/subscriptions/subpage-config/valid123');
        const payload = JSON.parse(srrHit.body);
        assert.equal(payload.requestHeaders['host'], 'sub.example.com');
        assert.equal(payload.requestHeaders['x-forwarded-for'], '203.0.113.55, 198.51.100.2');
        assert.equal(payload.requestHeaders['cf-connecting-ip'], '203.0.113.55');
        assert.equal(payload.requestHeaders['user-agent'], 'Mozilla/5.0 (X11; Linux x86_64)');
    });

    it('7. preserves browser webpage, session cookie, app-config, static assets, and asset cookie protection', async () => {
        const page = await rawRequest({
            port: backend.port,
            path: '/valid123',
            headers: {
                'User-Agent': 'Mozilla/5.0',
                'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                'X-Forwarded-Proto': 'https',
            },
        });
        assert.equal(page.dropped, false);
        assert.equal(page.status, 200);
        assert.match(page.headers['content-type'] || '', /text\/html/);
        const rawCookie = Array.isArray(page.headers['set-cookie'])
            ? page.headers['set-cookie'][0]
            : page.headers['set-cookie'];
        assert.ok(rawCookie && rawCookie.startsWith('session='), 'Expected session cookie');
        const cookiePair = rawCookie.split(';')[0];

        const noCookieAsset = await rawRequest({
            port: backend.port,
            path: '/assets/favicon.svg',
            headers: {
                'User-Agent': 'Mozilla/5.0',
                'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                'X-Forwarded-Proto': 'https',
            },
        });
        assert.equal(noCookieAsset.dropped, true, 'Unauthenticated /assets/* must remain protected');

        const appConfig = await rawRequest({
            port: backend.port,
            path: '/assets/.app-config-v2.json',
            headers: {
                'User-Agent': 'Mozilla/5.0',
                'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                'X-Forwarded-Proto': 'https',
                Cookie: cookiePair,
            },
        });
        assert.equal(appConfig.dropped, false);
        assert.equal(appConfig.status, 200);
        assert.ok(JSON.parse(appConfig.body).brandingSettings, 'Expected valid app-config JSON');

        const asset = await rawRequest({
            port: backend.port,
            path: '/assets/favicon.svg',
            headers: {
                'User-Agent': 'Mozilla/5.0',
                'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                'X-Forwarded-Proto': 'https',
                Cookie: cookiePair,
            },
        });
        assert.equal(asset.dropped, false);
        assert.equal(asset.status, 200);
    });

    it('8. reuses HTTP/1.1 keep-alive connections cleanly across sequential requests', async () => {
        const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
        try {
            const r1 = await rawRequest({
                port: backend.port,
                path: '/valid123',
                agent,
                headers: {
                    'User-Agent': 'Happ/2.0',
                    'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                    'X-Forwarded-Proto': 'https',
                },
            });
            const r2 = await rawRequest({
                port: backend.port,
                path: '/valid123/singbox',
                agent,
                headers: {
                    'User-Agent': 'SFA/1.10',
                    'X-Forwarded-For': '203.0.113.55, 198.51.100.2',
                    'X-Forwarded-Proto': 'https',
                },
            });
            assert.equal(r1.status, 200);
            assert.equal(r2.status, 200);
            assert.equal(r2.socketReused, true, 'Expected second request to reuse keep-alive socket');
        } finally {
            agent.destroy();
        }
    });

    it('9. does not register MarzbanModule when MARZBAN_LEGACY_LINK_ENABLED is unset', () => {
        const logs = backend.getLogs();
        assert.doesNotMatch(
            logs,
            /MarzbanModule dependencies initialized/,
            'MarzbanModule must not be registered when MARZBAN_LEGACY_LINK_ENABLED is unset',
        );
    });
});

describe('DROP_REJECTED_REQUESTS=false mode (clean HTTP statuses instead of socket drops)', () => {
    let panel;
    let backend;

    before(async () => {
        panel = await startMockPanel();
        backend = await startBackend(panel.port, {
            DROP_REJECTED_REQUESTS: 'false',
            PANEL_REQUEST_TIMEOUT_MS: '1000',
        });
    });

    after(async () => {
        if (backend) await backend.stop();
        if (panel) await panel.close();
    });

    it('10. returns clean HTTP status codes for 404, 400, 403, 502, and 504 instead of dropping sockets', async () => {
        const baseHeaders = {
            'User-Agent': 'Happ/2.0',
            'X-Forwarded-For': '203.0.113.55',
            'X-Forwarded-Proto': 'https',
        };

        const missingSub = await rawRequest({
            port: backend.port,
            path: '/nonexistent999',
            headers: baseHeaders,
        });
        assert.equal(missingSub.dropped, false);
        assert.equal(missingSub.status, 404);

        const unknownRoute = await rawRequest({
            port: backend.port,
            path: '/',
            headers: baseHeaders,
        });
        assert.equal(unknownRoute.dropped, false);
        assert.equal(unknownRoute.status, 404);

        const badClientType = await rawRequest({
            port: backend.port,
            path: '/valid123/not-a-valid-client',
            headers: baseHeaders,
        });
        assert.equal(badClientType.dropped, false);
        assert.equal(badClientType.status, 400);

        const plainHttp = await rawRequest({
            port: backend.port,
            path: '/valid123',
            headers: {
                'User-Agent': 'Happ/2.0',
                'X-Forwarded-For': '203.0.113.55',
                'X-Forwarded-Proto': 'http',
            },
        });
        assert.equal(plainHttp.dropped, false);
        assert.equal(plainHttp.status, 403);

        const noCookieAsset = await rawRequest({
            port: backend.port,
            path: '/assets/favicon.svg',
            headers: baseHeaders,
        });
        assert.equal(noCookieAsset.dropped, false);
        assert.equal(noCookieAsset.status, 403);

        const panel500 = await rawRequest({
            port: backend.port,
            path: '/error500',
            headers: baseHeaders,
        });
        assert.equal(panel500.dropped, false);
        assert.equal(panel500.status, 502);

        const panelTimeout = await rawRequest({
            port: backend.port,
            path: '/slow123',
            headers: baseHeaders,
        });
        assert.equal(panelTimeout.dropped, false);
        assert.equal(panelTimeout.status, 504);
    });
});
