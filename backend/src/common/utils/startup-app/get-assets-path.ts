import path from 'node:path';

import { isDevelopment } from './is-development';

export function getAssetsPath(): string {
    const overridePath = process.env.FRONTEND_DIST_PATH?.trim();
    if (overridePath) {
        return path.resolve(overridePath);
    }

    return isDevelopment() ? path.resolve(process.cwd(), 'dev_frontend') : '/opt/app/frontend';
}
