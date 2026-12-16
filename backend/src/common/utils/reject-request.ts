import { Response } from 'express';

/**
 * Rejects a request either by closing the underlying TCP socket (upstream stealth default)
 * or by returning a clean HTTP status code when DROP_REJECTED_REQUESTS=false.
 */
export function rejectRequest(
    res: Response,
    statusCode: number,
    dropRejectedRequests: boolean,
): void {
    if (dropRejectedRequests || res.headersSent) {
        res.socket?.destroy();
        return;
    }

    res.status(statusCode).end();
}
