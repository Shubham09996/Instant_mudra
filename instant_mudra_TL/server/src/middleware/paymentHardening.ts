import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

/**
 * Layer 9: Payment Security & Client Bypass Elimination Middleware
 * Strips client-supplied bypass flags and rejects tampering attempts
 */
export const paymentBypassGuard = (req: Request, res: Response, next: NextFunction): void => {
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

/**
 * Webhook HMAC SHA256 signature verifier
 */
export const verifyCashfreeWebhookSignature = (
  rawBody: string | Buffer,
  timestamp: string,
  signature: string,
  secretKey: string
): boolean => {
  try {
    const dataToSign = `${timestamp}${rawBody.toString()}`;
    const expectedSignature = crypto
      .createHmac('sha256', secretKey)
      .update(dataToSign)
      .digest('base64');

    return crypto.timingSafeEqual(
      Buffer.from(signature, 'utf8'),
      Buffer.from(expectedSignature, 'utf8')
    );
  } catch {
    return false;
  }
};

/**
 * Validates repayment order creation ownership
 */
export const enforceOrderCreationOwnership = (req: Request, res: Response, next: NextFunction): void => {
  const authUser = (req as any).user || (req as any).telecaller;
  const authUserId = authUser?.userId || authUser?.id || (req as any).userId;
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
