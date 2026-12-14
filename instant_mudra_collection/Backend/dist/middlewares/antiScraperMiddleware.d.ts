import { Request, Response, NextFunction } from 'express';
export declare const getClientIp: (req: Request) => string;
export declare const isIpBlacklisted: (ip: string) => boolean;
export declare const blacklistIp: (ip: string, durationMs?: number) => void;
export declare const clearIpHistory: (ip: string) => void;
/**
 * Layer 6: Anti-Scraping Honeypot / Rapid ID Enumeration Guard
 * Sliding-window tracker to detect bots looping sequential IDs:
 * - If a customer/unauthenticated queries > 2 distinct applicant IDs within 5 minutes
 * - If a staff member queries > 12 distinct lead IDs within 60 seconds
 * Automatically blacklists the offending IP for 30 minutes with HTTP 429 RAPID_ENUMERATION_BLOCKED.
 */
export declare const antiScraperMiddleware: (req: Request, res: Response, next: NextFunction) => any;
declare const _default: {
    antiScraperMiddleware: typeof antiScraperMiddleware;
    getClientIp: typeof getClientIp;
    isIpBlacklisted: typeof isIpBlacklisted;
    blacklistIp: typeof blacklistIp;
    clearIpHistory: typeof clearIpHistory;
};
export default _default;
