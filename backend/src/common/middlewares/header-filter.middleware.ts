import { Request, Response, NextFunction } from 'express';

/**
 * Kept as a backward-compatible pass-through export.
 * Outbound and inbound header sanitization is performed per upstream call in AxiosService
 * so that req.headers remains intact for Remnawave SRR and clients without User-Agent are not dropped.
 */
export function headerFilterMiddleware(_req: Request, _res: Response, next: NextFunction) {
    next();
}
