import rateLimit from 'express-rate-limit';

const createCustomLimiter = (max, windowMs, code, message) => {
    return rateLimit({
        windowMs,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        skip: (req) => {
            // Never throttle authenticated staff members performing underwriting, document reviews or queue lookups
            const authHeader = req.headers.authorization || '';
            if (authHeader.startsWith('Bearer ')) return true;
            // Also skip internal localhost health or proxy checks
            const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';
            if (clientIp.includes('127.0.0.1') || clientIp === '::1') return true;
            return false;
        },
        handler: (req, res) => {
            res.status(429).json({
                status: 'error',
                code,
                message,
                retryAfterMinutes: Math.ceil(windowMs / (60 * 1000)),
            });
        },
    });
};

// authLimiter: 60 requests per 15 minutes on OTP sending, OTP verification, and login routes
export const authLimiter = createCustomLimiter(60, 15 * 60 * 1000, 'AUTH_RATE_LIMIT_EXCEEDED', 'Too many authentication attempts. Please try again after 15 minutes.');

// customerOnboardingLimiter: 2000 requests per 15 minutes on customer onboarding/dashboard routes
export const customerOnboardingLimiter = createCustomLimiter(2000, 15 * 60 * 1000, 'ONBOARDING_RATE_LIMIT_EXCEEDED', 'Too many dashboard or onboarding requests. Please slow down.');

// telecallerLeadLimiter: 5000 requests per 15 minutes on staff lead management routes (skips authenticated staff)
export const telecallerLeadLimiter = createCustomLimiter(5000, 15 * 60 * 1000, 'LEAD_RATE_LIMIT_EXCEEDED', 'Lead management request limit reached. Please wait before retrying.');

// documentDownloadLimiter: 1000 requests per 15 minutes on document downloads
export const documentDownloadLimiter = createCustomLimiter(1000, 15 * 60 * 1000, 'DOCUMENT_RATE_LIMIT_EXCEEDED', 'Document download rate limit exceeded. Please wait a few minutes before requesting more documents.');

// globalLimiter: 20000 requests per 15 minutes across all IPs to prevent DDoS
export const globalLimiter = createCustomLimiter(20000, 15 * 60 * 1000, 'GLOBAL_RATE_LIMIT_EXCEEDED', 'High traffic volume detected from this network. Access temporarily throttled.');
