import { Response } from 'express';

import { ArgumentsHost, Catch, ExceptionFilter, NotFoundException } from '@nestjs/common';

import { rejectRequest } from '@common/utils';

@Catch(NotFoundException)
export class NotFoundExceptionFilter implements ExceptionFilter {
    constructor(private readonly dropRejectedRequests: boolean = true) {}

    catch(_exception: NotFoundException, host: ArgumentsHost) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse<Response>();

        rejectRequest(response, 404, this.dropRejectedRequests);

        return;
    }
}
