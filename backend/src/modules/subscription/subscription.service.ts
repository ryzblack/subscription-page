import { Request, Response } from 'express';

import { Injectable, Logger } from '@nestjs/common';

import { TRequestTemplateTypeKeys } from '@remnawave/backend-contract';

import { AxiosService } from '@common/axios/axios.service';
import { TypedConfigService } from '@common/config/app-config';
import { rejectRequest } from '@common/utils';

@Injectable()
export class SubscriptionService {
    private readonly logger = new Logger(SubscriptionService.name);
    private readonly dropRejectedRequests: boolean;

    constructor(
        private readonly axiosService: AxiosService,
        private readonly configService: TypedConfigService,
    ) {
        this.dropRejectedRequests = this.configService.getOrThrow('DROP_REJECTED_REQUESTS');
    }

    public async serveSubscriptionPage(
        clientIp: string,
        req: Request,
        res: Response,
        shortUuid: string,
        clientType?: TRequestTemplateTypeKeys,
    ): Promise<void> {
        try {
            const subscriptionDataResponse = await this.axiosService.getSubscription(
                clientIp,
                shortUuid,
                req.headers,
                !!clientType,
                clientType,
            );

            if (subscriptionDataResponse.status === 'not_found') {
                rejectRequest(res, 404, this.dropRejectedRequests);
                return;
            }

            if (subscriptionDataResponse.status === 'upstream_error') {
                rejectRequest(res, subscriptionDataResponse.httpStatus, this.dropRejectedRequests);
                return;
            }

            if (subscriptionDataResponse.headers) {
                for (const [key, value] of Object.entries(subscriptionDataResponse.headers)) {
                    if (!key || value === undefined) continue;
                    try {
                        res.setHeader(key, value as string | string[]);
                    } catch (headerError) {
                        this.logger.warn(`Skipped invalid upstream header "${key}": ${headerError}`);
                    }
                }
            }

            res.status(200).send(subscriptionDataResponse.subscription);
            return;
        } catch (error) {
            this.logger.error('Error in serveSubscriptionPage', error);

            rejectRequest(res, 502, this.dropRejectedRequests);
            return;
        }
    }
}
