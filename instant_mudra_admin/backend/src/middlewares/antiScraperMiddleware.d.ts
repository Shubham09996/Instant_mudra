import type { Request, Response, NextFunction, RequestHandler } from 'express';

export function getClientIp(req: Request): string;
export function isAllowedOriginOrReferer(originOrReferer?: string | null): boolean;
export const antiScraperGuard: RequestHandler;
export function clearBlacklist(): void;
export function blacklistIpManually(ip: string, durationMs?: number): void;
export function isIpBlacklisted(ip: string): boolean;

declare const _default: {
  antiScraperGuard: RequestHandler;
  getClientIp: (req: Request) => string;
  clearBlacklist: () => void;
  blacklistIpManually: (ip: string, durationMs?: number) => void;
  isIpBlacklisted: (ip: string) => boolean;
};

export default _default;
