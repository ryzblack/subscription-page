import { Request, Response, NextFunction } from 'express';

import { Injectable, Logger, NestMiddleware } from '@nestjs/common';

import { REQUEST_TEMPLATE_TYPE_VALUES } from '@remnawave/backend-contract';

import { TypedConfigService } from '@common/config/app-config';
import { rejectRequest } from '@common/utils';

@Injectable()
export class ClientTypeMiddleware implements NestMiddleware {
    private readonly logger = new Logger(ClientTypeMiddleware.name);
    private readonly allowedClientTypes: ReadonlySet<string> = new Set(
        REQUEST_TEMPLATE_TYPE_VALUES,
    );
    private readonly dropRejectedRequests: boolean;

    constructor(private readonly configService: TypedConfigService) {
        this.dropRejectedRequests = this.configService.getOrThrow('DROP_REJECTED_REQUESTS');
    }

    use(req: Request, res: Response, next: NextFunction) {
        const clientType = req.params.clientType;

        if (clientType && !this.allowedClientTypes.has(clientType)) {
            this.logger.error(`Invalid client type: ${clientType}`);

            rejectRequest(res, 400, this.dropRejectedRequests);
            return;
        }

        next();
    }
}
