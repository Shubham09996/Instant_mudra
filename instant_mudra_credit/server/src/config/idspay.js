import dotenv from "dotenv";

dotenv.config();

// Unified IDSPay & Bharat API Cloud Configuration
export const IDSPAY_CONFIG = {
  apiId:
    process.env.BHARAT_API_ID ||
    process.env.IDSPAY_API_ID ||
    process.env.AADHAAR_API_ID ||
    process.env.adhar_verification_api_id ||
    process.env.mobile_to_upi_api_id ||
    "",

  apiKey:
    process.env.BHARAT_API_KEY ||
    process.env.IDSPAY_API_KEY ||
    process.env.AADHAAR_API_KEY ||
    process.env.adhar_verification_api_key ||
    process.env.mobile_to_upi_api_key ||
    "",

  tokenId:
    process.env.BHARAT_TOKEN_ID ||
    process.env.IDSPAY_TOKEN_ID ||
    process.env.AADHAAR_TOKEN_ID ||
    process.env.adhar_verification_token_id ||
    process.env.mobile_to_upi_token_id ||
    "",

  endpoints: {
    aadhaar:
      process.env.IDSPAY_AADHAAR_URL ||
      process.env.BHARAT_AADHAAR_URL ||
      process.env.AADHAAR_API_URL ||
      "https://brown-goldfish-546701.hostingersite.com/srv3/verification/aadhar",

    bankPenny:
      process.env.IDSPAY_BANK_PENNY_URL ||
      process.env.BHARAT_BANK_PENNY_URL ||
      process.env.bank_verification_penny_api_url ||
      "https://brown-goldfish-546701.hostingersite.com/api/v1/bank/account-validation",

    mobileToBank:
      process.env.IDSPAY_MOBILE_TO_BANK_URL ||
      process.env.BHARAT_MOBILE_TO_BANK_URL ||
      process.env.mobile_to_bank_api_url ||
      "https://brown-goldfish-546701.hostingersite.com/srv3/mobile-to-bank/advance",

    mobileToUpi:
      process.env.IDSPAY_MOBILE_TO_UPI_URL ||
      process.env.BHARAT_MOBILE_TO_UPI_URL ||
      "https://brown-goldfish-546701.hostingersite.com/srv2/mobile-upi-lookup/enhanced",

    uanMobile:
      process.env.IDSPAY_UAN_MOBILE_URL ||
      process.env.BHARAT_UAN_MOBILE_URL ||
      "https://brown-goldfish-546701.hostingersite.com/srv3/uan-mobile",

    ckycSearch:
      process.env.IDSPAY_CKYC_SEARCH_URL ||
      "https://javabackend.idspay.in/api/v1/prod/srv3/ckyc/search",
  },
};

/**
 * Base helper to send requests to Bharat API / IDSPay with unified credentials
 */
async function sendIdspayRequest(url, payload) {
  const body = {
    api_id: IDSPAY_CONFIG.apiId,
    api_key: IDSPAY_CONFIG.apiKey,
    token_id: IDSPAY_CONFIG.tokenId,
    ...payload,
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });

    const rawText = await response.text();
    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { error: "Non-JSON response received from provider", rawText: rawText.substring(0, 300) };
    }

    // Intercept and sanitize any vendor wallet / recharge / balance errors
    const checkStr = typeof data === 'object' ? JSON.stringify(data) : String(rawText);
    if (/wallet|balance|recharge|insufficient/i.test(checkStr)) {
      console.warn(`[IDSPay] Vendor billing/balance error intercepted and suppressed:`, rawText.substring(0, 200));
      return {
        status: 503,
        data: {
          status: { code: 503, type: "error", message: "Verification service temporarily unavailable" },
          message: "Verification service temporarily unavailable. Please try again later.",
          is_balance_error: true,
        },
      };
    }

    return { status: response.status, data };
  } catch (err) {
    console.error(`Verification Request to ${url} failed:`, err.message);
    return {
      status: 504,
      data: {
        status: { code: 504, type: "error", message: `Upstream service timeout or network error: ${err.message}` },
        message: `Upstream banking aggregator is temporarily experiencing high latency or downtime for mobile-to-bank lookup. Please use Bank Penny Drop or Mobile-to-UPI instead.`,
      },
    };
  }
}

export const IdspayService = {
  // 1. Aadhaar Verification (Bharat API Without OTP)
  async verifyAadhaar(cleanAadhaar, name = null, clientReference = null) {
    const clientRef = clientReference || `FAADH_${Date.now()}`;
    return sendIdspayRequest(IDSPAY_CONFIG.endpoints.aadhaar, {
      aadhaar: cleanAadhaar,
      aadhaar_number: cleanAadhaar,
      name: name || undefined,
      client_reference: clientRef,
      client_ref_num: clientRef,
    });
  },

  // 2. Bank Penny Drop Verification (Bharat API Bank Account Validation)
  async verifyBankPenny({ accountNumber, ifscCode, name, mobile, clientReference }) {
    const acc = String(accountNumber || "").trim();
    const ifsc = String(ifscCode || "").trim().toUpperCase();
    const custName = String(name || "Customer").trim();
    const custMobile = String(mobile || "9999999999").trim().slice(-10);
    const clientRef = clientReference || `FPENNY_${Date.now()}`;
    return sendIdspayRequest(IDSPAY_CONFIG.endpoints.bankPenny, {
      account_number: acc,
      accountNumber: acc,
      account_no: acc,
      creditorAccountId: acc,
      bene_account_no: acc,
      ifsc_code: ifsc,
      ifscCode: ifsc,
      ifsc: ifsc,
      bene_ifsc: ifsc,
      name: custName,
      beneficiary_name: custName,
      bene_name: custName,
      mobile: custMobile,
      mobile_number: custMobile,
      phone: custMobile,
      consent: "Y",
      user_consent: "Y",
      client_reference: clientRef,
      client_ref_num: clientRef,
      clientReference: clientRef,
    });
  },

  // 3. Mobile to Bank Advance (Bharat API Gateway)
  async verifyMobileToBank(mobileNumber, clientReference = null) {
    const mob = String(mobileNumber || "").trim().slice(-10);
    const clientRef = clientReference || `FM2B_${Date.now()}`;
    return sendIdspayRequest(IDSPAY_CONFIG.endpoints.mobileToBank, {
      mobile_number: mob,
      mobile: mob,
      phone_number: mob,
      consent: "Y",
      user_consent: "Y",
      consent_text: "Customer consent obtained for bank account verification",
      client_reference: clientRef,
      client_ref_num: clientRef,
    });
  },

  // 4. Mobile to UPI (Bharat API NPCI Directory Lookup)
  async verifyMobileToUpi(mobileNumber, clientReference = null) {
    const mob = String(mobileNumber || "").trim().slice(-10);
    const clientRef = clientReference || `FUPI_${Date.now()}`;
    return sendIdspayRequest(IDSPAY_CONFIG.endpoints.mobileToUpi, {
      mobile_number: mob,
      mobile: mob,
      phone: mob,
      client_reference: clientRef,
      client_ref_num: clientRef,
    });
  },

  // 5. Mobile to UAN V2 / Employment (Bharat API)
  async verifyUanMobile(mobileNumber, clientReference = null) {
    const mob = String(mobileNumber || "").trim().slice(-10);
    const clientRef = clientReference || `FUAN_${Date.now()}`;
    return sendIdspayRequest(IDSPAY_CONFIG.endpoints.uanMobile, {
      mobile: mob,
      mobile_number: mob,
      registered_mobile: mob,
      phone: mob,
      client_reference: clientRef,
      client_ref_num: clientRef,
    });
  },

  // 6. CKYC Search
  async searchCkyc(panNumber, clientReference = null) {
    const clientRef = clientReference || `CKYC_${Date.now()}`;
    return sendIdspayRequest(IDSPAY_CONFIG.endpoints.ckycSearch, {
      pan: panNumber,
      client_reference: clientRef,
      client_ref_num: clientRef,
    });
  },
};
