import { Request, Response, NextFunction } from 'express';

import { Injectable, NestMiddleware } from '@nestjs/common';

import { TypedConfigService } from '@common/config/app-config';
import { rejectRequest } from '@common/utils';

import { MarzbanService } from './marzban.service';

@Injectable()
export class MarzbanMiddleware implements NestMiddleware {
    private readonly dropRejectedRequests: boolean;

    constructor(
        private readonly marzbanService: MarzbanService,
        private readonly configService: TypedConfigService,
    ) {
        this.dropRejectedRequests = this.configService.getOrThrow('DROP_REJECTED_REQUESTS');
    }

    async use(
        req: { clientIp: string; resolvedShortUuid?: string | null } & Request,
        res: Response,
        next: NextFunction,
    ) {
        const marzbanShortUuid = req.params.shortUuid;

        const resolvedShortUuid = await this.marzbanService.resolveShortUuid(
            marzbanShortUuid,
            req.clientIp,
        );

        if (resolvedShortUuid.dropConnection) {
            rejectRequest(res, 404, this.dropRejectedRequests);
            return;
        }

        if (resolvedShortUuid.shortUuid) {
            req.resolvedShortUuid = resolvedShortUuid.shortUuid;
        }

        next();
    }
}
