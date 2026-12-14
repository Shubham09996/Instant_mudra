"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforceOrderCreationOwnership = exports.verifyCashfreeWebhookSignature = exports.paymentBypassGuard = void 0;
const crypto_1 = __importDefault(require("crypto"));
/**
 * Layer 9: Payment Security & Client Bypass Elimination Middleware
 * Strips client-supplied bypass flags and rejects tampering attempts
 */
const paymentBypassGuard = (req, res, next) => {
    if (req.body && typeof req.body === 'object') {
        // Prohibit client from sending bypass flags like forceSuccess, bypassGateway, mockSuccess, isTestMode
        const prohibitedFlags = ['forceSuccess', 'forcesuccess', 'bypassGateway', 'mockPaid', 'skipVerification'];
        for (const flag of prohibitedFlags) {
            if (req.body[flag] !== undefined) {
                // Strip the prohibited flag and reject if attempting unauthorized privilege escalation
                delete req.body[flag];
                res.status(400).json({
                    status: 'error',
                    code: 'PAYMENT_TAMPERING_DETECTED',
                    message: 'Client-side payment verification bypass flags are strictly prohibited.'
                });
                return;
            }
        }
    }
    next();
};
exports.paymentBypassGuard = paymentBypassGuard;
/**
 * Webhook HMAC SHA256 signature verifier
 */
const verifyCashfreeWebhookSignature = (rawBody, timestamp, signature, secretKey) => {
    try {
        const dataToSign = `${timestamp}${rawBody.toString()}`;
        const expectedSignature = crypto_1.default
            .createHmac('sha256', secretKey)
            .update(dataToSign)
            .digest('base64');
        return crypto_1.default.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expectedSignature, 'utf8'));
    }
    catch {
        return false;
    }
};
exports.verifyCashfreeWebhookSignature = verifyCashfreeWebhookSignature;
/**
 * Validates repayment order creation ownership
 */
const enforceOrderCreationOwnership = (req, res, next) => {
    const authUser = req.user || req.telecaller;
    const authUserId = authUser?.userId || authUser?.id || req.userId;
    const requestedUserId = req.body?.userId || req.body?.user_id;
    if (requestedUserId && authUserId && String(requestedUserId).trim() !== String(authUserId).trim()) {
        const role = String(authUser?.role || '').toLowerCase();
        if (!['admin', 'superadmin', 'tl', 'team_leader'].includes(role)) {
            res.status(403).json({
                status: 'error',
                code: 'PAYMENT_IDOR_BLOCKED',
                message: 'Forbidden: Cannot create repayment order on behalf of another user.'
            });
            return;
        }
    }
    next();
};
exports.enforceOrderCreationOwnership = enforceOrderCreationOwnership;
