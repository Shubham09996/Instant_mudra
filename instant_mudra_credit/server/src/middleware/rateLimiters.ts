import rateLimit, { Options } from 'express-rate-limit';
import { Request, Response } from 'express';

const createCustomLimiter = (
  max: number,
  windowMs: number,
  code: string,
  message: string
) => {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req: Request, res: Response) => {
      res.status(429).json({
        status: 'error',
        code,
        message,
        retryAfterMinutes: Math.ceil(windowMs / (60 * 1000)),
      });
    },
  });
};

// authLimiter: 25 requests per 15 minutes on OTP sending, OTP verification, and login routes
export const authLimiter = createCustomLimiter(
  25,
  15 * 60 * 1000,
  'AUTH_RATE_LIMIT_EXCEEDED',
  'Too many authentication attempts. Please try again after 15 minutes.'
);

// customerOnboardingLimiter: 120 requests per 15 minutes on customer onboarding/dashboard routes
export const customerOnboardingLimiter = createCustomLimiter(
  120,
  15 * 60 * 1000,
  'ONBOARDING_RATE_LIMIT_EXCEEDED',
  'Too many dashboard or onboarding requests. Please slow down.'
);

// telecallerLeadLimiter: 250 requests per 15 minutes on staff lead management routes
export const telecallerLeadLimiter = createCustomLimiter(
  250,
  15 * 60 * 1000,
  'LEAD_RATE_LIMIT_EXCEEDED',
  'Lead management request limit reached. Please wait before retrying.'
);

// documentDownloadLimiter: 60 requests per 15 minutes on document downloads
export const documentDownloadLimiter = createCustomLimiter(
  60,
  15 * 60 * 1000,
  'DOCUMENT_RATE_LIMIT_EXCEEDED',
  'Document download rate limit exceeded. Please wait a few minutes before requesting more documents.'
);

// globalLimiter: 1500 requests per 15 minutes across all IPs to prevent DDoS
export const globalLimiter = createCustomLimiter(
  1500,
  15 * 60 * 1000,
  'GLOBAL_RATE_LIMIT_EXCEEDED',
  'High traffic volume detected from this network. Access temporarily throttled.'
);
