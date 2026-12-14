"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RazorpayService = void 0;
const axios_1 = __importDefault(require("axios"));
const crypto_1 = __importDefault(require("crypto"));
class RazorpayService {
    static getKeyId() {
        return (process.env.RAZORPAY_KEY_ID || 'rzp_live_Tstgvc7J9mCLSZ').trim();
    }
    static getKeySecret() {
        return (process.env.RAZORPAY_KEY_SECRET || '4Tx7Dgr2REY4BDTMKPSJBcfd').trim();
    }
    static getAuthHeader() {
        const keyId = this.getKeyId();
        const keySecret = this.getKeySecret();
        const token = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        return {
            'Authorization': `Basic ${token}`,
            'Content-Type': 'application/json'
        };
    }
    /**
     * Create an order on Razorpay Payment Gateway
     * @param {Object} params - { amount (in rupees), currency, receipt, notes }
     */
    static async createOrder(params) {
        const keyId = this.getKeyId();
        const headers = this.getAuthHeader();
        // Convert rupees to paise (integer)
        const amountInRupees = Number(params.amount || params.orderAmount || 0);
        const amountInPaise = Math.round(amountInRupees * 100);
        if (amountInPaise <= 0) {
            throw new Error('Invalid order amount. Amount must be greater than 0.');
        }
        const receipt = params.receipt || `rcpt_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        const payload = {
            amount: amountInPaise,
            currency: params.currency || 'INR',
            receipt: String(receipt).slice(0, 40),
            notes: {
                loanId: String(params.loanId || ''),
                loanNumber: String(params.loanNumber || ''),
                userId: String(params.userId || ''),
                customerName: String(params.customerName || ''),
                customerMobile: String(params.customerMobile || ''),
                ...(params.notes || {})
            }
        };
        try {
            console.log(`[RazorpayService] Creating order for ₹${amountInRupees} (${amountInPaise} paise)...`);
            const response = await axios_1.default.post('https://api.razorpay.com/v1/orders', payload, {
                headers,
                timeout: 15000
            });
            const order = response.data;
            return {
                success: true,
                orderId: order.id,
                amount: amountInRupees,
                amountPaise: order.amount,
                currency: order.currency,
                receipt: order.receipt,
                status: order.status,
                keyId: keyId,
                order
            };
        }
        catch (error) {
            const errMsg = error?.response?.data?.error?.description || error?.response?.data?.message || error.message;
            console.error('[RazorpayService] Order creation error:', errMsg, error?.response?.data);
            return {
                success: false,
                error: errMsg,
                keyId: keyId
            };
        }
    }
    /**
     * Create a Razorpay Hosted Payment Link (Works across any domain via rzp.io)
     */
    static async createPaymentLink(params) {
        const keyId = this.getKeyId();
        const headers = this.getAuthHeader();
        const amountInRupees = Number(params.amount || params.orderAmount || 0);
        const amountInPaise = Math.round(amountInRupees * 100);
        if (amountInPaise <= 0) {
            throw new Error('Invalid order amount. Amount must be greater than 0.');
        }
        const payload = {
            amount: amountInPaise,
            currency: params.currency || 'INR',
            accept_partial: false,
            reference_id: `PL_${params.loanId || Date.now()}_${Date.now()}`.slice(0, 40),
            description: `Friendly Salary Loan Repayment #${params.loanNumber || params.loanId || ''}`,
            customer: {
                name: params.customerName || 'Valued Borrower',
                contact: (params.customerMobile || '').replace(/\D/g, '').slice(-10),
                email: params.customerEmail || ''
            },
            notify: {
                sms: true,
                email: Boolean(params.customerEmail)
            },
            reminder_enable: true,
            notes: {
                loanId: String(params.loanId || ''),
                loanNumber: String(params.loanNumber || ''),
                paymentType: params.paymentType || 'full'
            },
            callback_url: `${(process.env.CLIENT_URL || process.env.FRONTEND_URL || 'https://instant-mudra.onrender.com').replace(/\/+$/, '')}/loan-dashboard`,
            callback_method: 'get'
        };
        try {
            console.log(`[RazorpayService] Creating Hosted Payment Link for ₹${amountInRupees}...`);
            const response = await axios_1.default.post('https://api.razorpay.com/v1/payment_links', payload, {
                headers,
                timeout: 15000
            });
            return {
                success: true,
                paymentLinkId: response.data.id,
                shortUrl: response.data.short_url,
                data: response.data,
                keyId: keyId
            };
        }
        catch (error) {
            const errMsg = error?.response?.data?.error?.description || error?.response?.data?.message || error.message;
            console.error('[RazorpayService] createPaymentLink error:', errMsg, error?.response?.data);
            return {
                success: false,
                error: errMsg,
                keyId: keyId
            };
        }
    }
    /**
     * Verify payment signature from Razorpay Checkout callback
     */
    static verifyPaymentSignature(params) {
        try {
            const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = params;
            if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
                return false;
            }
            const keySecret = this.getKeySecret();
            const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
            const expectedSignature = crypto_1.default
                .createHmac('sha256', keySecret)
                .update(payload)
                .digest('hex');
            const isMatch = (expectedSignature === razorpay_signature);
            if (!isMatch) {
                console.warn('[RazorpayService] Signature mismatch! Expected:', expectedSignature, 'Got:', razorpay_signature);
            }
            return isMatch;
        }
        catch (error) {
            console.error('[RazorpayService] Signature verification error:', error);
            return false;
        }
    }
    /**
     * Verify Webhook Signature
     */
    static verifyWebhookSignature(bodyString, signature, webhookSecret) {
        try {
            const secret = webhookSecret || process.env.RAZORPAY_WEBHOOK_SECRET || this.getKeySecret();
            const expectedSignature = crypto_1.default
                .createHmac('sha256', secret)
                .update(bodyString)
                .digest('hex');
            return expectedSignature === signature;
        }
        catch (error) {
            console.error('[RazorpayService] Webhook signature verification error:', error);
            return false;
        }
    }
    /**
     * Fetch Payment details from Razorpay
     */
    static async fetchPayment(paymentId) {
        const headers = this.getAuthHeader();
        try {
            const response = await axios_1.default.get(`https://api.razorpay.com/v1/payments/${paymentId}`, {
                headers,
                timeout: 10000
            });
            return {
                success: true,
                payment: response.data
            };
        }
        catch (error) {
            const errMsg = error?.response?.data?.error?.description || error?.message;
            console.error(`[RazorpayService] Fetch payment ${paymentId} error:`, errMsg);
            return {
                success: false,
                error: errMsg
            };
        }
    }
    /**
     * Fetch Order details from Razorpay
     */
    static async fetchOrder(orderId) {
        const headers = this.getAuthHeader();
        try {
            const response = await axios_1.default.get(`https://api.razorpay.com/v1/orders/${orderId}`, {
                headers,
                timeout: 10000
            });
            return {
                success: true,
                order: response.data
            };
        }
        catch (error) {
            const errMsg = error?.response?.data?.error?.description || error?.message;
            console.error(`[RazorpayService] Fetch order ${orderId} error:`, errMsg);
            return {
                success: false,
                error: errMsg
            };
        }
    }
    /**
     * Fetch all payments for an Order
     */
    static async fetchOrderPayments(orderId) {
        const headers = this.getAuthHeader();
        try {
            const response = await axios_1.default.get(`https://api.razorpay.com/v1/orders/${orderId}/payments`, {
                headers,
                timeout: 10000
            });
            return {
                success: true,
                items: response.data?.items || []
            };
        }
        catch (error) {
            const errMsg = error?.response?.data?.error?.description || error?.message;
            console.error(`[RazorpayService] Fetch order payments ${orderId} error:`, errMsg);
            return {
                success: false,
                error: errMsg,
                items: []
            };
        }
    }
}
exports.RazorpayService = RazorpayService;
