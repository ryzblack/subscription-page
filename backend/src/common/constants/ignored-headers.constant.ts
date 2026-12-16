export const IGNORED_HEADERS = new Set([
    'accept-encoding',
    'alt-svc',
    'authorization',
    'cache-control',
    'cdn-loop',
    'cf-access-client-id',
    'cf-access-client-secret',
    'cf-cache-status',
    'cf-connecting-ip',
    'cf-ew-via',
    'cf-ipcountry',
    'cf-ray',
    'cf-visitor',
    'connection',
    'content-encoding',
    'content-length',
    'content-security-policy',
    'cookie',
    'cross-origin-opener-policy',
    'cross-origin-resource-policy',
    'date',
    'etag',
    'expires',
    'fastly-client-ip',
    'forwarded',
    'forwarded-for',
    'host',
    'keep-alive',
    'last-modified',
    'nel',
    'origin-agent-cluster',
    'pragma',
    'proxy-authenticate',
    'proxy-authorization',
    'proxy-connection',
    'report-to',
    'server',
    'set-cookie',
    'te',
    'trailer',
    'transfer-encoding',
    'true-client-ip',
    'upgrade',
    'via',
    'x-api-key',
    'x-client-ip',
    'x-cluster-client-ip',
    'x-forwarded',
    'x-forwarded-for',
    'x-forwarded-host',
    'x-forwarded-port',
    'x-forwarded-proto',
    'x-forwarded-scheme',
    'x-forwarded-server',
    'x-original-forwarded-for',
    'x-original-uri',
    'x-real-ip',
    'x-real-port',
    'x-remnawave-client-type',
    'x-remnawave-real-ip',
    'x-subpage-version',
]);

const IGNORED_OUTBOUND_PREFIXES = ['dguard-', 'x-ddos-'];

export function isIgnoredOutboundHeader(name: string): boolean {
    const normalized = name.toLowerCase();
    if (IGNORED_HEADERS.has(normalized)) {
        return true;
    }

    return IGNORED_OUTBOUND_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function isIgnoredResponseHeader(name: string): boolean {
    return IGNORED_HEADERS.has(name.toLowerCase());
}
