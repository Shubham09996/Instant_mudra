"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalLimiter = exports.documentDownloadLimiter = exports.telecallerLeadLimiter = exports.customerOnboardingLimiter = exports.authLimiter = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));

/**
 * Helper to check if request is from internal Credit Management or authenticated staff
 */
const isInternalOrAuthenticated = (req) => {
    const url = req.originalUrl || req.url || req.path || '';
    if (url.includes('/api/credit-management') ||
        url.includes('/CRDPANEL') ||
        url.includes('/heartbeat') ||
        url.includes('/api/health')) {
        return true;
    }
    const token = req.cookies?.credit_token || req.cookies?.token || req.cookies?.telecaller_token;
    const authHeader = req.headers?.authorization;
    if (token || authHeader) {
        return true;
    }
    return false;
};

/**
 * LAYER 5: Multi-Tier Rate Limiting
 */

exports.authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'error',
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts. Please try again after 15 minutes.'
    }
});

exports.customerOnboardingLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'error',
        code: 'ONBOARDING_RATE_LIMIT_EXCEEDED',
        message: 'Too many onboarding requests. Please wait a few moments before continuing.'
    }
});

exports.telecallerLeadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    standardHeaders: true,
    legacyHeaders: false,
    skip: isInternalOrAuthenticated,
    message: {
        status: 'error',
        code: 'STAFF_RATE_LIMIT_EXCEEDED',
        message: 'Staff request threshold exceeded. Please try again in 15 minutes.'
    }
});

exports.documentDownloadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    skip: isInternalOrAuthenticated,
    message: {
        status: 'error',
        code: 'DOCUMENT_RATE_LIMIT_EXCEEDED',
        message: 'Too many document requests. Please try again in 15 minutes.'
    }
});

exports.globalLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 10000,
    standardHeaders: true,
    legacyHeaders: false,
    skip: isInternalOrAuthenticated,
    message: {
        status: 'error',
        code: 'GLOBAL_RATE_LIMIT_EXCEEDED',
        message: 'Global traffic limit reached. Please slow down your requests.'
    }
});
