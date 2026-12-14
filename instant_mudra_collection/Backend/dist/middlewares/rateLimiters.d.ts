/**
 * Layer 5: Multi-Tier Rate Limiting
 */
export declare const authLimiter: import("express-rate-limit").RateLimitRequestHandler;
export declare const customerOnboardingLimiter: import("express-rate-limit").RateLimitRequestHandler;
export declare const telecallerLeadLimiter: import("express-rate-limit").RateLimitRequestHandler;
export declare const documentDownloadLimiter: import("express-rate-limit").RateLimitRequestHandler;
export declare const globalLimiter: import("express-rate-limit").RateLimitRequestHandler;
declare const _default: {
    authLimiter: import("express-rate-limit").RateLimitRequestHandler;
    customerOnboardingLimiter: import("express-rate-limit").RateLimitRequestHandler;
    telecallerLeadLimiter: import("express-rate-limit").RateLimitRequestHandler;
    documentDownloadLimiter: import("express-rate-limit").RateLimitRequestHandler;
    globalLimiter: import("express-rate-limit").RateLimitRequestHandler;
};
export default _default;
