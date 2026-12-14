"use strict";

/**
 * Cashfree Subscriptions / eNACH Service (API v2)
 * Flow:
 *   1. Create Plan (POST /pg/plans) with 2x sanctioned max amount
 *   2. Create Subscription (POST /pg/subscriptions) referencing plan_id & bank account
 *   3. Resolve direct auth_link / Hosted Checkout URL via subscription_session_id
 *   4. Sync / Manage Subscription (GET /pg/subscriptions/:id & POST /pg/subscriptions/:id/manage)
 */

const NACH_MODE_MAP = {
    ENACH_NETBANKING: {
        key: 'ENACH_NETBANKING',
        label: 'eNACH (NetBanking)',
        paymentMethods: ['enach'],
        payAuthMode: 'net_banking'
    },
    NETBANKING: {
        key: 'ENACH_NETBANKING',
        label: 'eNACH (NetBanking)',
        paymentMethods: ['enach'],
        payAuthMode: 'net_banking'
    },
    ENACH_DEBIT_CARD: {
        key: 'ENACH_DEBIT_CARD',
        label: 'eNACH (Debit Card)',
        paymentMethods: ['enach'],
        payAuthMode: 'debit_card'
    },
    DEBIT_CARD: {
        key: 'ENACH_DEBIT_CARD',
        label: 'eNACH (Debit Card)',
        paymentMethods: ['enach'],
        payAuthMode: 'debit_card'
    },
    ENACH_AADHAAR: {
        key: 'ENACH_AADHAAR',
        label: 'Aadhaar eNACH (NPCI)',
        paymentMethods: ['enach'],
        payAuthMode: 'aadhaar'
    },
    AADHAAR: {
        key: 'ENACH_AADHAAR',
        label: 'Aadhaar eNACH (NPCI)',
        paymentMethods: ['enach'],
        payAuthMode: 'aadhaar'
    },
    UPI_AUTOPAY: {
        key: 'UPI_AUTOPAY',
        label: 'UPI AutoPay',
        paymentMethods: ['upi'],
        payAuthMode: null
    },
    UPI: {
        key: 'UPI_AUTOPAY',
        label: 'UPI AutoPay',
        paymentMethods: ['upi'],
        payAuthMode: null
    },
    ALL_MODES: {
        key: 'ALL_MODES',
        label: 'Customer Choice (All Enabled Cashfree Modes)',
        paymentMethods: null, // Omit filter so Cashfree displays all enabled merchant modes
        payAuthMode: 'net_banking'
    }
};

function getCashfreeConfig() {
    const clientId = String(
        process.env.CASHFREE_CLIENT_ID ||
        process.env.CASHFREE_APP_ID ||
        ''
    ).trim();
    const clientSecret = String(
        process.env.CASHFREE_CLIENT_SECRET ||
        process.env.CASHFREE_SECRET_KEY ||
        ''
    ).trim();

    if (!clientId || !clientSecret) {
        throw new Error('Cashfree credentials (CASHFREE_CLIENT_ID, CASHFREE_CLIENT_SECRET) are not configured in .env');
    }

    const explicitBase = String(process.env.CASHFREE_API_BASE_URL || '').trim().replace(/\/+$/, '');
    const isProd = explicitBase
        ? !explicitBase.includes('sandbox')
        : (clientSecret.includes('_prod_') || String(process.env.CASHFREE_ENV || '').toLowerCase() === 'production');

    const baseUrl = explicitBase || (isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg');
    const apiVersion = String(process.env.CASHFREE_API_VERSION || '2025-01-01').trim();

    return {
        clientId,
        clientSecret,
        baseUrl,
        apiVersion,
        sdkMode: isProd ? 'production' : 'sandbox',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'x-api-version': apiVersion,
            'x-client-id': clientId,
            'x-client-secret': clientSecret
        }
    };
}

function resolveNachModeConfig(rawMode) {
    const normalized = String(rawMode || 'ENACH_NETBANKING')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');

    if (NACH_MODE_MAP[normalized]) return NACH_MODE_MAP[normalized];
    if (normalized.includes('DEBIT')) return NACH_MODE_MAP.ENACH_DEBIT_CARD;
    if (normalized.includes('AADHAAR') || normalized.includes('ESIGN')) return NACH_MODE_MAP.ENACH_AADHAAR;
    if (normalized.includes('UPI')) return NACH_MODE_MAP.UPI_AUTOPAY;
    if (normalized.includes('ALL') || normalized.includes('ANY') || normalized.includes('CHOICE')) return NACH_MODE_MAP.ALL_MODES;
    return NACH_MODE_MAP.ENACH_NETBANKING;
}

function sanitizeIdPart(val, maxLen = 14) {
    return String(val || 'FS').replace(/[^A-Za-z0-9]/g, '').slice(0, maxLen) || 'FS';
}

function getTenYearExpiryIso() {
    const dt = new Date();
    dt.setFullYear(dt.getFullYear() + 10);
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T23:59:59+05:30`;
}

/**
 * Step 1: Always create Cashfree Subscription Plan ID first with 2x sanction amount limit.
 */
async function createCashfreePlan({ leadRef, sanctionAmount, maxAmount, planType = 'ON_DEMAND', customPlanId = null }) {
    const cfg = getCashfreeConfig();
    const numericSanction = Number(sanctionAmount) || 0;
    const effectiveMaxAmount = Math.round(Number(maxAmount) > 0 ? Number(maxAmount) : (numericSanction * 2));
    if (effectiveMaxAmount <= 0) {
        throw new Error('Cannot create Cashfree NACH Plan with 0 amount. Check sanctioned loan amount.');
    }

    const safeLead = sanitizeIdPart(leadRef, 12);
    const shortTs = Date.now().toString(36).toUpperCase();
    const planId = customPlanId
        ? String(customPlanId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)
        : `FS_NACH_${safeLead}_${effectiveMaxAmount}_${shortTs}`.slice(0, 40);

    const cleanText = (val, maxLen = 80) => String(val || '').replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);

    const basePayload = {
        plan_id: planId,
        plan_name: cleanText(`Friendly Salary NACH ${safeLead}`, 50),
        plan_type: String(planType || 'ON_DEMAND').toUpperCase() === 'PERIODIC' ? 'PERIODIC' : 'ON_DEMAND',
        plan_currency: 'INR',
        plan_max_amount: effectiveMaxAmount,
        plan_max_cycles: 0,
        plan_note: cleanText(`2x Sanction Limit eNACH Plan ${safeLead} Max INR ${effectiveMaxAmount}`, 120)
    };

    const callCreatePlan = async (payload) => {
        const res = await fetch(`${cfg.baseUrl}/plans`, {
            method: 'POST',
            headers: cfg.headers,
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(12000)
        });
        const data = await res.json().catch(() => ({}));
        return { res, data };
    };

    let { res, data } = await callCreatePlan(basePayload);

    // Retry cleanly if Cashfree rejects plan_max_cycles=0 for ON_DEMAND in a specific API version
    if (!res.ok && String(data?.message || '').toLowerCase().includes('cycle')) {
        const fallbackPayload = { ...basePayload };
        delete fallbackPayload.plan_max_cycles;
        ({ res, data } = await callCreatePlan(fallbackPayload));
    }

    if (res.status === 409 || String(data?.message || '').toLowerCase().includes('already exists')) {
        return {
            success: true,
            planId,
            reused: true,
            maxAmount: effectiveMaxAmount,
            raw: data
        };
    }

    if (!res.ok) {
        const errMsg = data?.message || data?.error || `Cashfree Plan creation failed (HTTP ${res.status})`;
        throw new Error(errMsg);
    }

    return {
        success: true,
        planId: data.plan_id || planId,
        reused: false,
        maxAmount: Number(data.plan_max_amount || effectiveMaxAmount),
        raw: data
    };
}

/**
 * Step 2: Initiate Cashfree Subscription referencing created plan_id and customer bank account.
 */
async function createCashfreeSubscription({
    planId,
    leadRef,
    bankAccount,
    customer,
    nachType = 'ENACH_NETBANKING',
    returnUrl,
    backendBaseUrl,
    authAmount = 1,
    planMaxAmount = 0
}) {
    if (!planId) {
        throw new Error('planId is required before creating a Cashfree NACH subscription.');
    }

    const cfg = getCashfreeConfig();
    const modeCfg = resolveNachModeConfig(nachType);
    const accNo = String(bankAccount?.accountNumber || '').trim();
    const ifsc = String(bankAccount?.ifscCode || '').trim().toUpperCase();
    const accType = String(bankAccount?.accountType || 'SAVINGS').toUpperCase().includes('CURR') ? 'CURRENT' : 'SAVINGS';
    const accHolder = String(bankAccount?.accountHolderName || customer?.name || 'Borrower')
        .replace(/[^A-Za-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || 'Borrower';
    const safeEmail = customer?.email && String(customer.email).includes('@')
        ? String(customer.email).trim()
        : `customer_${sanitizeIdPart(leadRef, 10).toLowerCase()}@friendlysalary.com`;
    const safePhone = String(customer?.phone || '').replace(/\D/g, '').slice(-10) || '9999999999';

    const accSuffix = accNo ? accNo.slice(-4) : 'ACC';
    const shortTs = Date.now().toString(36).toUpperCase();
    const subscriptionId = `SUB_${sanitizeIdPart(leadRef, 10)}_${sanitizeIdPart(accSuffix, 4)}_${shortTs}`.slice(0, 45);

    const buildPayload = (includeBankDetails = true) => {
        const customerDetails = {
            customer_name: accHolder.slice(0, 100),
            customer_email: safeEmail,
            customer_phone: safePhone
        };
        if (includeBankDetails && accNo && ifsc) {
            customerDetails.customer_bank_account_number = accNo;
            customerDetails.customer_bank_ifsc = ifsc;
            customerDetails.customer_bank_code = ifsc.slice(0, 4);
            customerDetails.customer_bank_account_type = accType;
        }

        const authorizationDetails = {
            authorization_amount: Number(authAmount) > 0 ? Number(authAmount) : 1,
            authorization_amount_refund: true
        };
        if (Array.isArray(modeCfg.paymentMethods) && modeCfg.paymentMethods.length > 0) {
            authorizationDetails.payment_methods = modeCfg.paymentMethods;
        }

        return {
            subscription_id: subscriptionId,
            customer_details: customerDetails,
            plan_details: {
                plan_id: planId
            },
            authorization_details: authorizationDetails,
            subscription_meta: {
                return_url: returnUrl || `${backendBaseUrl}/api/credit-management/public/enach/cashfree-return?subscription_id=${encodeURIComponent(subscriptionId)}`,
                notification_channel: ['EMAIL', 'SMS']
            },
            subscription_expiry_time: getTenYearExpiryIso(),
            subscription_tags: {
                lead_id: String(leadRef || ''),
                bank_account_id: String(bankAccount?.id || ''),
                account_last4: String(accSuffix),
                nach_mode: modeCfg.key
            }
        };
    };

    const callCreateSub = async (payload) => {
        const res = await fetch(`${cfg.baseUrl}/subscriptions`, {
            method: 'POST',
            headers: cfg.headers,
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(15000)
        });
        const data = await res.json().catch(() => ({}));
        return { res, data };
    };

    let { res, data } = await callCreateSub(buildPayload(true));

    // If merchant account does not have TPV enabled for passing customer_bank_* inside customer_details, retry without bank binding fields
    if (!res.ok) {
        const errText = String(data?.message || data?.error || '').toLowerCase();
        if (errText.includes('bank') || errText.includes('tpv')) {
            ({ res, data } = await callCreateSub(buildPayload(false)));
        }
    }

    if (!res.ok) {
        const errMsg = data?.message || data?.error || `Cashfree Subscription creation failed (HTTP ${res.status})`;
        throw new Error(errMsg);
    }

    const sessionId = data.subscription_session_id || data?.authorization_details?.session_id || '';
    const cleanSubId = data.subscription_id || subscriptionId;
    let directAuthLink =
        data?.authorization_details?.auth_link ||
        data?.authorization_details?.authorization_url ||
        data?.auth_link ||
        '';
    let payAuthError = null;
    let eligiblePaymentMethods = null;
    let upiIntentLinks = null;

    // Query Cashfree eligibility for this subscription (omit filters on ALL_MODES so Cashfree returns all available recurring modes)
    try {
        const eligBody = { queries: { subscription_id: cleanSubId } };
        if (Array.isArray(modeCfg.paymentMethods) && modeCfg.paymentMethods.length > 0) {
            eligBody.filters = { payment_methods: modeCfg.paymentMethods };
        }
        const eligRes = await fetch(`${cfg.baseUrl}/subscriptions/eligibility/payment_methods`, {
            method: 'POST',
            headers: cfg.headers,
            body: JSON.stringify(eligBody),
            signal: AbortSignal.timeout(8000)
        });
        const eligData = await eligRes.json().catch(() => null);
        if (eligRes.ok && Array.isArray(eligData)) {
            eligiblePaymentMethods = eligData.map(item => ({
                entity_type: item?.entity_type || 'payment_methods',
                entity_value: item?.entity_value || '',
                eligibility: Boolean(item?.eligibility)
            }));
        }
    } catch {}

    // Direct eNACH link generation via /subscriptions/pay (returns direct gateway/bank URL when eNACH is enabled)
    if (!directAuthLink && accNo && ifsc && modeCfg.payAuthMode && (!Array.isArray(modeCfg.paymentMethods) || modeCfg.paymentMethods.includes('enach'))) {
        try {
            const payPayload = {
                subscription_id: cleanSubId,
                payment_id: `AUTH_${shortTs}_${sanitizeIdPart(accSuffix, 4)}`.slice(0, 45),
                payment_amount: Number(authAmount) > 0 ? Number(authAmount) : 1,
                payment_type: 'AUTH',
                payment_method: {
                    enach: {
                        channel: 'link',
                        auth_mode: modeCfg.payAuthMode,
                        account_number: accNo,
                        account_ifsc: ifsc,
                        account_bank_code: ifsc.slice(0, 4),
                        account_holder_name: accHolder,
                        account_type: accType
                    }
                }
            };
            const payRes = await fetch(`${cfg.baseUrl}/subscriptions/pay`, {
                method: 'POST',
                headers: cfg.headers,
                body: JSON.stringify(payPayload),
                signal: AbortSignal.timeout(10000)
            });
            const payData = await payRes.json().catch(() => ({}));
            if (payRes.ok) {
                const actionType = String(payData?.action || '').toLowerCase();
                const hasPostFormPayload = Boolean(payData?.data?.payload && typeof payData.data.payload === 'object' && Object.keys(payData.data.payload).length > 0);
                const candUrl =
                    payData?.authorization_details?.auth_link ||
                    payData?.authorization_details?.authorization_url ||
                    payData?.auth_link ||
                    (!['custom', 'form', 'post'].includes(actionType) && !hasPostFormPayload
                        ? (payData?.data?.url || '')
                        : '') ||
                    '';
                const lowerUrl = String(candUrl || '').toLowerCase();
                const isNonShareableGatewayUrl =
                    !candUrl ||
                    lowerUrl.endsWith('/subscriptions/checkout/timer') ||
                    lowerUrl.includes('enach.npci.org.in') ||
                    lowerUrl.includes('/onmags/');
                if (!isNonShareableGatewayUrl) {
                    directAuthLink = candUrl;
                }
            } else if (payData?.message) {
                payAuthError = payData.message;
            }
        } catch (payErr) {
            payAuthError = payErr.message;
        }
    }

    // For UPI AutoPay when eligible, also fetch UPI Intent app links (GPay/PhonePe/Paytm) while keeping hostedCheckoutUrl for browser checkout
    if (!directAuthLink && (!Array.isArray(modeCfg.paymentMethods) || modeCfg.paymentMethods.includes('upi')) && Array.isArray(eligiblePaymentMethods) && eligiblePaymentMethods.some(e => e.entity_value === 'upi' && e.eligibility === true)) {
        try {
            const upiPayRes = await fetch(`${cfg.baseUrl}/subscriptions/pay`, {
                method: 'POST',
                headers: cfg.headers,
                body: JSON.stringify({
                    subscription_id: cleanSubId,
                    payment_id: `UPI_${shortTs}_${sanitizeIdPart(accSuffix, 4)}`.slice(0, 45),
                    payment_amount: Number(authAmount) > 0 ? Number(authAmount) : 1,
                    payment_type: 'AUTH',
                    payment_method: { upi: { channel: 'link' } }
                }),
                signal: AbortSignal.timeout(10000)
            });
            const upiPayData = await upiPayRes.json().catch(() => ({}));
            if (upiPayRes.ok && upiPayData?.data?.payload?.upiIntentData) {
                upiIntentLinks = upiPayData.data.payload.upiIntentData;
            }
        } catch {}
    }

    const hostedCheckoutUrl = `${backendBaseUrl.replace(/\/+$/, '')}/api/credit-management/public/enach/cashfree-checkout/${encodeURIComponent(cleanSubId)}`;
    const effectiveAuthLink = directAuthLink || hostedCheckoutUrl;

    let cashfreeWarning = null;
    const numericMaxAmt = Number(planMaxAmount) || Number(data?.plan_details?.plan_max_amount) || 0;
    if (Array.isArray(eligiblePaymentMethods) && eligiblePaymentMethods.length === 0) {
        if (numericMaxAmt > 15000) {
            cashfreeWarning = `Cashfree returned 0 eligible recurring payment modes for ₹${numericMaxAmt.toLocaleString('en-IN')}. On your Cashfree MID, UPI AutoPay is capped at ₹15,000 and eNACH (>₹15,000) returned "${payAuthError || 'Payment mode not enabled for merchant'}". Select the ₹15,000 UPI AutoPay Cap or request Cashfree to activate eNACH on this MID.`;
        } else {
            cashfreeWarning = `Cashfree returned 0 active recurring payment modes for this subscription${payAuthError ? ` (${payAuthError})` : ''}. Enable eNACH / UPI AutoPay under Subscriptions in your Cashfree Merchant Dashboard.`;
        }
    } else if (!directAuthLink && payAuthError && modeCfg.key !== 'ALL_MODES' && modeCfg.key !== 'UPI_AUTOPAY') {
        cashfreeWarning = payAuthError;
    }

    return {
        success: true,
        provider: 'CASHFREE',
        planId,
        subscriptionId: cleanSubId,
        cfSubscriptionId: data.cf_subscription_id || '',
        subscriptionSessionId: sessionId,
        authLink: effectiveAuthLink,
        directAuthLink: directAuthLink || null,
        upiIntentLinks,
        eligiblePaymentMethods,
        cashfreeWarning,
        status: mapCashfreeSubscriptionStatus(data.subscription_status || 'INITIALIZED'),
        rawStatus: data.subscription_status || 'INITIALIZED',
        authMode: modeCfg.key,
        authModeLabel: modeCfg.label,
        sdkMode: cfg.sdkMode,
        raw: data
    };
}

function mapCashfreeSubscriptionStatus(rawStatus, authStatus = '') {
    const st = String(rawStatus || '').toUpperCase();
    const ast = String(authStatus || '').toUpperCase();
    if (st === 'ACTIVE' || st === 'AUTHENTICATED') return 'ACTIVE';
    if (st === 'BANK_APPROVAL_PENDING' || (ast === 'ACTIVE' && !['CANCELLED', 'CANCELED', 'EXPIRED', 'FAILED', 'REJECTED'].includes(st))) {
        return 'BANK_APPROVAL_PENDING';
    }
    if (['CANCELLED', 'CANCELED', 'EXPIRED', 'COMPLETED', 'TERMINATED', 'CUSTOMER_CANCELLED'].includes(st)) return 'CANCELLED';
    if (['FAILED', 'AUTHORIZATION_FAILED', 'REJECTED'].includes(st)) return 'FAILED';
    return 'PENDING_AUTH';
}

async function fetchCashfreeSubscriptionStatus(subscriptionId) {
    const cfg = getCashfreeConfig();
    const res = await fetch(`${cfg.baseUrl}/subscriptions/${encodeURIComponent(subscriptionId)}`, {
        method: 'GET',
        headers: cfg.headers,
        signal: AbortSignal.timeout(10000)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const errMsg = data?.message || data?.error || `HTTP ${res.status}`;
        throw new Error(errMsg);
    }

    const authDetails = data?.authorization_details || {};
    const rawStatus = data.subscription_status || data.status || 'INITIALIZED';
    const authStatus = String(authDetails.authorization_status || '').toUpperCase();
    const mappedStatus = mapCashfreeSubscriptionStatus(rawStatus, authStatus);
    const umrn = String(authDetails.umrn || authDetails.mandate_id || '').trim();
    const authorizationReference = String(authDetails.authorization_reference || '').trim();
    const cfSubscriptionId = data.cf_subscription_id ? String(data.cf_subscription_id).trim() : '';
    const effectiveUrn = umrn || authorizationReference || cfSubscriptionId || '';
    const authorizedAuthMode =
        authDetails?.payment_method?.enach?.auth_mode ||
        authDetails?.payment_group ||
        '';
    const acceptedByCustomer = Boolean(
        mappedStatus === 'ACTIVE' ||
        mappedStatus === 'BANK_APPROVAL_PENDING' ||
        authStatus === 'ACTIVE'
    );

    return {
        success: true,
        subscriptionId: data.subscription_id || subscriptionId,
        cfSubscriptionId,
        subscriptionSessionId: data.subscription_session_id || '',
        rawStatus,
        authStatus,
        status: mappedStatus,
        acceptedByCustomer,
        umrn,
        authorizationReference,
        paymentId: authDetails.payment_id ? String(authDetails.payment_id) : '',
        authorizedAuthMode,
        authorizedTime: authDetails.authorization_time || '',
        urn: effectiveUrn,
        raw: data
    };
}

async function cancelCashfreeSubscription(subscriptionId) {
    const cfg = getCashfreeConfig();
    try {
        const res = await fetch(`${cfg.baseUrl}/subscriptions/${encodeURIComponent(subscriptionId)}/manage`, {
            method: 'POST',
            headers: cfg.headers,
            body: JSON.stringify({
                subscription_id: subscriptionId,
                action: 'CANCEL'
            }),
            signal: AbortSignal.timeout(10000)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok || String(data?.subscription_status || '').toUpperCase() === 'CANCELLED') {
            return { success: true, status: 'CANCELLED', message: 'Cashfree NACH mandate cancelled.', data };
        }
        return {
            success: true,
            status: 'CANCELLED',
            message: data?.message || 'Cashfree NACH mandate marked cancelled locally.',
            data
        };
    } catch (err) {
        return {
            success: true,
            status: 'CANCELLED',
            message: `Cashfree NACH mandate cancelled locally (${err.message}).`
        };
    }
}

module.exports = {
    NACH_MODE_MAP,
    getCashfreeConfig,
    resolveNachModeConfig,
    createCashfreePlan,
    createCashfreeSubscription,
    fetchCashfreeSubscriptionStatus,
    cancelCashfreeSubscription,
    mapCashfreeSubscriptionStatus
};
