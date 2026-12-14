const { config, isLiveConfigured } = require('../config/juspay');

/**
 * Validates IFSC format: 4 uppercase letters, '0', 6 alphanumeric characters
 */
function isValidIFSC(ifsc) {
  if (!ifsc) return false;
  const clean = String(ifsc).trim().toUpperCase();
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(clean);
}

/**
 * Validates Indian bank account number: 9 to 18 numeric digits
 */
function isValidAccountNumber(accountNo) {
  if (!accountNo) return false;
  const clean = String(accountNo).replace(/\s|-/g, '').trim();
  return /^\d{9,18}$/.test(clean);
}

/**
 * Clean phone number to 10 digits
 */
function cleanPhone(phone) {
  if (!phone) return '';
  const d = String(phone).replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : d;
}

/**
 * Generate a standard Basic Auth header for Juspay
 */
function getAuthHeader() {
  const token = Buffer.from(`${config.apiKey}:`).toString('base64');
  return `Basic ${token}`;
}

/**
 * Create a Payout Order via Juspay Payout API
 * 
 * @param {Object} params
 * @param {string} params.orderId - Unique merchant order reference
 * @param {number} params.amount - Approved net loan disbursal amount
 * @param {string|number} params.customerId - Borrower User/Lead ID
 * @param {string} params.customerPhone - Borrower mobile
 * @param {string} params.customerEmail - Borrower email
 * @param {string} params.accountNumber - Bank account number
 * @param {string} params.ifsc - Bank IFSC code
 * @param {string} params.beneficiaryName - Account holder name
 * @param {string} [params.transferMode='IMPS'] - 'IMPS', 'NEFT', 'RTGS'
 * @param {string} [params.remarks=''] - Transaction remarks
 * @param {string} [params.purpose='LOAN_DISBURSAL'] - Purpose code
 * @param {boolean} [params.forceSimulation=false] - Force simulated response for testing
 */
async function createPayoutOrder(params) {
  const {
    orderId,
    amount,
    customerId,
    customerPhone,
    customerEmail,
    accountNumber,
    ifsc,
    beneficiaryName,
    transferMode = 'IMPS',
    remarks = '',
    purpose = 'LOAN_DISBURSAL',
  } = params;

  // 1. Parameter Validations
  const numAmount = Number(amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    throw new Error(`Invalid disbursal amount: ₹${amount}. Amount must be greater than zero.`);
  }

  const cleanAcc = String(accountNumber || '').replace(/\s|-/g, '').trim();
  if (!isValidAccountNumber(cleanAcc)) {
    throw new Error(`Invalid bank account number: "${accountNumber}". Must be 9 to 18 numeric digits.`);
  }

  const cleanIfscCode = String(ifsc || '').trim().toUpperCase();
  if (!isValidIFSC(cleanIfscCode)) {
    throw new Error(`Invalid IFSC code: "${ifsc}". Must follow standard Indian IFSC format (e.g., SBIN0031841).`);
  }

  const cleanName = String(beneficiaryName || '').trim();
  if (!cleanName || cleanName.length < 2) {
    throw new Error('Valid beneficiary account holder name is required.');
  }

  const mode = ['IMPS', 'NEFT', 'RTGS'].includes(String(transferMode).toUpperCase())
    ? String(transferMode).toUpperCase()
    : 'IMPS';

  const cleanMobile = cleanPhone(customerPhone);
  if (!cleanMobile || cleanMobile.length < 10) {
    throw new Error('Valid 10-digit customer mobile number is required for Juspay payout order.');
  }

  const cleanEmail = customerEmail && customerEmail.includes('@') ? customerEmail.trim() : null;
  if (!cleanEmail) {
    throw new Error('Valid customer email address is required for Juspay payout order.');
  }

  const finalOrderId = orderId || `FL_DISB_${customerId}_${Date.now()}`;

  if (!isLiveConfigured()) {
    throw new Error('Juspay credentials (JUSPAY_API_KEY, JUSPAY_MERCHANT_ID) are not configured in server/.env.');
  }

  const url = `${config.baseUrl}/payout/merchant/v1/orders`;
  const payload = {
    orderId: finalOrderId,
    amount: Number(numAmount.toFixed(2)),
    customerId: String(customerId || 'CUST_001'),
    customerPhone: cleanMobile,
    customerEmail: cleanEmail,
    type: 'FULFILL_ONLY',
    fulfillments: {
      amount: Number(numAmount.toFixed(2)),
      preferredMethodList: [mode],
      beneficiaryDetails: {
        type: 'ACCOUNT_IFSC',
        accountNumber: cleanAcc,
        ifsc: cleanIfscCode,
        name: cleanName,
      },
    },
    metadata: {
      purpose,
      remarks: remarks || `Loan disbursal for order ${finalOrderId}`,
      platform: 'Friendly_Salary_Account_Panel',
      disbursedAt: new Date().toISOString(),
    },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': getAuthHeader(),
      'x-merchantid': config.merchantId,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(config.timeoutMs),
  });

  const responseData = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = responseData.errorMessage || responseData.message || responseData.error || `HTTP ${response.status} from Juspay API`;
    console.error('[Juspay API Error]:', response.status, responseData);
    throw new Error(`Juspay Payout API Error: ${errorMsg}`);
  }

  // Extract fulfillment details
  let fulfillment = null;
  if (Array.isArray(responseData.fulfillments) && responseData.fulfillments.length > 0) {
    fulfillment = responseData.fulfillments[0];
  } else if (responseData.fulfillments && typeof responseData.fulfillments === 'object') {
    fulfillment = responseData.fulfillments;
  }

  const utr = (fulfillment && (fulfillment.utr || fulfillment.txnId || fulfillment.bankReferenceNumber)) ||
              responseData.utr ||
              responseData.bankReferenceNumber ||
              null;

  const fulfillmentStatus = (fulfillment && fulfillment.status) || responseData.status || 'PENDING';
  const fulfillmentId = (fulfillment && fulfillment.fulfillmentId) || null;

  return {
    success: true,
    orderId: responseData.orderId || finalOrderId,
    status: responseData.status || 'READY_FOR_FULFILLMENT',
    fulfillmentStatus,
    fulfillmentId,
    utr: utr ? String(utr).toUpperCase() : null,
    amount: numAmount,
    transferMode: mode,
    beneficiary: {
      name: cleanName,
      accountNumber: cleanAcc,
      ifsc: cleanIfscCode,
    },
    isSimulated: false,
    rawResponse: responseData,
    message: `Payout successfully initiated via Juspay (${mode}).${utr ? ` UTR: ${utr}` : ''}`,
  };
}

/**
 * Check Order Status directly from Juspay
 * 
 * @param {string} orderId 
 */
async function getPayoutOrderStatus(orderId) {
  if (!orderId) throw new Error('orderId is required');

  if (!isLiveConfigured()) {
    throw new Error('Juspay credentials (JUSPAY_API_KEY, JUSPAY_MERCHANT_ID) are not configured in server/.env.');
  }

  const url = `${config.baseUrl}/payout/merchant/v1/orders/${encodeURIComponent(orderId)}?expand=fulfillment,payment,refund`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Authorization': getAuthHeader(),
      'x-merchantid': config.merchantId,
      'Accept': 'application/json',
    },
    signal: AbortSignal.timeout(config.timeoutMs),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.errorMessage || data.message || `Failed to fetch order status from Juspay (${response.status})`);
  }

  return {
    success: true,
    orderId: data.orderId,
    status: data.status,
    fulfillments: data.fulfillments,
    rawResponse: data,
    isSimulated: false,
  };
}

/**
 * Validate beneficiary bank account (Penny Drop / Account Verification)
 */
async function validateBeneficiary({ accountNumber, ifsc, name, phone }) {
  const cleanAcc = String(accountNumber || '').replace(/\s|-/g, '').trim();
  const cleanIfscCode = String(ifsc || '').trim().toUpperCase();

  if (!isValidAccountNumber(cleanAcc)) {
    return { success: false, isValid: false, message: 'Invalid bank account number format' };
  }
  if (!isValidIFSC(cleanIfscCode)) {
    return { success: false, isValid: false, message: 'Invalid IFSC code format' };
  }

  if (!isLiveConfigured()) {
    throw new Error('Juspay credentials (JUSPAY_API_KEY, JUSPAY_MERCHANT_ID) are not configured in server/.env.');
  }

  try {
    const url = `${config.baseUrl}/payout/merchant/v1/benedetails`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': getAuthHeader(),
        'x-merchantid': config.merchantId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'ACCOUNT_IFSC',
        details: {
          account: cleanAcc,
          ifsc: cleanIfscCode,
          name: name || undefined,
          phone: cleanPhone(phone) || undefined,
        },
      }),
      signal: AbortSignal.timeout(config.timeoutMs),
    });

    const data = await response.json().catch(() => ({}));
    return {
      success: response.ok,
      isValid: response.ok && data.status === 'SUCCESS',
      registeredName: data.registeredName || name,
      utr: data.utr || null,
      rawResponse: data,
      isSimulated: false,
    };
  } catch (err) {
    return {
      success: false,
      isValid: false,
      message: `Beneficiary validation failed: ${err.message}`,
    };
  }
}

module.exports = {
  createPayoutOrder,
  getPayoutOrderStatus,
  validateBeneficiary,
  isValidIFSC,
  isValidAccountNumber,
};
