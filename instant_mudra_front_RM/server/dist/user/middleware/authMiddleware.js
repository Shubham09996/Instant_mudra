"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authMiddleware = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const authMiddleware = (req, res, next) => {
    try {
        let token = req.cookies?.token;
        if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
            token = req.headers.authorization.split(' ')[1];
        }
        if (token) {
            try {
                const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || 'Friendly SalarySuperSecureSecretKey2026!');
                req.user = decoded;
                const authUserId = req.user.userId || req.user.id || req.user.customerId;
                if (authUserId) {
                    req.userId = authUserId;
                    if (!req.body)
                        req.body = {};
                    req.body.userId = authUserId;
                    // For customer requests, enforce their own userId
                    const paramUserId = req.params?.userId || req.params?.id;
                    const role = String(req.user.role || '').toLowerCase();
                    if (paramUserId && String(paramUserId).trim() !== String(authUserId).trim() && !['admin', 'superadmin', 'telecaller', 'credit', 'fcu'].includes(role)) {
                        res.status(403).json({
                            status: 'error',
                            code: 'IDOR_ACCESS_DENIED',
                            message: "Access Denied: You do not have permission to view or modify another applicant's records."
                        });
                        return;
                    }
                    if (!paramUserId && req.params) {
                        req.params.userId = authUserId.toString();
                    }
                }
                return next();
            }
            catch (err) {
                console.warn('[Auth Middleware] Token verification failed:', err.message);
                res.status(401).json({ status: 'error', message: 'Unauthorized - Invalid or expired session token' });
                return;
            }
        }
        // Allow verified internal server calls carrying verified CLIENT_SECURITY_KEY
        const clientKey = req.headers['x-client-signature'];
        if (clientKey && process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY) {
            const explicitUserId = req.headers['x-user-id'] || req.body?.userId || req.params?.userId;
            if (explicitUserId) {
                req.user = { userId: explicitUserId, role: 'SYSTEM_INTERNAL' };
                req.userId = explicitUserId;
                return next();
            }
        }
        // Reject all unauthenticated access
        res.status(401).json({
            status: 'error',
            code: 'UNAUTHORIZED_ACCESS',
            message: 'Unauthorized - Valid session token required. Please verify your mobile number or sign in.'
        });
    }
    catch (error) {
        console.error('Auth middleware error:', error);
        res.status(401).json({ status: 'error', message: 'Unauthorized - Authentication failed' });
    }
};
exports.authMiddleware = authMiddleware;
