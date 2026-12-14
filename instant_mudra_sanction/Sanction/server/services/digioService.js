"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDigioDocumentSigned = exports.buildDigioSigningUrl = exports.getDigioDocumentDetails = exports.downloadPDFFromDigio = exports.uploadPDFToDigio = exports.getDigioBaseUrl = exports.getDigioAuth = void 0;
const axios_1 = __importDefault(require("axios"));
const form_data_1 = __importDefault(require("form-data"));

const getDigioAuth = () => {
    const digioClientId = (process.env.DIGIO_CLIENT_ID || process.env.APIid || 'ACK2512011318312912DKNE7MF7ND2V6').trim();
    const digioClientSecret = (process.env.DIGIO_CLIENT_SECRET || process.env.APIkey || 'PVJYECYN2FW8HYTNJZN5AT9LV7KU3GVQ').trim();
    if (!digioClientId || !digioClientSecret) {
        throw new Error('Digio credentials not configured');
    }
    return Buffer.from(`${digioClientId}:${digioClientSecret}`).toString('base64');
};
exports.getDigioAuth = getDigioAuth;

const getDigioBaseUrl = () => {
    return (process.env.DIGIO_API_BASE_URL || 'https://api.digio.in').trim();
};
exports.getDigioBaseUrl = getDigioBaseUrl;

/**
 * Builds the customer-facing Digio signing URL.
 */
const buildDigioSigningUrl = (digioDocumentId, signerIdentifier, redirectUrl) => {
    const digioBaseUrl = (0, exports.getDigioBaseUrl)();
    const digioGatewayDomain = (digioBaseUrl && digioBaseUrl.includes('ext.digio.in'))
        ? 'ext.digio.in'
        : 'app.digio.in';
    const txnId = `TXN${Date.now()}`;
    const cleanSigner = encodeURIComponent(String(signerIdentifier || '').trim());
    const callbackParam = redirectUrl ? `?redirect_url=${encodeURIComponent(redirectUrl)}` : '';
    return `https://${digioGatewayDomain}/#/gateway/login/${digioDocumentId}/${txnId}/${cleanSigner}${callbackParam}`;
};
exports.buildDigioSigningUrl = buildDigioSigningUrl;

/**
 * Helper to check if a Digio document is signed/completed.
 */
const isDigioDocumentSigned = (digioDetails) => {
    if (!digioDetails) return false;
    const agreementStatus = String(digioDetails.agreement_status || digioDetails.status || '').toLowerCase();
    if (['completed', 'signed', 'signed_and_completed', 'success'].includes(agreementStatus)) {
        return true;
    }
    const signers = Array.isArray(digioDetails.signing_parties)
        ? digioDetails.signing_parties
        : (Array.isArray(digioDetails.signers) ? digioDetails.signers : []);
    if (signers.length > 0) {
        const allSigned = signers.every((s) => {
            const st = String(s.status || s.signing_status || '').toLowerCase();
            return ['completed', 'signed', 'success'].includes(st);
        });
        if (allSigned) return true;
    }
    return false;
};
exports.isDigioDocumentSigned = isDigioDocumentSigned;

/**
 * Uploads a PDF to Digio to create a signing request.
 */
const uploadPDFToDigio = async (pdfBuffer, fileName, signerEmail, signerName, signerMobile, customReason = '') => {
    const digioBaseUrl = (0, exports.getDigioBaseUrl)();
    const digioAuth = (0, exports.getDigioAuth)();
    const signType = process.env.DIGIO_SIGN_TYPE || 'aadhaar';
    const form = new form_data_1.default();
    form.append('file', pdfBuffer, {
        filename: fileName || 'Sanction_Letter.pdf',
        contentType: 'application/pdf',
    });
    let signerIdentifier = (signerEmail && String(signerEmail).includes('@')) ? String(signerEmail).trim() : '';
    if (!signerIdentifier && signerMobile) {
        let cleanMob = String(signerMobile).replace(/\D/g, '');
        if (cleanMob.length === 12 && cleanMob.startsWith('91')) {
            cleanMob = cleanMob.substring(2);
        }
        signerIdentifier = cleanMob;
    }
    const reason = customReason || (fileName && fileName.toLowerCase().includes('agreement') ? 'Sign Loan Agreement' : 'Sign Sanction Letter & KFS');
    
    form.append('request', JSON.stringify({
        signers: [
            {
                identifier: signerIdentifier,
                name: signerName || 'Borrower',
                reason: reason,
                sign_type: signType
            },
        ],
        expire_in_days: 10,
        display_on_page: 'all',
        notify_signers: true,
        send_sign_link: true
    }), { contentType: 'application/json' });

    console.log(`[digioService] Uploading document "${fileName}" to Digio (Signer: ${signerIdentifier}, Type: ${signType}, Reason: "${reason}")...`);

    const response = await axios_1.default.post(`${digioBaseUrl}/v2/client/document/upload`, form, {
        headers: {
            ...form.getHeaders(),
            Authorization: `Basic ${digioAuth}`,
        },
        timeout: 45000,
    });
    return response.data; // e.g., { id: "DID...", ... }
};
exports.uploadPDFToDigio = uploadPDFToDigio;

/**
 * Downloads a signed PDF from Digio.
 */
const downloadPDFFromDigio = async (documentId) => {
    const digioBaseUrl = (0, exports.getDigioBaseUrl)();
    const digioAuth = (0, exports.getDigioAuth)();
    try {
        const response = await axios_1.default.get(`${digioBaseUrl}/v2/client/document/download?document_id=${encodeURIComponent(documentId)}`, {
            headers: {
                Authorization: `Basic ${digioAuth}`,
            },
            responseType: 'arraybuffer',
            timeout: 45000,
        });
        return Buffer.from(response.data);
    }
    catch (getErr) {
        // Fallback: try POST method if GET endpoint returns error
        try {
            const postResponse = await axios_1.default.post(`${digioBaseUrl}/v2/client/document/download`, { document_id: documentId }, {
                headers: {
                    Authorization: `Basic ${digioAuth}`,
                    'Content-Type': 'application/json',
                },
                responseType: 'arraybuffer',
                timeout: 45000,
            });
            return Buffer.from(postResponse.data);
        }
        catch (postErr) {
            throw getErr;
        }
    }
};
exports.downloadPDFFromDigio = downloadPDFFromDigio;

/**
 * Gets details of a Digio document including its status
 */
const getDigioDocumentDetails = async (documentId) => {
    const digioBaseUrl = (0, exports.getDigioBaseUrl)();
    const digioAuth = (0, exports.getDigioAuth)();
    const response = await axios_1.default.get(`${digioBaseUrl}/v2/client/document/${encodeURIComponent(documentId)}`, {
        headers: {
            Authorization: `Basic ${digioAuth}`,
        },
        timeout: 30000,
    });
    return response.data;
};
exports.getDigioDocumentDetails = getDigioDocumentDetails;
