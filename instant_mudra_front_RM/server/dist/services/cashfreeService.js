"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CashfreeService = void 0;
const axios_1 = __importDefault(require("axios"));
const crypto_1 = __importDefault(require("crypto"));
class CashfreeService {
    static getEnv() {
        return (process.env.CASHFREE_ENV || 'production').toLowerCase() === 'sandbox' ? 'sandbox' : 'production';
    }
    static getBaseUrl() {
        return this.getEnv() === 'sandbox'
            ? 'https://sandbox.cashfree.com/pg'
            : 'https://api.cashfree.com/pg';
    }
    static getAppId() {
        const val = String(process.env.CASHFREE_APP_ID || '').trim();
        if (!val)
            throw new Error('CASHFREE_APP_ID is missing in environment configuration');
        return val;
    }
    static getSecretKey() {
        const val = String(process.env.CASHFREE_SECRET_KEY || '').trim();
        if (!val)
            throw new Error('CASHFREE_SECRET_KEY is missing in environment configuration');
        return val;
    }
    static getHeaders() {
        const appId = this.getAppId();
        const secretKey = this.getSecretKey();
        const apiVersion = process.env.CASHFREE_API_VERSION || '2023-08-01';
        return {
            'x-client-id': appId,
            'x-client-secret': secretKey,
            'x-api-version': apiVersion,
            'Content-Type': 'application/json'
        };
    }
    /**
     * Create an order on Cashfree Payment Gateway
     */
    static async createOrder(params) {
        const baseUrl = this.getBaseUrl();
        const headers = this.getHeaders();
        const defaultClient = (process.env.CLIENT_URL || process.env.FRONTEND_URL || 'https://instant-mudra.onrender.com').replace(/\/+$/, '');
        const defaultBackend = (process.env.BACKEND_URL || 'https://instant-mudra-1.onrender.com').replace(/\/+$/, '');
        let returnUrl = params.returnUrl || `${defaultClient}/loan-dashboard?order_id={order_id}`;
        if (returnUrl.startsWith('http://localhost') || returnUrl.startsWith('http://127.0.0.1')) {
            returnUrl = `${defaultClient}/loan-dashboard?order_id={order_id}`;
        }
        else if (returnUrl.startsWith('http://')) {
            returnUrl = returnUrl.replace('http://', 'https://');
        }
        let notifyUrl = params.notifyUrl || `${defaultBackend}/api/payments/cashfree-webhook`;
        if (notifyUrl.startsWith('http://localhost') || notifyUrl.startsWith('http://127.0.0.1')) {
            notifyUrl = `${defaultBackend}/api/payments/cashfree-webhook`;
        }
        else if (notifyUrl.startsWith('http://')) {
            notifyUrl = notifyUrl.replace('http://', 'https://');
        }
        const cleanPhone = String(params.customerPhone || '').replace(/\D/g, '').slice(-10) || '9999999999';
        const cleanCustId = String(params.customerId || '0').replace(/[^a-zA-Z0-9_-]/g, '') || '0';
        const cleanEmail = String(params.customerEmail || '').trim() || 'customer@friendlysalary.com';
        const payload = {
            order_id: params.orderId,
            order_amount: Number(Number(params.orderAmount).toFixed(2)),
            order_currency: params.orderCurrency || 'INR',
            customer_details: {
                customer_id: `CUST_${cleanCustId}`,
                customer_phone: cleanPhone,
                customer_name: String(params.customerName || 'Borrower').slice(0, 100),
                customer_email: cleanEmail
            },
            order_meta: {
                return_url: returnUrl,
                notify_url: notifyUrl
            },
            order_tags: params.orderTags || undefined,
            order_note: params.orderNote || `Friendly Salary Loan Repayment - Order ${params.orderId}`
        };
        try {
            console.log(`[CashfreeService] Creating PG order ${params.orderId} for ₹${payload.order_amount}...`);
            const response = await axios_1.default.post(`${baseUrl}/orders`, payload, { headers, timeout: 15000 });
            return {
                success: true,
                data: response.data,
                paymentSessionId: response.data.payment_session_id,
                orderId: response.data.order_id,
                orderStatus: response.data.order_status
            };
        }
        catch (error) {
            console.error('[CashfreeService] Order creation error:', error?.response?.data || error.message);
            return {
                success: false,
                error: error?.response?.data?.message || error.message,
                orderId: params.orderId
            };
        }
    }
    /**
     * Create Hosted Cashfree Payment Link
     */
    static async createPaymentLink(params) {
        const baseUrl = this.getBaseUrl();
        const headers = this.getHeaders();
        const linkId = `FS_LINK_${params.loanId || '0'}_${Date.now()}`.slice(0, 48);
        const cleanPhone = String(params.customerMobile || '').replace(/\D/g, '').slice(-10) || '9999999999';
        const defaultBackend = (process.env.BACKEND_URL || 'https://instant-mudra-1.onrender.com').replace(/\/+$/, '');
        const payload = {
            link_id: linkId,
            link_amount: Number(Number(params.amount).toFixed(2)),
            link_currency: 'INR',
            link_purpose: `Loan Repayment #${params.loanNumber || params.loanId}`,
            customer_details: {
                customer_phone: cleanPhone,
                customer_name: String(params.customerName || 'Borrower').slice(0, 100),
                customer_email: String(params.customerEmail || '').trim() || 'customer@friendlysalary.com'
            },
            link_notify: {
                send_sms: Boolean(cleanPhone),
                send_email: Boolean(params.customerEmail)
            },
            link_meta: {
                notify_url: `${defaultBackend}/api/payments/cashfree-webhook`
            },
            link_notes: {
                loanId: String(params.loanId || ''),
                loanNumber: String(params.loanNumber || '')
            }
        };
        try {
            const response = await axios_1.default.post(`${baseUrl}/links`, payload, { headers, timeout: 15000 });
            return {
                success: true,
                paymentLinkId: response.data.link_id,
                shortUrl: response.data.link_url,
                data: response.data
            };
        }
        catch (error) {
            console.error('[CashfreeService] Payment link error:', error?.response?.data || error.message);
            return {
                success: false,
                error: error?.response?.data?.message || error.message
            };
        }
    }
    /**
     * Verify Cashfree Webhook HMAC-SHA256 signature (x-webhook-timestamp + rawBody)
     */
    static verifyWebhookSignature(rawBody, timestamp, signature) {
        if (!rawBody || !timestamp || !signature)
            return false;
        try {
            const signedPayload = `${timestamp}${rawBody}`;
            const expected = crypto_1.default
                .createHmac('sha256', this.getSecretKey())
                .update(signedPayload)
                .digest('base64');
            return expected === String(signature).trim();
        }
        catch (_) {
            return false;
        }
    }
    /**
     * Fetch Order Details from Cashfree
     */
    static async getOrderDetails(orderId) {
        const baseUrl = this.getBaseUrl();
        const headers = this.getHeaders();
        try {
            const response = await axios_1.default.get(`${baseUrl}/orders/${orderId}`, { headers, timeout: 10000 });
            return {
                success: true,
                data: response.data,
                orderStatus: response.data.order_status,
                orderAmount: response.data.order_amount
            };
        }
        catch (error) {
            console.error('[CashfreeService] Get order error:', error?.response?.data || error.message);
            return {
                success: false,
                error: error?.response?.data?.message || error.message
            };
        }
    }
    /**
     * Fetch Payment Details for an Order
     */
    static async getOrderPayments(orderId) {
        const baseUrl = this.getBaseUrl();
        const headers = this.getHeaders();
        try {
            const response = await axios_1.default.get(`${baseUrl}/orders/${orderId}/payments`, { headers, timeout: 10000 });
            return {
                success: true,
                data: response.data
            };
        }
        catch (error) {
            console.error('[CashfreeService] Get order payments error:', error?.response?.data || error.message);
            return {
                success: false,
                error: error?.response?.data?.message || error.message
            };
        }
    }
}
exports.CashfreeService = CashfreeService;
