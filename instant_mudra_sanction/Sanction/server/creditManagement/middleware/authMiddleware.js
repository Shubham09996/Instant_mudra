"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.optionalCreditManagerAuth = exports.requireCreditManagerAuth = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const getJwtSecrets = () => {
    return [
        process.env.JWT_SECRET,
        'friendlysalary_super_secret_jwt_key_2026',
        'FriendlySalarySuperSecureSecretKey2026!',
        'your_long_random_secret'
    ].filter(Boolean);
};

const verifyCreditToken = (token) => {
    const secrets = getJwtSecrets();
    let decoded = null;
    let lastError = null;
    for (const secret of secrets) {
        try {
            decoded = jsonwebtoken_1.default.verify(token, secret);
            if (decoded) break;
        } catch (err) {
            lastError = err;
        }
    }
    if (!decoded) {
        throw lastError || new Error('Token verification failed');
    }
    return {
        ...decoded,
        managerId: decoded.managerId || decoded.id || decoded.userId,
        id: decoded.id || decoded.managerId || decoded.userId,
        email: decoded.email,
        name: decoded.name,
        role: decoded.role || 'CREDIT'
    };
};

const extractCandidateTokens = (req) => {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const xAuth = req.headers['x-auth-token'] ? String(req.headers['x-auth-token']).trim() : null;
    const queryToken = req.query?.token ? String(req.query.token).trim() : null;
    return Array.from(new Set([
        bearerToken,
        xAuth,
        req.cookies?.credit_token,
        req.cookies?.token,
        queryToken
    ].filter(Boolean)));
};

const verifyAnyCandidateToken = (req) => {
    const candidates = extractCandidateTokens(req);
    let lastError = null;
    for (const token of candidates) {
        try {
            const decoded = verifyCreditToken(token);
            if (decoded) return decoded;
        } catch (err) {
            lastError = err;
        }
    }
    if (candidates.length === 0) return null;
    throw lastError || new Error('Token verification failed');
};

const requireCreditManagerAuth = (req, res, next) => {
    try {
        const candidates = extractCandidateTokens(req);
        if (candidates.length === 0) {
            res.status(401).json({ status: 'error', message: 'Unauthorized - No token provided' });
            return;
        }
        const decoded = verifyAnyCandidateToken(req);
        const userRole = String(decoded.role || '').trim().toLowerCase();
        if (!userRole.includes('sanction')) {
            console.warn(`[AUTH] Middleware Access Denied: User role "${decoded.role}" is not authorized for Sanction Panel.`);
            res.status(403).json({
                status: 'error',
                message: `Forbidden: Only Sanction Managers and Sanction Officers with role SANCTION are authorized. Your role is "${decoded.role}".`
            });
            return;
        }
        req.user = decoded;
        next();
    }
    catch (error) {
        console.error('Credit manager auth error:', error?.message || error);
        res.status(401).json({ status: 'error', message: 'Unauthorized - Invalid or expired token' });
    }
};
exports.requireCreditManagerAuth = requireCreditManagerAuth;

const optionalCreditManagerAuth = (req, res, next) => {
    try {
        const decoded = verifyAnyCandidateToken(req);
        if (decoded) {
            req.user = decoded;
        }
    }
    catch (error) {
        // Ignore verification errors, just don't set req.user
    }
    next();
};
exports.optionalCreditManagerAuth = optionalCreditManagerAuth;

