import axios from 'axios';

/**
 * Send WhatsApp OTP via console.messageinbox.io
 * Directly integrated from Friendly Salary live WhatsApp gateway
 */
export const sendWhatsAppOTP = async (mobile, otp, name = '') => {
  try {
    const authKey = process.env.WA_AUTHKEY || '86e674997217d269';
    const wid = process.env.WA_TEMPLATE_ID || '44556';
    const countryCode = process.env.WA_COUNTRY_CODE || '91';

    if (!authKey || !wid) {
      throw new Error('WhatsApp API configuration missing (WA_AUTHKEY or WA_TEMPLATE_ID)');
    }

    const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
    const url = `https://console.messageinbox.io/restapi/request.php?authkey=${authKey}&mobile=${cleanMobile}&country_code=${countryCode}&wid=${wid}&1=${encodeURIComponent(otp)}`;

    const response = await axios.get(url);
    console.log(`[WhatsApp OTP] Sent to +91 ${cleanMobile}:`, response.data);
    return response.data;
  } catch (error) {
    console.error(`[WhatsApp OTP Error for +91 ${mobile}]:`, error?.message || error);
    throw error;
  }
};

export default {
  sendWhatsAppOTP
};
