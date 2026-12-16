import { NextFunction, Request, Response } from 'express';

import { Logger } from '@nestjs/common';

import { rejectRequest } from '@common/utils';

const logger = new Logger('ProxyCheckMiddleware');

function getFirstHeaderValue(value: string | string[] | undefined): string {
    if (!value) {
        return '';
    }

    const raw = Array.isArray(value) ? value[0] : value;
    return raw.split(',')[0]?.trim().toLowerCase() ?? '';
}

function hasReverseProxyHeader(req: Request): boolean {
    if (req.headers['x-forwarded-for']) {
        return true;
    }

    const forwarded = req.headers['forwarded'];
    if (typeof forwarded === 'string' && /(?:^|[;,\s])for\s*=/i.test(forwarded)) {
        return true;
    }

    return false;
}

function isHttpsForwarded(req: Request): boolean {
    const xfp = getFirstHeaderValue(req.headers['x-forwarded-proto']);
    if (xfp) {
        return xfp === 'https';
    }

    const xfs = getFirstHeaderValue(req.headers['x-forwarded-scheme']);
    if (xfs) {
        return xfs === 'https';
    }

    const forwarded = req.headers['forwarded'];
    if (typeof forwarded === 'string') {
        const firstHop = forwarded.split(',')[0] ?? '';
        return /(?:^|[;\s])proto\s*=\s*"?https"?(?:[;\s]|$)/i.test(firstHop);
    }

    return false;
}

export function createProxyCheckMiddleware(dropRejectedRequests: boolean) {
    return function proxyCheckMiddlewareHandler(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        const isProxy = hasReverseProxyHeader(req);
        const isHttps = isHttpsForwarded(req);

        if (!isHttps || !isProxy) {
            logger.debug(
                `X-Forwarded-For: ${req.headers['x-forwarded-for']}, X-Forwarded-Proto: ${req.headers['x-forwarded-proto']}, X-Forwarded-Scheme: ${req.headers['x-forwarded-scheme']}, Forwarded: ${req.headers['forwarded']}`,
            );

            logger.error('Reverse proxy and HTTPS are required.');
            rejectRequest(res, 403, dropRejectedRequests);
            return;
        }

        return next();
    };
}

export const proxyCheckMiddleware = createProxyCheckMiddleware(true);
