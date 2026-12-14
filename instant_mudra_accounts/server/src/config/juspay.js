const dotenv = require('dotenv');
const path = require('path');

// Ensure env is loaded
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const config = {
  merchantId: process.env.JUSPAY_MERCHANT_ID || 'instantmudra_merchant',
  apiKey: process.env.JUSPAY_API_KEY || '',
  environment: (process.env.JUSPAY_ENV || 'sandbox').toLowerCase(),
  baseUrl: process.env.JUSPAY_BASE_URL || (
    (process.env.JUSPAY_ENV || 'sandbox').toLowerCase() === 'production'
      ? 'https://api.juspay.in'
      : 'https://sandbox.juspay.in'
  ),
  webhookSecret: process.env.JUSPAY_WEBHOOK_SECRET || '',
  // Default timeout in milliseconds for API requests
  timeoutMs: 30000,
  // Transfer modes supported by Juspay Payouts
  transferModes: ['IMPS', 'NEFT', 'RTGS'],
  defaultTransferMode: 'IMPS',
};

/**
 * Returns true if API credentials are configured in environment
 */
function isLiveConfigured() {
  const key = config.apiKey ? String(config.apiKey).trim() : '';
  const mId = config.merchantId ? String(config.merchantId).trim() : '';
  return Boolean(key && mId);
}

/**
 * Returns sanitized config safe for frontend display
 */
function getSanitizedConfig() {
  const key = config.apiKey ? String(config.apiKey).trim() : '';
  const maskedKey = key.length > 8
    ? `${key.slice(0, 4)}••••••••${key.slice(-4)}`
    : (key ? '••••••••' : 'Not Configured');

  return {
    merchantId: config.merchantId,
    maskedApiKey: maskedKey,
    environment: config.environment,
    baseUrl: config.baseUrl,
    isLiveConfigured: isLiveConfigured(),
    defaultTransferMode: config.defaultTransferMode,
    supportedModes: config.transferModes,
  };
}

module.exports = {
  config,
  isLiveConfigured,
  getSanitizedConfig,
};
