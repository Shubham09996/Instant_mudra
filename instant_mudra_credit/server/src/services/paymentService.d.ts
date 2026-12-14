export interface OrderDetailsResponse {
    orderId: string;
    orderAmount: number;
    orderStatus: 'PAID' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED' | 'FAILED';
    paymentMethod?: string;
    transactionReference?: string;
}
export declare class PaymentGatewayService {
    /**
     * Verify Cashfree / Payment Gateway HMAC SHA256 Webhook Signature
     */
    static verifyWebhookSignature(rawPayload: string | Buffer, signature: string, secret?: string): boolean;
    /**
     * Directly queries payment gateway API to confirm real-time order status before DB state changes.
     * Defends against spoofed webhook payloads.
     */
    static fetchVerifiedGatewayOrderStatus(orderId: string): Promise<OrderDetailsResponse>;
    /**
     * Process Verified Payment.
     * CRITICAL: Client-supplied flags (like forceSuccess, forcePaid, bypass) are completely ignored.
     */
    static processPaymentConfirmation(params: {
        orderId: string;
        gatewayStatus: string;
        amount?: number;
        transactionReference?: string;
        rawBody?: any;
    }): Promise<{
        success: boolean;
        message: string;
        paid: boolean;
    }>;
}
