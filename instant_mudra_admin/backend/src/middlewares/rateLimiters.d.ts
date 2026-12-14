import type { RequestHandler } from 'express';

export const authLimiter: RequestHandler;
export const customerOnboardingLimiter: RequestHandler;
export const telecallerLeadLimiter: RequestHandler;
export const documentDownloadLimiter: RequestHandler;
export const globalLimiter: RequestHandler;

declare const _default: {
  authLimiter: RequestHandler;
  customerOnboardingLimiter: RequestHandler;
  telecallerLeadLimiter: RequestHandler;
  documentDownloadLimiter: RequestHandler;
  globalLimiter: RequestHandler;
};

export default _default;
