"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BureauDataExtractor = void 0;
const crypto_1 = __importDefault(require("crypto"));
const db_1 = __importDefault(require("../config/db"));
const creditReportHelper_1 = require("../utils/creditReportHelper");
class BureauDataExtractor {
    /**
     * Helper to ensure array representation
     */
    static ensureArray(item) {
        if (!item)
            return [];
        return Array.isArray(item) ? item : [item];
    }
    /**
     * Clean and sanitize text string
     */
    static cleanText(val) {
        if (val === null || val === undefined)
            return '';
        return String(val).trim();
    }
    /**
     * Sanitize, normalize and validate Indian phone number
     */
    static sanitizePhone(raw, defaultType = 'MOBILE') {
        if (!raw)
            return null;
        let rawStr = '';
        let typeStr = defaultType;
        if (typeof raw === 'object') {
            rawStr = this.cleanText(raw.Number ||
                raw.number ||
                raw.PhoneNumber?.Number ||
                raw.PhoneNumber ||
                raw.VALUE ||
                raw.value ||
                raw.Telephone_Number_Applicant_1st ||
                raw.Mobile_Phone_Number ||
                raw.Telephone_Number ||
                raw.phone ||
                '');
            const detectedType = raw.PhoneType?.symbol || raw.phoneType || raw.TYPE || raw.type || raw.Telephone_Type || raw['LOAN-TYPE-ASSOC'] || '';
            if (detectedType)
                typeStr = this.normalizePhoneType(String(detectedType));
        }
        else {
            rawStr = this.cleanText(raw);
        }
        if (!rawStr)
            return null;
        // Remove all non-numeric characters
        let digits = rawStr.replace(/\D/g, '');
        // Handle country code prefixes
        if (digits.length === 12 && digits.startsWith('91')) {
            digits = digits.slice(2);
        }
        else if (digits.length === 11 && digits.startsWith('0')) {
            digits = digits.slice(1);
        }
        else if (digits.length > 10 && digits.startsWith('91')) {
            digits = digits.slice(-10);
        }
        // Must be at least 8 digits (standard landlines with STD) and at most 11
        if (digits.length < 8 || digits.length > 11) {
            return null;
        }
        // Standard 10-digit Indian Mobile check: starts with 5, 6, 7, 8, 9
        if (digits.length === 10) {
            const firstDigit = digits.charAt(0);
            if (!['5', '6', '7', '8', '9'].includes(firstDigit)) {
                // Might be a landline without leading 0 (e.g. 1123456789)
                if (!typeStr || typeStr === 'MOBILE') {
                    typeStr = 'LANDLINE';
                }
            }
            else if (!typeStr || typeStr === 'LANDLINE') {
                typeStr = 'MOBILE';
            }
        }
        // Check against invalid / dummy patterns
        for (const pattern of this.INVALID_PHONE_PATTERNS) {
            if (pattern.test(digits))
                return null;
        }
        return {
            cleanNumber: digits,
            rawPhone: rawStr,
            phoneType: typeStr || 'MOBILE'
        };
    }
    /**
     * Normalize Phone Type
     */
    static normalizePhoneType(type) {
        const t = (type || '').trim().toUpperCase();
        if (t === '01' || t.includes('MOBILE') || t.includes('CELL') || t.includes('PERSONAL'))
            return 'MOBILE';
        if (t === '02' || t.includes('HOME') || t.includes('RESIDENCE'))
            return 'HOME';
        if (t === '03' || t.includes('OFFICE') || t.includes('WORK') || t.includes('BUSINESS'))
            return 'OFFICE';
        if (t === '04' || t.includes('PRIMARY'))
            return 'PRIMARY';
        if (t.includes('LANDLINE') || t.includes('PHONE') || t.includes('TELEPHONE'))
            return 'LANDLINE';
        return 'MOBILE';
    }
    /**
     * Clean and normalize address components
     */
    static sanitizeAddress(rawStreet, city = '', state = '', pincode = '', category = 'RESIDENCE') {
        let streetClean = this.cleanText(rawStreet)
            .replace(/[\r\n\t]+/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .replace(/,\s*,/g, ',')
            .trim();
        // Check trivial or placeholder addresses
        const upperStreet = streetClean.toUpperCase();
        for (const invalid of this.INVALID_ADDRESS_WORDS) {
            if (upperStreet === invalid || upperStreet === `${invalid},` || upperStreet.length < 6) {
                return null;
            }
        }
        // Must contain some letters (not just pure numbers or punctuation)
        if (!/[A-Za-z]/.test(streetClean))
            return null;
        let pinClean = this.cleanText(pincode).replace(/\D/g, '');
        if (pinClean.length !== 6) {
            // Try to extract 6-digit Indian PIN from address line
            const pinMatch = streetClean.match(/\b([1-9][0-9]{5})\b/);
            if (pinMatch) {
                pinClean = pinMatch[1];
            }
            else {
                pinClean = '';
            }
        }
        let cityClean = this.cleanText(city);
        let stateClean = this.cleanText(state);
        // If city is absent, check if city appears after a comma before pincode
        if (!cityClean && streetClean.includes(',')) {
            const parts = streetClean.split(',').map(p => p.trim()).filter(Boolean);
            if (parts.length >= 2) {
                const candidate = parts[parts.length - 1].replace(/\b\d{6}\b/, '').trim();
                if (candidate.length > 2 && candidate.length < 35 && !/\d/.test(candidate)) {
                    cityClean = candidate;
                }
            }
        }
        // Assemble unified clean address line
        const addressParts = [streetClean];
        if (cityClean && !streetClean.toUpperCase().includes(cityClean.toUpperCase())) {
            addressParts.push(cityClean);
        }
        if (stateClean && !streetClean.toUpperCase().includes(stateClean.toUpperCase())) {
            addressParts.push(stateClean);
        }
        if (pinClean && !streetClean.includes(pinClean)) {
            addressParts.push(pinClean);
        }
        const fullAddress = addressParts
            .join(', ')
            .replace(/,\s*,/g, ',')
            .replace(/^[\s,]+|[\s,]+$/g, '')
            .trim();
        if (fullAddress.length < 8)
            return null;
        // Normalized Address for deduplication: lowercase alphanumeric only with single spaces
        const normalized = fullAddress
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim();
        // MD5 Hash for fast unique index matching
        const addressHash = crypto_1.default
            .createHash('md5')
            .update(`${normalized}_${pinClean}`)
            .digest('hex');
        // Standardize category
        let catClean = (category || 'RESIDENCE').toUpperCase();
        if (catClean === '01' || catClean.includes('RESIDENCE') || catClean.includes('OWNED'))
            catClean = 'RESIDENCE';
        else if (catClean === '02' || catClean.includes('RENT'))
            catClean = 'RENTED';
        else if (catClean === '03' || catClean.includes('OFFICE') || catClean.includes('WORK'))
            catClean = 'OFFICE';
        else if (catClean === '04' || catClean.includes('PERMANENT'))
            catClean = 'PERMANENT';
        else if (catClean.includes('CURRENT') || catClean.includes('PRESENT'))
            catClean = 'CURRENT';
        else
            catClean = 'RESIDENCE';
        return {
            addressLine: fullAddress,
            normalizedAddress: normalized,
            addressHash,
            city: cityClean,
            state: stateClean,
            pincode: pinClean,
            category: catClean
        };
    }
    /**
     * Extract Contacts and Addresses from TransUnion CIBIL JSON response
     */
    static extractFromCibil(resp) {
        const contacts = [];
        const addresses = [];
        if (!resp)
            return { contacts, addresses };
        let data = resp;
        if (typeof data === 'string') {
            try {
                data = JSON.parse(data);
            }
            catch (_) {
                return { contacts, addresses };
            }
        }
        // Traverse potential CIBIL containers
        const steps = data?.data?.steps || data?.steps || [];
        const step3 = steps.find((s) => s.step === 3 || s.name === 'GetCustomerAssets' || s.response?.GetCustomerAssetsResponse);
        const assets = step3?.response?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess?.Asset;
        const tlr = assets?.TrueLinkCreditReport || data?.TrueLinkCreditReport || data?.data?.TrueLinkCreditReport || data?.report?.TrueLinkCreditReport || {};
        const b = tlr?.Borrower || data?.Borrower || {};
        // 1. Borrower Telephone records
        const rawPhones = this.ensureArray(b?.BorrowerTelephone || data?.data?.telephones || data?.telephones || data?.phone_numbers);
        for (const item of rawPhones) {
            const sanitized = this.sanitizePhone(item);
            if (sanitized) {
                const sourceLender = this.cleanText(item?.Origin?.symbol || item?.Source?.Bureau?.symbol || item?.source || 'CIBIL Member Bank');
                const repDate = this.cleanText(item?.Source?.InquiryDate || item?.dateReported || item?.date || '');
                contacts.push({
                    phoneNumber: sanitized.cleanNumber,
                    rawPhone: sanitized.rawPhone,
                    phoneType: sanitized.phoneType,
                    sourceInstitution: sourceLender,
                    reportedDate: repDate ? repDate.split('T')[0].split('+')[0] : '',
                    bureau: 'CIBIL'
                });
            }
        }
        // 2. Borrower Address records
        const rawAddresses = this.ensureArray(b?.BorrowerAddress || data?.data?.addresses || data?.addresses);
        for (const a of rawAddresses) {
            const ca = a?.CreditAddress || a;
            const street = this.cleanText(ca?.StreetAddress || ca?.address || ca?.address_line1 || '');
            const city = this.cleanText(ca?.City || ca?.city || '');
            const pin = this.cleanText(ca?.PostalCode || ca?.pincode || ca?.pin || '');
            const state = this.cleanText(ca?.Region || ca?.state || '');
            const category = this.cleanText(a?.Dwelling?.symbol || a?.category || 'RESIDENCE');
            const sourceLender = this.cleanText(a?.Origin?.symbol || a?.Source?.Bureau?.symbol || a?.Origin || a?.source || 'CIBIL Member Bank');
            const repDate = this.cleanText(a?.dateReported || a?.date || a?.Source?.InquiryDate || '');
            const sanitizedAddr = this.sanitizeAddress(street, city, state, pin, category);
            if (sanitizedAddr) {
                addresses.push({
                    ...sanitizedAddr,
                    sourceInstitution: sourceLender,
                    reportedDate: repDate ? repDate.split('T')[0].split('+')[0] : '',
                    bureau: 'CIBIL'
                });
            }
        }
        // 3. Check Inquiry Partition for reported subscriber addresses or contacts
        const rawInquiries = this.ensureArray(tlr?.InquiryPartition);
        for (const inqItem of rawInquiries) {
            const inq = inqItem?.Inquiry || inqItem;
            const subscriber = this.cleanText(inq?.subscriberName || inq?.subscriber || '');
            const inqDate = this.cleanText(inq?.inquiryDate || inq?.date || '');
            const inqPhone = inq?.telephone || inq?.mobile || inq?.phoneNumber;
            if (inqPhone) {
                const sanitized = this.sanitizePhone(inqPhone);
                if (sanitized) {
                    contacts.push({
                        phoneNumber: sanitized.cleanNumber,
                        rawPhone: sanitized.rawPhone,
                        phoneType: sanitized.phoneType,
                        sourceInstitution: subscriber || 'Inquiry Subscriber',
                        reportedDate: inqDate ? inqDate.split('T')[0].split('+')[0] : '',
                        bureau: 'CIBIL'
                    });
                }
            }
        }
        // 4. Fallback checks on top-level demographic summaries
        const borrowerDetails = data?.borrower_details || data?.data?.borrower_details || {};
        if (borrowerDetails.phone || borrowerDetails.mobile) {
            const sanitized = this.sanitizePhone(borrowerDetails.phone || borrowerDetails.mobile);
            if (sanitized) {
                contacts.push({
                    phoneNumber: sanitized.cleanNumber,
                    rawPhone: sanitized.rawPhone,
                    phoneType: sanitized.phoneType,
                    sourceInstitution: 'CIBIL Inquiry Input',
                    reportedDate: '',
                    bureau: 'CIBIL'
                });
            }
        }
        return { contacts, addresses };
    }
    /**
     * Extract Contacts and Addresses from CRIF High Mark JSON response
     */
    static extractFromCrif(resp) {
        const contacts = [];
        const addresses = [];
        if (!resp)
            return { contacts, addresses };
        let data = resp;
        if (typeof data === 'string') {
            try {
                data = JSON.parse(data);
            }
            catch (_) {
                return { contacts, addresses };
            }
        }
        const stdData = data?.response?.data?.result_json?.parsed_data?.['B2C-REPORT']?.['REPORT-DATA']?.['STANDARD-DATA'] ||
            data?.result_json?.parsed_data?.['B2C-REPORT']?.['REPORT-DATA']?.['STANDARD-DATA'] ||
            data?.data?.['INDV-REPORTS']?.['INDV-REPORT'] ||
            data?.['INDV-REPORTS']?.['INDV-REPORT'] ||
            data?.['INDV-REPORT'] ||
            data?.data ||
            data;
        const demogs = stdData?.DEMOGS || {};
        const rawVars = this.ensureArray(demogs?.VARIATIONS || demogs?.VARIATION || []);
        // 1. Process VARIATIONS (Phone Variations & Address Variations)
        for (const vGroup of rawVars) {
            const groupType = String(vGroup?.TYPE || '').toUpperCase();
            const items = this.ensureArray(vGroup?.VARIATION || vGroup?.VARIATIONS || vGroup);
            for (const item of items) {
                const val = this.cleanText(item?.VALUE || item?.value || item);
                if (!val)
                    continue;
                const firstRep = this.cleanText(item?.['FIRST-REPORTED-DT'] || item?.['REPORTED-DT'] || '');
                const lastRep = this.cleanText(item?.['LAST-REPORTED-DT'] || item?.['REPORTED-DT'] || firstRep);
                const sourceIndicator = this.cleanText(item?.['SOURCE-INDICATOR'] || item?.['LOAN-TYPE-ASSOC'] || 'CRIF Member Lender');
                if (groupType.includes('PHONE') || groupType.includes('MOBILE') || groupType.includes('CONTACT')) {
                    const sanitized = this.sanitizePhone(val);
                    if (sanitized) {
                        contacts.push({
                            phoneNumber: sanitized.cleanNumber,
                            rawPhone: sanitized.rawPhone,
                            phoneType: sanitized.phoneType,
                            sourceInstitution: sourceIndicator,
                            reportedDate: lastRep || firstRep,
                            bureau: 'CRIF'
                        });
                    }
                }
                else if (groupType.includes('ADDRESS')) {
                    const sanitizedAddr = this.sanitizeAddress(val, '', '', '', 'RESIDENCE');
                    if (sanitizedAddr) {
                        addresses.push({
                            ...sanitizedAddr,
                            sourceInstitution: sourceIndicator,
                            reportedDate: lastRep || firstRep,
                            bureau: 'CRIF'
                        });
                    }
                }
            }
        }
        // 2. Check CONTACT-INFO
        const contactInfo = demogs?.['CONTACT-INFO'] || demogs?.CONTACT_INFO || {};
        const contactPhones = this.ensureArray(contactInfo?.PHONE || contactInfo?.PHONE_DETAILS || contactInfo?.PHONES);
        for (const cp of contactPhones) {
            const sanitized = this.sanitizePhone(cp);
            if (sanitized) {
                contacts.push({
                    phoneNumber: sanitized.cleanNumber,
                    rawPhone: sanitized.rawPhone,
                    phoneType: sanitized.phoneType,
                    sourceInstitution: 'CRIF Contact Info',
                    reportedDate: '',
                    bureau: 'CRIF'
                });
            }
        }
        const contactAddresses = this.ensureArray(contactInfo?.ADDRESS || contactInfo?.ADDRESS_DETAILS || contactInfo?.ADDRESSES);
        for (const ca of contactAddresses) {
            const street = this.cleanText(ca?.['ADDRESS-LINE-1'] || ca?.ADDRESS || ca?.address || '');
            const city = this.cleanText(ca?.CITY || ca?.city || '');
            const state = this.cleanText(ca?.STATE || ca?.state || '');
            const pin = this.cleanText(ca?.PIN || ca?.pincode || ca?.['PIN-CODE'] || '');
            const sanitizedAddr = this.sanitizeAddress(street, city, state, pin, 'RESIDENCE');
            if (sanitizedAddr) {
                addresses.push({
                    ...sanitizedAddr,
                    sourceInstitution: 'CRIF Contact Info',
                    reportedDate: '',
                    bureau: 'CRIF'
                });
            }
        }
        // 3. Extract from data.result['PERSONAL-INFO-VARIATION'] & REQUEST (CRIF Result V2/V3 shape)
        const crifResultObj = data?.data?.result || data?.result || data?.response?.data?.result || null;
        if (crifResultObj && typeof crifResultObj === 'object') {
            const piv = crifResultObj['PERSONAL-INFO-VARIATION'] || {};
            const phoneVars = this.ensureArray(piv?.['PHONE-NUMBER-VARIATIONS']?.['VARIATION']);
            for (const pv of phoneVars) {
                const sanitized = this.sanitizePhone(pv?.VALUE || pv);
                if (sanitized) {
                    contacts.push({
                        phoneNumber: sanitized.cleanNumber,
                        rawPhone: sanitized.rawPhone,
                        phoneType: sanitized.phoneType,
                        sourceInstitution: 'CRIF Member Lender',
                        reportedDate: this.cleanText(pv?.['REPORTED-DATE'] || ''),
                        bureau: 'CRIF'
                    });
                }
            }
            const addrVars = this.ensureArray(piv?.['ADDRESS-VARIATIONS']?.['VARIATION']);
            for (const av of addrVars) {
                const sanitizedAddr = this.sanitizeAddress(this.cleanText(av?.VALUE || av), '', '', '', 'RESIDENCE');
                if (sanitizedAddr) {
                    addresses.push({
                        ...sanitizedAddr,
                        sourceInstitution: 'CRIF Member Lender',
                        reportedDate: this.cleanText(av?.['REPORTED-DATE'] || ''),
                        bureau: 'CRIF'
                    });
                }
            }
            const reqSeg = crifResultObj['REQUEST'] || {};
            if (reqSeg['PHONE-1']) {
                const sanitized = this.sanitizePhone(reqSeg['PHONE-1']);
                if (sanitized) {
                    contacts.push({
                        phoneNumber: sanitized.cleanNumber,
                        rawPhone: sanitized.rawPhone,
                        phoneType: sanitized.phoneType,
                        sourceInstitution: 'CRIF Inquiry Input',
                        reportedDate: '',
                        bureau: 'CRIF'
                    });
                }
            }
        }
        // 4. Fallback checks for inquiry inputs
        const inqPhone = data?.inquiryInput?.phone || data?.mobileNumber || data?.mobile;
        if (inqPhone) {
            const sanitized = this.sanitizePhone(inqPhone);
            if (sanitized) {
                contacts.push({
                    phoneNumber: sanitized.cleanNumber,
                    rawPhone: sanitized.rawPhone,
                    phoneType: sanitized.phoneType,
                    sourceInstitution: 'CRIF Inquiry Input',
                    reportedDate: '',
                    bureau: 'CRIF'
                });
            }
        }
        return { contacts, addresses };
    }
    /**
     * Extract Contacts and Addresses from Experian JSON response
     */
    static extractFromExperian(resp) {
        const contacts = [];
        const addresses = [];
        if (!resp)
            return { contacts, addresses };
        let data = resp;
        if (typeof data === 'string') {
            try {
                data = JSON.parse(data);
            }
            catch (_) {
                return { contacts, addresses };
            }
        }
        const resultJson = data?.data?.result_json || data?.result_json || data?.data || data;
        const profileResp = resultJson?.INProfileResponse || data?.INProfileResponse || resultJson;
        // 1. User Profile Primary Demographics
        const userProfile = profileResp?.User_Profile || {};
        if (userProfile?.Mobile_Phone_Number || userProfile?.Telephone_Number || userProfile?.Phone_Number) {
            const raw = userProfile.Mobile_Phone_Number || userProfile.Telephone_Number || userProfile.Phone_Number;
            const sanitized = this.sanitizePhone(raw);
            if (sanitized) {
                contacts.push({
                    phoneNumber: sanitized.cleanNumber,
                    rawPhone: sanitized.rawPhone,
                    phoneType: sanitized.phoneType,
                    sourceInstitution: 'Experian User Profile',
                    reportedDate: '',
                    bureau: 'EXPERIAN'
                });
            }
        }
        if (userProfile?.Address || userProfile?.Address_Line1) {
            const street = this.cleanText(userProfile.Address || userProfile.Address_Line1);
            const city = this.cleanText(userProfile.City || '');
            const state = this.cleanText(userProfile.State || '');
            const pin = this.cleanText(userProfile.Pin_Code || userProfile.Postal_Code || '');
            const sanitizedAddr = this.sanitizeAddress(street, city, state, pin, 'RESIDENCE');
            if (sanitizedAddr) {
                addresses.push({
                    ...sanitizedAddr,
                    sourceInstitution: 'Experian User Profile',
                    reportedDate: '',
                    bureau: 'EXPERIAN'
                });
            }
        }
        // 2. Current Application Demographics
        const currApp = profileResp?.Current_Application?.Current_Application_Details;
        if (currApp) {
            const currPhone = currApp?.Current_Applicant_Details?.Mobile_Phone_Number;
            if (currPhone) {
                const sanitized = this.sanitizePhone(currPhone);
                if (sanitized) {
                    contacts.push({
                        phoneNumber: sanitized.cleanNumber,
                        rawPhone: sanitized.rawPhone,
                        phoneType: sanitized.phoneType,
                        sourceInstitution: 'Experian Current Application',
                        reportedDate: '',
                        bureau: 'EXPERIAN'
                    });
                }
            }
            const currAddr = currApp?.Current_Applicant_Address_Details;
            if (currAddr) {
                const street = [
                    currAddr.Flat_No_Plot_No_House_No,
                    currAddr.Bldg_Name_Society_Name,
                    currAddr.Road_No_Name_Area_Locality
                ].filter(Boolean).join(', ');
                const sanitizedAddr = this.sanitizeAddress(street, currAddr.City, currAddr.State, currAddr.PIN_Code, 'CURRENT');
                if (sanitizedAddr) {
                    addresses.push({
                        ...sanitizedAddr,
                        sourceInstitution: 'Experian Current Application',
                        reportedDate: '',
                        bureau: 'EXPERIAN'
                    });
                }
            }
        }
        // 3. CAIS Account Details (Tradelines past reported contacts and addresses!)
        const rawAccounts = this.ensureArray(profileResp?.CAIS_Account?.CAIS_Account_DETAILS);
        for (const acc of rawAccounts) {
            const lender = this.cleanText(acc?.Subscriber_Name || acc?.Subscriber || acc?.bank || 'Experian Member Bank');
            const dateReported = this.cleanText(acc?.Date_Reported || acc?.Open_Date || '');
            // Check CAIS Phone details
            const phoneDetails = this.ensureArray(acc?.CAIS_Holder_Phone_Details);
            for (const ph of phoneDetails) {
                const phRaw = ph?.Telephone_Number_Applicant_1st || ph?.Mobile_Phone_Number || ph?.Telephone_Number || ph;
                const sanitized = this.sanitizePhone(phRaw);
                if (sanitized) {
                    contacts.push({
                        phoneNumber: sanitized.cleanNumber,
                        rawPhone: sanitized.rawPhone,
                        phoneType: sanitized.phoneType,
                        sourceInstitution: lender,
                        reportedDate: dateReported,
                        bureau: 'EXPERIAN'
                    });
                }
            }
            // Check CAIS Address details
            const addrDetails = this.ensureArray(acc?.CAIS_Holder_Address_Details);
            for (const ad of addrDetails) {
                const street = [
                    ad?.First_Line_Of_Address_applicant,
                    ad?.Second_Line_Of_Address_applicant,
                    ad?.Third_Line_Of_Address_applicant
                ].filter(Boolean).join(', ');
                const city = this.cleanText(ad?.City_town_district_applicant || '');
                const state = this.cleanText(ad?.State_Province_code_applicant || '');
                const pin = this.cleanText(ad?.PIN_Code_applicant || '');
                const type = this.cleanText(ad?.Address_Type || 'RESIDENCE');
                const sanitizedAddr = this.sanitizeAddress(street, city, state, pin, type);
                if (sanitizedAddr) {
                    addresses.push({
                        ...sanitizedAddr,
                        sourceInstitution: lender,
                        reportedDate: dateReported,
                        bureau: 'EXPERIAN'
                    });
                }
            }
        }
        // 4. CAPS Inquiries details
        const rawCaps = this.ensureArray(profileResp?.CAPS?.CAPS_Detail);
        for (const cap of rawCaps) {
            const lender = this.cleanText(cap?.Subscriber_Name || cap?.Subscriber || '');
            const capDate = this.cleanText(cap?.Date_Of_Request || '');
            const capPhone = cap?.Mobile_Phone_Number || cap?.Telephone_Number;
            if (capPhone) {
                const sanitized = this.sanitizePhone(capPhone);
                if (sanitized) {
                    contacts.push({
                        phoneNumber: sanitized.cleanNumber,
                        rawPhone: sanitized.rawPhone,
                        phoneType: sanitized.phoneType,
                        sourceInstitution: lender || 'Experian Inquiry',
                        reportedDate: capDate,
                        bureau: 'EXPERIAN'
                    });
                }
            }
        }
        return { contacts, addresses };
    }
    /**
     * Auto-detect Bureau from JSON payload structure
     */
    static detectBureauType(rawJson, hintBureau) {
        if (hintBureau) {
            const hb = hintBureau.toUpperCase();
            if (hb.includes('CIBIL') || hb.includes('TRANSUNION'))
                return 'CIBIL';
            if (hb.includes('CRIF'))
                return 'CRIF';
            if (hb.includes('EXPERIAN'))
                return 'EXPERIAN';
        }
        if (!rawJson)
            return 'CIBIL';
        let jsonStr = '';
        if (typeof rawJson === 'string') {
            jsonStr = rawJson;
        }
        else {
            jsonStr = JSON.stringify(rawJson);
        }
        if (jsonStr.includes('TrueLinkCreditReport') || jsonStr.includes('CIBIL') || jsonStr.includes('GetCustomerAssets')) {
            return 'CIBIL';
        }
        if (jsonStr.includes('INDV-REPORT') || jsonStr.includes('High Mark') || jsonStr.includes('CRIF')) {
            return 'CRIF';
        }
        if (jsonStr.includes('INProfileResponse') || jsonStr.includes('CAIS_Account') || jsonStr.includes('EXPERIAN')) {
            return 'EXPERIAN';
        }
        return 'CIBIL';
    }
    /**
     * Main Engine Entry Point:
     * Extracts, deduplicates, sanitizes, and stores contact numbers and addresses for a user/lead
     */
    static async extractAndStore(params) {
        const rawData = params.rawData;
        if (!rawData) {
            return {
                bureau: 'CIBIL',
                contacts: [],
                addresses: [],
                contactsStored: 0,
                contactsUpdated: 0,
                addressesStored: 0,
                addressesUpdated: 0
            };
        }
        const pool = db_1.default;
        const bureau = this.detectBureauType(rawData, params.bureau);
        // Resolve effective user_id and lead_id
        let cleanUserId = null;
        let cleanLeadId = null;
        if (params.userId) {
            const uIdNum = parseInt(String(params.userId).replace(/\D/g, ''), 10);
            if (!isNaN(uIdNum) && uIdNum > 0)
                cleanUserId = uIdNum;
        }
        if (params.leadId) {
            const lIdNum = parseInt(String(params.leadId).replace(/\D/g, ''), 10);
            if (!isNaN(lIdNum) && lIdNum > 0)
                cleanLeadId = lIdNum;
        }
        // Bidirectional ID cross-resolution
        try {
            if (cleanLeadId && !cleanUserId) {
                const [leadRows] = await pool.query('SELECT user_id FROM leads WHERE id = ? LIMIT 1', [cleanLeadId]);
                if (leadRows && leadRows.length > 0 && leadRows[0].user_id) {
                    cleanUserId = Number(leadRows[0].user_id);
                }
            }
            else if (cleanUserId && !cleanLeadId) {
                const [leadRows] = await pool.query('SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [cleanUserId]);
                if (leadRows && leadRows.length > 0 && leadRows[0].id) {
                    cleanLeadId = Number(leadRows[0].id);
                }
            }
        }
        catch (_) { }
        // Extract raw entities according to bureau
        let extracted;
        if (bureau === 'CRIF') {
            extracted = this.extractFromCrif(rawData);
        }
        else if (bureau === 'EXPERIAN') {
            extracted = this.extractFromExperian(rawData);
        }
        else {
            extracted = this.extractFromCibil(rawData);
        }
        // Step A: In-memory Deduplication
        const uniqueContactsMap = new Map();
        for (const c of extracted.contacts) {
            const existing = uniqueContactsMap.get(c.phoneNumber);
            if (!existing) {
                uniqueContactsMap.set(c.phoneNumber, c);
            }
            else {
                // Retain newer reported date or richer source institution
                if (c.reportedDate && (!existing.reportedDate || c.reportedDate > existing.reportedDate)) {
                    existing.reportedDate = c.reportedDate;
                }
                if (c.sourceInstitution && !existing.sourceInstitution?.includes(c.sourceInstitution)) {
                    existing.sourceInstitution = `${existing.sourceInstitution}, ${c.sourceInstitution}`.slice(0, 255);
                }
            }
        }
        const uniqueAddressesMap = new Map();
        for (const a of extracted.addresses) {
            const key = a.addressHash;
            const existing = uniqueAddressesMap.get(key);
            if (!existing) {
                uniqueAddressesMap.set(key, a);
            }
            else {
                if (a.reportedDate && (!existing.reportedDate || a.reportedDate > existing.reportedDate)) {
                    existing.reportedDate = a.reportedDate;
                }
                if (a.sourceInstitution && !existing.sourceInstitution?.includes(a.sourceInstitution)) {
                    existing.sourceInstitution = `${existing.sourceInstitution}, ${a.sourceInstitution}`.slice(0, 255);
                }
            }
        }
        const dedupedContacts = Array.from(uniqueContactsMap.values());
        const dedupedAddresses = Array.from(uniqueAddressesMap.values());
        let contactsStored = 0;
        let contactsUpdated = 0;
        let addressesStored = 0;
        let addressesUpdated = 0;
        // Step B: Persist Contacts to DB with intelligent deduplication
        for (const contact of dedupedContacts) {
            try {
                let existingRow = null;
                if (cleanUserId && cleanLeadId) {
                    const [rows] = await pool.query('SELECT id, source_institution, reported_date FROM bureau_contacts WHERE (user_id = ? OR (lead_id = ? AND (user_id IS NULL OR user_id = 0))) AND phone_number = ? LIMIT 1', [cleanUserId, cleanLeadId, contact.phoneNumber]);
                    if (rows && rows.length > 0)
                        existingRow = rows[0];
                }
                else if (cleanUserId) {
                    const [rows] = await pool.query('SELECT id, source_institution, reported_date FROM bureau_contacts WHERE user_id = ? AND phone_number = ? LIMIT 1', [cleanUserId, contact.phoneNumber]);
                    if (rows && rows.length > 0)
                        existingRow = rows[0];
                }
                else if (cleanLeadId) {
                    const [rows] = await pool.query('SELECT id, source_institution, reported_date FROM bureau_contacts WHERE lead_id = ? AND phone_number = ? LIMIT 1', [cleanLeadId, contact.phoneNumber]);
                    if (rows && rows.length > 0)
                        existingRow = rows[0];
                }
                if (existingRow) {
                    // Update existing with merged source institutions and latest reported date
                    let updatedInstitution = existingRow.source_institution || contact.sourceInstitution || null;
                    if (contact.sourceInstitution && existingRow.source_institution && !existingRow.source_institution.includes(contact.sourceInstitution)) {
                        updatedInstitution = `${existingRow.source_institution}, ${contact.sourceInstitution}`.slice(0, 255);
                    }
                    let updatedDate = existingRow.reported_date || contact.reportedDate || null;
                    if (contact.reportedDate && (!existingRow.reported_date || contact.reportedDate > existingRow.reported_date)) {
                        updatedDate = contact.reportedDate;
                    }
                    await pool.query(`UPDATE bureau_contacts 
             SET user_id = COALESCE(?, user_id),
                 lead_id = COALESCE(?, lead_id),
                 phone_type = COALESCE(?, phone_type),
                 source_institution = ?,
                 reported_date = ?,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`, [cleanUserId, cleanLeadId, contact.phoneType, updatedInstitution, updatedDate, existingRow.id]);
                    contactsUpdated++;
                }
                else {
                    // Insert new contact record
                    await pool.query(`INSERT INTO bureau_contacts (
              user_id, lead_id, bureau, phone_number, raw_phone,
              phone_type, source_institution, reported_date
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
                        cleanUserId,
                        cleanLeadId,
                        bureau,
                        contact.phoneNumber,
                        contact.rawPhone || contact.phoneNumber,
                        contact.phoneType || 'MOBILE',
                        contact.sourceInstitution || null,
                        contact.reportedDate || null
                    ]);
                    contactsStored++;
                }
            }
            catch (cErr) {
                console.warn(`[BureauDataExtractor] Contact persistence notice for ${contact.phoneNumber}:`, cErr?.message);
            }
        }
        // Step C: Persist Addresses to DB with intelligent deduplication
        for (const address of dedupedAddresses) {
            try {
                let existingRow = null;
                if (cleanUserId && cleanLeadId) {
                    const [rows] = await pool.query('SELECT id, source_institution, reported_date FROM bureau_addresses WHERE (user_id = ? OR (lead_id = ? AND (user_id IS NULL OR user_id = 0))) AND address_hash = ? LIMIT 1', [cleanUserId, cleanLeadId, address.addressHash]);
                    if (rows && rows.length > 0)
                        existingRow = rows[0];
                }
                else if (cleanUserId) {
                    const [rows] = await pool.query('SELECT id, source_institution, reported_date FROM bureau_addresses WHERE user_id = ? AND address_hash = ? LIMIT 1', [cleanUserId, address.addressHash]);
                    if (rows && rows.length > 0)
                        existingRow = rows[0];
                }
                else if (cleanLeadId) {
                    const [rows] = await pool.query('SELECT id, source_institution, reported_date FROM bureau_addresses WHERE lead_id = ? AND address_hash = ? LIMIT 1', [cleanLeadId, address.addressHash]);
                    if (rows && rows.length > 0)
                        existingRow = rows[0];
                }
                if (existingRow) {
                    let updatedInstitution = existingRow.source_institution || address.sourceInstitution || null;
                    if (address.sourceInstitution && existingRow.source_institution && !existingRow.source_institution.includes(address.sourceInstitution)) {
                        updatedInstitution = `${existingRow.source_institution}, ${address.sourceInstitution}`.slice(0, 255);
                    }
                    let updatedDate = existingRow.reported_date || address.reportedDate || null;
                    if (address.reportedDate && (!existingRow.reported_date || address.reportedDate > existingRow.reported_date)) {
                        updatedDate = address.reportedDate;
                    }
                    await pool.query(`UPDATE bureau_addresses 
             SET user_id = COALESCE(?, user_id),
                 lead_id = COALESCE(?, lead_id),
                 category = COALESCE(?, category),
                 city = COALESCE(?, city),
                 state = COALESCE(?, state),
                 pincode = COALESCE(?, pincode),
                 source_institution = ?,
                 reported_date = ?,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`, [
                        cleanUserId,
                        cleanLeadId,
                        address.category,
                        address.city || null,
                        address.state || null,
                        address.pincode || null,
                        updatedInstitution,
                        updatedDate,
                        existingRow.id
                    ]);
                    addressesUpdated++;
                }
                else {
                    await pool.query(`INSERT INTO bureau_addresses (
              user_id, lead_id, bureau, address_line, normalized_address,
              address_hash, category, city, state, pincode,
              source_institution, reported_date
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                        cleanUserId,
                        cleanLeadId,
                        bureau,
                        address.addressLine,
                        address.normalizedAddress,
                        address.addressHash,
                        address.category || 'RESIDENCE',
                        address.city || null,
                        address.state || null,
                        address.pincode || null,
                        address.sourceInstitution || null,
                        address.reportedDate || null
                    ]);
                    addressesStored++;
                }
            }
            catch (aErr) {
                console.warn(`[BureauDataExtractor] Address persistence notice:`, aErr?.message);
            }
        }
        console.log(`[BureauDataExtractor] Processed ${bureau} report for User ${cleanUserId || 'N/A'} / Lead ${cleanLeadId || 'N/A'}: Contacts: ${contactsStored} stored, ${contactsUpdated} updated. Addresses: ${addressesStored} stored, ${addressesUpdated} updated.`);
        return {
            bureau,
            contacts: dedupedContacts,
            addresses: dedupedAddresses,
            contactsStored,
            contactsUpdated,
            addressesStored,
            addressesUpdated
        };
    }
    /**
     * Fetch all stored bureau contacts for a given user / lead (strictly scoped)
     */
    static async getBureauContacts(target) {
        const pool = db_1.default;
        let whereSql = '';
        let params = [];
        if (target && typeof target === 'object') {
            const parts = (0, creditReportHelper_1.buildStrictCrdQueryParts)({ userId: target.userId, leadId: target.leadId });
            if (!parts)
                return [];
            whereSql = parts.whereSql;
            params = parts.whereParams;
        }
        else {
            const cleanId = (0, creditReportHelper_1.toPositiveInt)(target) || (0, creditReportHelper_1.extractNumericLeadId)(target);
            if (!cleanId)
                return [];
            whereSql = 'user_id = ? OR (lead_id = ? AND (user_id IS NULL OR user_id = 0))';
            params = [cleanId, cleanId];
        }
        try {
            const [rows] = await pool.query(`SELECT id, user_id, lead_id, bureau, phone_number, raw_phone, phone_type, source_institution, reported_date, created_at, updated_at
         FROM bureau_contacts
         WHERE ${whereSql}
         ORDER BY reported_date DESC, id DESC`, params);
            return rows || [];
        }
        catch (err) {
            console.warn('[BureauDataExtractor] getBureauContacts error:', err?.message);
            return [];
        }
    }
    /**
     * Fetch all stored bureau addresses for a given user / lead (strictly scoped)
     */
    static async getBureauAddresses(target) {
        const pool = db_1.default;
        let whereSql = '';
        let params = [];
        if (target && typeof target === 'object') {
            const parts = (0, creditReportHelper_1.buildStrictCrdQueryParts)({ userId: target.userId, leadId: target.leadId });
            if (!parts)
                return [];
            whereSql = parts.whereSql;
            params = parts.whereParams;
        }
        else {
            const cleanId = (0, creditReportHelper_1.toPositiveInt)(target) || (0, creditReportHelper_1.extractNumericLeadId)(target);
            if (!cleanId)
                return [];
            whereSql = 'user_id = ? OR (lead_id = ? AND (user_id IS NULL OR user_id = 0))';
            params = [cleanId, cleanId];
        }
        try {
            const [rows] = await pool.query(`SELECT id, user_id, lead_id, bureau, address_line, category, city, state, pincode, source_institution, reported_date, created_at, updated_at
         FROM bureau_addresses
         WHERE ${whereSql}
         ORDER BY reported_date DESC, id DESC`, params);
            return rows || [];
        }
        catch (err) {
            console.warn('[BureauDataExtractor] getBureauAddresses error:', err?.message);
            return [];
        }
    }
}
exports.BureauDataExtractor = BureauDataExtractor;
// Common dummy or invalid phone numbers to exclude
BureauDataExtractor.INVALID_PHONE_PATTERNS = [
    /^0+$/,
    /^1+$/,
    /^9+$/,
    /^([0-9])\1{9}$/, // All 10 digits identical (e.g. 0000000000, 9999999999)
    /^1234567890$/,
    /^0123456789$/,
    /^9876543210$/
];
// Common dummy or placeholder addresses to exclude
BureauDataExtractor.INVALID_ADDRESS_WORDS = [
    'NOT AVAILABLE',
    'NOT REPORTED',
    'NOT PROVIDED',
    'UNKNOWN',
    'NO ADDRESS',
    'TEST ADDRESS',
    'DUMMY',
    'N/A',
    'NA',
    'NULL',
    'NONE'
];
exports.default = BureauDataExtractor;
