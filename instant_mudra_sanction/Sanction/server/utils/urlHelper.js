"use strict";

const DEFAULT_SANCTION_BACKEND_URL = 'https://instant-mudra-4.onrender.com';
const DEFAULT_SANCTION_FRONTEND_URL = 'https://instant-mudra-tys3.vercel.app';

const isLocalHostValue = (val) => {
    if (!val) return false;
    return /(?:^|\/\/)(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/i.test(String(val).trim());
};

const normalizeBaseUrl = (raw) => {
    let base = String(raw || '').trim();
    if (!base) return '';
    if (!/^https?:\/\//i.test(base)) {
        base = isLocalHostValue(base) ? `http://${base}` : `https://${base}`;
    }
    return base.replace(/\/+$/, '');
};

const getRequestOrigin = (req) => {
    if (!req || typeof req.get !== 'function') return '';
    const rawHost = req.get('x-forwarded-host') || req.get('host') || '';
    const host = String(rawHost).split(',')[0].trim();
    if (!host) return '';
    const rawProto = (req.headers && req.headers['x-forwarded-proto']) || req.protocol || 'https';
    let proto = String(rawProto).split(',')[0].trim().toLowerCase() || 'https';
    if (host.includes('onrender.com') || host.includes('vercel.app')) {
        proto = 'https';
    }
    return normalizeBaseUrl(`${proto}://${host}`);
};

const resolvePublicBackendUrl = (req) => {
    const reqOrigin = getRequestOrigin(req);
    if (reqOrigin && !isLocalHostValue(reqOrigin)) {
        return reqOrigin;
    }
    const envCandidates = [
        process.env.SANCTION_BASE_URL,
        process.env.BACKEND_URL,
        process.env.APP_BASE_URL
    ];
    for (const candidate of envCandidates) {
        const normalized = normalizeBaseUrl(candidate);
        if (normalized && !isLocalHostValue(normalized)) {
            return normalized;
        }
    }
    if (reqOrigin) {
        return reqOrigin;
    }
    return DEFAULT_SANCTION_BACKEND_URL;
};

const resolvePublicFrontendUrl = (req) => {
    const reqOrigin = getRequestOrigin(req);
    const envCandidates = [
        process.env.FRONTEND_URL,
        process.env.FRONTEND_BASE
    ];
    for (const candidate of envCandidates) {
        const normalized = normalizeBaseUrl(candidate);
        if (normalized && !isLocalHostValue(normalized)) {
            return normalized;
        }
    }
    if (reqOrigin && isLocalHostValue(reqOrigin)) {
        const localEnv = normalizeBaseUrl(process.env.FRONTEND_URL || process.env.FRONTEND_BASE);
        if (localEnv) return localEnv;
    }
    return DEFAULT_SANCTION_FRONTEND_URL;
};

const sanitizePublicUrl = (url, req) => {
    const raw = String(url || '').trim();
    if (!raw) return '';
    const publicBase = resolvePublicBackendUrl(req);
    if (!isLocalHostValue(publicBase) && /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?/i.test(raw)) {
        return raw.replace(/^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?/i, publicBase);
    }
    return raw;
};

module.exports = {
    DEFAULT_SANCTION_BACKEND_URL,
    DEFAULT_SANCTION_FRONTEND_URL,
    isLocalHostValue,
    resolvePublicBackendUrl,
    resolvePublicFrontendUrl,
    sanitizePublicUrl
};
