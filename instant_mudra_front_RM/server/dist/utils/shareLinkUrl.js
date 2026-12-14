"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCanonicalCustomerFrontendUrl = exports.normalizeCustomerUploadLink = void 0;
/**
 * Resolves the canonical public frontend origin where /customer-upload routes are hosted.
 * Never returns friendlysalary.site root because Apache on friendlysalary.site returns 404 at /.
 */
function resolveCanonicalCustomerFrontendUrl(envUrl) {
    const raw = String(envUrl || process.env.FRONTEND_URL || process.env.CLIENT_URL || process.env.APP_URL || 'https://instant-mudra.onrender.com')
        .trim()
        .replace(/\/+$/, '');
    if (!raw || /friendlysalary\.site/i.test(raw)) {
        return 'https://instant-mudra.onrender.com';
    }
    return raw.replace(/\/(?:telecaller|tlcpanel|fcupanel|crdpanel|accpanel)$/i, '');
}
exports.resolveCanonicalCustomerFrontendUrl = resolveCanonicalCustomerFrontendUrl;
/**
 * Normalizes any customer-upload link (including legacy friendlysalary.site or /TLCPANEL/ paths)
 * so customers always receive a working https://friendlysalary.com/customer-upload/... URL.
 */
function normalizeCustomerUploadLink(rawLink, fallbackFrontendUrl) {
    const base = resolveCanonicalCustomerFrontendUrl(fallbackFrontendUrl);
    if (!rawLink)
        return '';
    let link = String(rawLink).trim();
    link = link.replace(/^https?:\/\/(?:www\.)?friendlysalary\.site(?:\/(?:telecaller|tlcpanel|fcupanel|crdpanel|accpanel))?(?=\/customer-upload\/)/i, base);
    link = link.replace(/^https?:\/\/(?:www\.)?friendlysalary\.com\/(?:telecaller|tlcpanel|fcupanel|crdpanel|accpanel)(?=\/customer-upload\/)/i, base);
    link = link.replace(/\/(?:TLCPANEL|TELECALLER|FCUPANEL|CRDPANEL|ACCPANEL)\/customer-upload\//gi, '/customer-upload/');
    if (link.startsWith('/customer-upload/')) {
        link = `${base}${link}`;
    }
    return link;
}
exports.normalizeCustomerUploadLink = normalizeCustomerUploadLink;
