const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const ENDPOINTS = [
  'https://console.authkey.io/restapi/requestjson.php',
  'https://authkey.io/restapi/requestjson.php',
  'https://api.authkey.io/restapi/requestjson.php'
];

/**
 * Clean phone number to 10 digit Indian standard
 */
function sanitizeMobile(mobile) {
  if (!mobile) return null;
  const digits = String(mobile).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits.length === 10 ? digits : null;
}

/**
 * Format currency number in Indian numbering system
 */
function formatAmount(amount) {
  const num = Number(amount) || 0;
  return num.toLocaleString('en-IN');
}

/**
 * Send Loan Disbursement Confirmation WhatsApp Message
 * Template:
 * **Loan Disbursement Confirmation**
 * Dear {{1}},
 * Your loan has been successfully disbursed. 🎉
 * Loan Amount: ₹{{2}}
 * Loan Account No.: {{3}}
 * Bank Name: {{4}}
 * Bank Account No.: {{5}}
 */
async function sendDisbursalWhatsAppNotification({
  mobileNumber,
  borrowerName,
  sanctionedAmount,
  loanId,
  bankName,
  bankAccountNo
}) {
  const authkey = process.env.WA_AUTHKEY;
  const templateId = String(process.env.WA_TEMPLATE_ID || '');
  const countryCode = String(process.env.WA_COUNTRY_CODE || '91');

  if (!authkey || !templateId) {
    console.warn('[WhatsApp] WA_AUTHKEY or WA_TEMPLATE_ID not configured in environment. Skipping notification.');
    return {
      success: false,
      skipped: true,
      message: 'WhatsApp credentials not configured'
    };
  }

  const cleanMobile = sanitizeMobile(mobileNumber);
  if (!cleanMobile) {
    console.warn(`[WhatsApp] Invalid or missing mobile number for borrower "${borrowerName}": "${mobileNumber}". Skipping notification.`);
    return {
      success: false,
      skipped: true,
      message: `Invalid mobile number: "${mobileNumber || ''}"`
    };
  }

  const cleanName = (borrowerName && borrowerName.trim()) || 'Customer';
  const cleanAmount = formatAmount(sanctionedAmount);
  const cleanLoanId = (loanId && loanId.trim()) || 'LN-PROCESSED';
  const cleanBank = (bankName && bankName.trim()) || 'Registered Bank';
  const cleanAccountNo = (bankAccountNo && String(bankAccountNo).trim()) || '—';

  const payload = {
    country_code: countryCode,
    mobile: cleanMobile,
    wid: templateId,
    type: 'text',
    bodyValues: {
      '1': cleanName,
      '2': cleanAmount,
      '3': cleanLoanId,
      '4': cleanBank,
      '5': cleanAccountNo,
      'var1': cleanName,
      'var2': cleanAmount,
      'var3': cleanLoanId,
      'var4': cleanBank,
      'var5': cleanAccountNo
    }
  };

  let lastError = null;
  let responseData = null;

  for (const endpoint of ENDPOINTS) {
    try {
      console.log(`[WhatsApp] Sending disbursement template to +${countryCode}${cleanMobile} (Loan: ${cleanLoanId}) via ${endpoint}...`);
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Basic ${authkey}`,
          'authkey': authkey
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      const rawText = await response.text();
      try {
        responseData = JSON.parse(rawText);
      } catch {
        responseData = { status: response.ok ? 'Success' : 'Fail', raw: rawText };
      }

      if (response.ok && (responseData.status === 'Success' || responseData.LogID)) {
        console.log(`[WhatsApp] Notification sent successfully to +${countryCode}${cleanMobile}. LogID: ${responseData.LogID || 'N/A'}`);
        return {
          success: true,
          logId: responseData.LogID || null,
          mobile: cleanMobile,
          message: responseData.Message || 'Disbursement WhatsApp notification sent successfully'
        };
      } else {
        lastError = new Error(responseData.Message || `WhatsApp API error (status ${response.status}): ${rawText}`);
        console.warn(`[WhatsApp] Endpoint ${endpoint} returned non-success response:`, responseData);
      }
    } catch (err) {
      lastError = err;
      console.error(`[WhatsApp] Error calling endpoint ${endpoint}:`, err.message);
    }
  }

  return {
    success: false,
    error: lastError ? lastError.message : 'Failed to send WhatsApp message through all endpoints',
    mobile: cleanMobile
  };
}

module.exports = {
  sendDisbursalWhatsAppNotification,
  sanitizeMobile,
  formatAmount
};
