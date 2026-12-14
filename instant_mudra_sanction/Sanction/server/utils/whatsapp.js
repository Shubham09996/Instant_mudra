"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendWhatsAppRejection = exports.sendWhatsAppSanctionAccepted = exports.sendWhatsAppEnachLink = exports.sendWhatsAppAgreementLink = exports.sendWhatsAppVideoKycLink = exports.sendWhatsAppSanctionLink = exports.sendWhatsAppOTP = void 0;

/**
 * WhatsApp service is disabled. All OTPs, sanction letters, agreements, video KYC, and mandates
 * are now delivered exclusively via Email service (Friendly Salary).
 */

const sendWhatsAppOTP = async (mobile, otp, name) => {
    console.log(`[WhatsApp Disabled] OTP for ${mobile} (${otp}) bypassed - OTP is sent via Email service.`);
    return { success: true, bypassed: true, channel: 'email' };
};
exports.sendWhatsAppOTP = sendWhatsAppOTP;

const sendWhatsAppSanctionLink = async (mobile, name, param3, param4, param5) => {
    console.log(`[WhatsApp Disabled] Sanction notification for ${mobile} (${name}) bypassed - document is sent via Email service.`);
    return { success: true, bypassed: true, channel: 'email' };
};
exports.sendWhatsAppSanctionLink = sendWhatsAppSanctionLink;

const sendWhatsAppVideoKycLink = async (mobile, name, vkycLink) => {
    console.log(`[WhatsApp Disabled] Video KYC notification for ${mobile} (${name}) bypassed - link is sent via Email service.`);
    return { success: true, bypassed: true, channel: 'email' };
};
exports.sendWhatsAppVideoKycLink = sendWhatsAppVideoKycLink;

const sendWhatsAppAgreementLink = async (mobile, name, agreementLink, param4, param5) => {
    console.log(`[WhatsApp Disabled] Agreement notification for ${mobile} (${name}) bypassed - agreement is sent via Email service.`);
    return { success: true, bypassed: true, channel: 'email' };
};
exports.sendWhatsAppAgreementLink = sendWhatsAppAgreementLink;

const sendWhatsAppEnachLink = async (mobile, name, enachLink) => {
    console.log(`[WhatsApp Disabled] eNACH notification for ${mobile} (${name}) bypassed - mandate link is sent via Email service.`);
    return { success: true, bypassed: true, channel: 'email' };
};
exports.sendWhatsAppEnachLink = sendWhatsAppEnachLink;

const sendWhatsAppSanctionAccepted = async (mobile, name, leadId) => {
    console.log(`[WhatsApp Disabled] Sanction accepted notification for ${mobile} (${name}, ${leadId}) bypassed - confirmation sent via Email.`);
    return { success: true, bypassed: true, channel: 'email' };
};
exports.sendWhatsAppSanctionAccepted = sendWhatsAppSanctionAccepted;

const sendWhatsAppRejection = async (mobile, name) => {
    console.log(`[WhatsApp Disabled] Rejection notification for ${mobile} (${name}) bypassed - notification sent via Email.`);
    return { success: true, bypassed: true, channel: 'email' };
};
exports.sendWhatsAppRejection = sendWhatsAppRejection;
