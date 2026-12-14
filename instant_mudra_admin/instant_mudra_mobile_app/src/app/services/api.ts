/**
 * Centralized API service for Instant Mudra Mobile App
 * Connects to Instant Mudra Admin Backend via VITE_API_URL.
 */

import { Capacitor } from '@capacitor/core';

const getAdminApiBase = (): string => {
  const envUrl = (import.meta as any).env?.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    if (Capacitor.isNativePlatform()) {
      return '';
    }
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5000';
    }
    return window.location.origin;
  }
  return '';
};

const getAuthCandidateUrls = (): string[] => {
  const base = getAdminApiBase();
  if (base) {
    return [`${base}/api`, base];
  }
  return ['/api'];
};

export const ADMIN_API_BASE = getAdminApiBase();

/**
 * Robust fetch helper across candidate auth servers
 */
async function authApiFetch(endpoint: string, body: Record<string, any>): Promise<any> {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const candidates = getAuthCandidateUrls();
  let lastError: Error | null = null;

  for (const base of candidates) {
    try {
      const url = `${base}${cleanEndpoint}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(body)
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        return { ok: res.ok, status: res.status, data };
      }

      const text = await res.text();
      try {
        const data = JSON.parse(text);
        return { ok: res.ok, status: res.status, data };
      } catch {
        continue;
      }
    } catch (err: any) {
      lastError = err;
    }
  }

  throw lastError || new Error(`Failed to connect to authentication server for ${cleanEndpoint}`);
}

export const mobileApiService = {
  /**
   * Request OTP to mobile and registered email
   */
  async sendOtp(mobileOrEmail: string): Promise<{ success: boolean; message: string; email?: string; mobile?: string }> {
    const input = mobileOrEmail.trim();
    const isEmail = input.includes('@');

    const payload: any = { isLogin: true };
    if (isEmail) {
      payload.email = input;
      payload.authMethod = 'email';
    } else {
      payload.mobile = input.replace(/\D/g, '').slice(-10);
      payload.authMethod = 'mobile';
    }

    const res = await authApiFetch('/auth/send-otp', payload);
    const data = res.data;

    if (res.ok && data.status === 'success') {
      return {
        success: true,
        message: data.message || `OTP sent to ${isEmail ? data.email : `+91 ${data.mobile}`}`,
        email: data.email,
        mobile: data.mobile
      };
    }

    return {
      success: false,
      message: data.message || 'Unable to send OTP. Please check the mobile number.'
    };
  },

  /**
   * Verify OTP & receive authentic JWT token
   */
  async verifyOtp(mobileOrEmail: string, otp: string): Promise<{ success: boolean; token?: string; customer?: any; message: string }> {
    const input = mobileOrEmail.trim();
    const isEmail = input.includes('@');

    const payload: any = {
      otp: otp.trim(),
      isLogin: true
    };
    if (isEmail) {
      payload.email = input;
    } else {
      payload.mobile = input.replace(/\D/g, '').slice(-10);
    }

    const res = await authApiFetch('/auth/verify-otp', payload);
    const data = res.data;

    if (res.ok && data.status === 'success' && data.token) {
      return {
        success: true,
        token: data.token,
        customer: data.customer,
        message: data.message || 'OTP verified successfully'
      };
    }

    return {
      success: false,
      message: data.message || 'Invalid or expired OTP. Please try again.'
    };
  },

  /**
   * Fetch customer profile & live loan records from Admin Backend
   */
  async fetchCustomerProfile(customerId: string | number, token: string): Promise<any> {
    const cleanId = String(customerId).replace(/^CUST-/i, '');
    const url = `${ADMIN_API_BASE}/customers/${cleanId}/360`;

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });

    if (!res.ok) {
      const errText = await res.text();
      let msg = 'Failed to load borrower profile';
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.message || msg;
      } catch { }
      throw new Error(msg);
    }

    const data = await res.json();
    return data.profile || data;
  },

  /**
   * Sync and save user contacts to database
   * Strictly isolated per user_id in user_contacts table.
   */
  async syncUserContacts(userId: number | string, userMobile: string, contacts: any[]): Promise<any> {
    try {
      const cleanId = Number(String(userId).replace(/\D/g, '')) || userId;
      const payload = {
        userId: cleanId,
        userMobile,
        contacts,
        deviceInfo: navigator?.userAgent || 'FriendlySalary Mobile App'
      };

      const res = await authApiFetch('/auth/save-contacts', payload);
      return res.data;
    } catch (err) {
      console.warn('[FriendlySalary Contacts Sync Notice]:', err);
      return { success: false, error: err };
    }
  },

  /**
   * Strict Sanctioned Loan Check:
   * Verify whether the applicant has any loan sanctioned/disbursed/closed.
   */
  checkSanctionEligibility(profile: any): { isEligible: boolean; reason?: string } {
    if (!profile) {
      return { isEligible: false, reason: 'Profile data could not be retrieved from server.' };
    }

    const loansList: any[] = Array.isArray(profile.loansList) ? profile.loansList : [];
    const loanSummary = profile.loanSummary || {};
    const leads: any[] = Array.isArray(profile.applicationsList)
      ? profile.applicationsList
      : (Array.isArray(profile.leads) ? profile.leads : []);

    // 1. Check if user already has an active or closed loan entry
    if (loansList.length > 0) {
      return { isEligible: true };
    }

    // 2. Check total sanctioned from summary
    if (Number(loanSummary.totalSanctioned || 0) > 0 || Number(loanSummary.totalLoansCount || 0) > 0) {
      return { isEligible: true };
    }

    // 3. Check if any lead is in sanctioned / mandate / agreement / accounts stages
    const sanctionedStages = [
      'SANCTION_SENT',
      'SANCTION_PENDING',
      'SANCTION_GENERATED',
      'SANCTION_APPROVED',
      'SANCTION_ACCEPTED',
      'SANCTION_CONFIRMED',
      'AGREEMENT_PENDING',
      'AGREEMENT_SENT',
      'AGREEMENT_SIGNED',
      'AGREEMENT_ACCEPTED',
      'ENACH_PENDING',
      'ENACH_ACTIVE',
      'READY_FOR_DISBURSEMENT',
      'READY_TO_DISBURSE',
      'SENT_TO_ACCOUNTS',
      'DISBURSED',
      'ACTIVE',
      'COMPLETED',
      'CLOSED'
    ];

    const hasSanctionedLead = leads.some((ld: any) => {
      const st = String(ld.status || '').toUpperCase();
      const stage = String(ld.lifecycleStage || ld.current_stage || '').toUpperCase();
      return sanctionedStages.includes(st) || ['CREDIT', 'ACCOUNTANT', 'ACCOUNTS', 'DISBURSED', 'CLOSED'].includes(stage);
    });

    if (hasSanctionedLead) {
      return { isEligible: true };
    }

    return {
      isEligible: false,
      reason: 'Login Restricted: Your loan application has not been sanctioned yet. Only borrowers with a sanctioned loan can log in to the FriendlySalary App.'
    };
  },

  /**
   * Filter and format ONLY sanctioned loans (Active/New and Closed/Old)
   */
  extractSanctionedLoans(profile: any) {
    const rawLoans: any[] = Array.isArray(profile?.loansList) ? profile.loansList : [];
    const leads: any[] = Array.isArray(profile?.applicationsList)
      ? profile.applicationsList
      : (Array.isArray(profile?.leads) ? profile.leads : []);
    const latestLead = leads[leads.length - 1] || leads[0] || null;

    // Map all verified loans from loansList
    const mapped = rawLoans.map((l: any, idx: number) => {
      const isClosed = ['CLOSED', 'COMPLETED', 'Closed', 'Completed'].includes(l.status);
      return {
        id: l.id || `LN-${idx + 1}`,
        leadId: l.leadId || l.lead_id || (l.dbId ? `LEAD-${l.dbId}` : undefined),
        leadNumber: l.leadNumber || profile.leadNumber || (latestLead?.leadNumber) || 'FL-LOAN',
        product: l.product || 'Personal Loan',
        principal: Number(l.principal || l.disbursed || 0),
        disbursed: Number(l.disbursed || l.principal || 0),
        totalPayable: Number(l.totalPayable || (l.principal ? l.principal * 1.08 : 0)),
        outstanding: isClosed ? 0 : Number(l.outstanding ?? l.totalPayable ?? 0),
        interestRate: l.rate || '1.0% / day',
        dailyInterest: Number(l.interestAmount || 0),
        processingFee: Number(l.processingFee || 0),
        gst: Number(l.gst || 0),
        tenure: l.tenure || '30 Days',
        disbursedOn: l.disbursedOn || l.createdAt || 'Recent',
        dueDate: l.dueDate || '—',
        status: isClosed ? 'CLOSED' : 'ACTIVE',
        rawLeadStatus: l.status || '',
        isClosed,
        cycleTag: l.cycleTag || (l.isReloan ? 'Reloan' : 'Cycle 1 (Fresh Loan)')
      };
    });

    // Check if applicationsList has an active or sanctioned lead
    const sLead = leads.find((ld: any) => {
      const st = String(ld.status || '').toUpperCase();
      return [
        'SANCTION_SENT', 'SANCTION_PENDING', 'SANCTION_GENERATED',
        'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'SANCTION_CONFIRMED',
        'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_SIGNED', 'AGREEMENT_ACCEPTED',
        'ENACH_ACTIVE', 'DISBURSED', 'ACTIVE'
      ].includes(st);
    });

    if (sLead) {
      const pAmt = Number(sLead.sanctionLimit || sLead.approvedAmount || sLead.amount || sLead.requestedAmount || 0);
      const isLeadClosed = ['CLOSED', 'COMPLETED'].includes(String(sLead.status || '').toUpperCase());
      const rawSLeadStatus = String(sLead.status || '').toUpperCase();
      let normalizedLeadStatus = sLead.status || 'SANCTION_SENT';
      if (rawSLeadStatus === 'SANCTION_APPROVED' || rawSLeadStatus === 'SANCTION_ACCEPTED') {
        normalizedLeadStatus = 'SANCTION_ACCEPTED';
      } else if (rawSLeadStatus === 'AGREEMENT_APPROVED' || rawSLeadStatus === 'AGREEMENT_ACCEPTED' || rawSLeadStatus === 'AGREEMENT_SIGNED') {
        normalizedLeadStatus = 'AGREEMENT_ACCEPTED';
      }

      const leadObj = {
        id: sLead.loanId || sLead.leadNumber || `LN-${sLead.id}`,
        leadId: sLead.leadDbId || sLead.id,
        leadNumber: sLead.leadNumber || `FL-LEAD-${sLead.id}`,
        product: sLead.purpose || 'Personal Loan',
        principal: pAmt,
        disbursed: pAmt,
        totalPayable: pAmt,
        outstanding: isLeadClosed ? 0 : pAmt,
        interestRate: sLead.rate || '1.0% / day',
        dailyInterest: 0,
        processingFee: 0,
        gst: 0,
        tenure: sLead.tenure || '30 Days',
        disbursedOn: sLead.appliedAt || 'Recent',
        dueDate: sLead.dueDate || '—',
        status: normalizedLeadStatus,
        rawLeadStatus: normalizedLeadStatus,
        isClosed: isLeadClosed,
        cycleTag: sLead.cycleTag || (normalizedLeadStatus === 'SANCTION_ACCEPTED' ? 'Sanction Accepted' : (normalizedLeadStatus === 'AGREEMENT_ACCEPTED' ? 'Agreement Accepted' : 'Sanctioned'))
      };

      if (!isLeadClosed) {
        const activeIdx = mapped.findIndex(m => !m.isClosed);
        if (activeIdx >= 0) {
          mapped[activeIdx] = { ...mapped[activeIdx], ...leadObj, status: normalizedLeadStatus };
        } else {
          mapped.unshift(leadObj);
        }
      }
    }

    const activeLoan = mapped.find(l => !l.isClosed) || null;
    const pastLoans = mapped.filter(l => l.isClosed);

    // Extract Sanction Letter and Loan Agreement documents
    const docs = Array.isArray(profile?.documents) ? profile.documents : [];
    const customerId = profile?.dbId || (typeof profile?.id === 'number' ? profile.id : 1);

    const buildDocUrl = (rawFileName: string): string => {
      const clean = (rawFileName || '')
        .split('?')[0]
        .split('#')[0]
        .replace(/^https?:\/\/[^/]+/i, '')
        .replace(/^\/+customer_documents\/+/i, '')
        .replace(/^customer_documents\/+/i, '')
        .replace(/^\/+documents\/file\/+/i, '')
        .replace(/^\/+documents\/stream\/+/i, '')
        .replace(/^\/+/, '');
      return `${ADMIN_API_BASE}/documents/file/${clean}?key=FriendlySalarySecureClientKey2026_LiveVault!`;
    };

    let sanctionLetter = docs.find((d: any) =>
      (d.name && d.name.toLowerCase().includes('sanction')) ||
      (d.docType && d.docType.toLowerCase().includes('sanction')) ||
      (d.fileName && d.fileName.toLowerCase().includes('sanction'))
    );

    let loanAgreement = docs.find((d: any) =>
      (d.name && d.name.toLowerCase().includes('agreement')) ||
      (d.docType && d.docType.toLowerCase().includes('agreement')) ||
      (d.fileName && d.fileName.toLowerCase().includes('agreement'))
    );

    const defaultSanctionFile = `${customerId}_sanction_letter_accepted.pdf`;
    const defaultAgreementFile = `${customerId}_signed_loan_agreement.pdf`;

    if (sanctionLetter) {
      sanctionLetter = {
        ...sanctionLetter,
        fileName: sanctionLetter.fileName || defaultSanctionFile,
        url: buildDocUrl(sanctionLetter.fileName || defaultSanctionFile),
        downloadUrl: buildDocUrl(sanctionLetter.fileName || defaultSanctionFile),
      };
    } else {
      sanctionLetter = {
        id: `sanction-${customerId}`,
        name: 'Sanction Letter',
        docType: 'Sanction Letter',
        fileName: defaultSanctionFile,
        url: buildDocUrl(defaultSanctionFile),
        downloadUrl: buildDocUrl(defaultSanctionFile),
        uploadedAt: 'Active',
        fileFormat: 'PDF'
      };
    }

    if (loanAgreement) {
      loanAgreement = {
        ...loanAgreement,
        fileName: loanAgreement.fileName || defaultAgreementFile,
        url: buildDocUrl(loanAgreement.fileName || defaultAgreementFile),
        downloadUrl: buildDocUrl(loanAgreement.fileName || defaultAgreementFile),
      };
    } else {
      loanAgreement = {
        id: `agreement-${customerId}`,
        name: 'Loan Agreement Contract',
        docType: 'Signed Loan Agreement',
        fileName: defaultAgreementFile,
        url: buildDocUrl(defaultAgreementFile),
        downloadUrl: buildDocUrl(defaultAgreementFile),
        uploadedAt: 'Active',
        fileFormat: 'PDF'
      };
    }

    return {
      activeLoan,
      pastLoans,
      hasAnyLoan: mapped.length > 0,
      sanctionLetter,
      loanAgreement
    };
  },

  /**
   * Fetch Document as a secure authenticated Blob for 100% in-app rendering
   * Prevents redirects to external broken web domains.
   */
  async fetchDocumentBlob(urlOrFilename: string, token: string): Promise<{ success: boolean; blobUrl?: string; blob?: Blob; arrayBuffer?: ArrayBuffer; error?: string }> {
    try {
      // Strip any external domain, query strings, and path prefixes to get clean filename
      const cleanName = (urlOrFilename || '')
        .split('?')[0]
        .split('#')[0]
        .replace(/^https?:\/\/[^/]+/i, '')
        .replace(/^\/+customer_documents\/+/i, '')
        .replace(/^customer_documents\/+/i, '')
        .replace(/^\/+documents\/file\/+/i, '')
        .replace(/^\/+documents\/stream\/+/i, '')
        .replace(/^\/+/, '');

      const candidateUrls = [
        `${ADMIN_API_BASE}/documents/file/${cleanName}`,
        `${ADMIN_API_BASE}/documents/stream/${cleanName}`,
        `${ADMIN_API_BASE}/api/documents/file/${cleanName}`
      ];

      const headers: Record<string, string> = {
        'Accept': 'application/pdf, application/octet-stream, */*'
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      for (const url of candidateUrls) {
        try {
          const res = await fetch(url, { method: 'GET', headers });
          if (res.ok) {
            const blob = await res.blob();
            const arrayBuffer = await blob.arrayBuffer();
            const blobUrl = URL.createObjectURL(blob);
            return {
              success: true,
              blob,
              blobUrl,
              arrayBuffer
            };
          }
        } catch {
          // try next candidate
        }
      }

      return {
        success: false,
        error: 'Unable to stream document from vault server'
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error fetching document'
      };
    }
  },

  /**
   * Request OTP to Borrower Email for In-App Document Verification (Sanction or Agreement)
   */
  async sendDocOtp(leadId: string | number, docType: 'sanction' | 'agreement', email?: string, mobile?: string): Promise<{ success: boolean; message: string; email?: string }> {
    const res = await authApiFetch('/auth/send-doc-otp', {
      leadId,
      docType,
      email,
      mobile
    });
    const data = res.data;
    if (res.ok && data.status === 'success') {
      return {
        success: true,
        message: data.message || 'Verification OTP sent to your registered email',
        email: data.email
      };
    }
    return {
      success: false,
      message: data.message || 'Unable to send document verification OTP'
    };
  },

  /**
   * Verify Document OTP entered by Borrower inside FriendlySalary App
   */
  async verifyDocOtp(leadId: string | number, docType: 'sanction' | 'agreement', otp: string, email?: string, mobile?: string): Promise<{ success: boolean; message: string }> {
    const res = await authApiFetch('/auth/verify-doc-otp', {
      leadId,
      docType,
      otp,
      email,
      mobile
    });
    const data = res.data;
    if (res.ok && data.status === 'success' && data.verified) {
      return {
        success: true,
        message: data.message || 'OTP verified successfully'
      };
    }
    return {
      success: false,
      message: data.message || 'Invalid or expired OTP. Please check the code received on email.'
    };
  },

  /**
   * Borrower Accepts Document inside FriendlySalary App
   */
  async acceptDoc(leadId: string | number, docType: 'sanction' | 'agreement'): Promise<{ success: boolean; newStatus?: string; message: string }> {
    const res = await authApiFetch('/auth/accept-doc', {
      leadId,
      docType
    });
    const data = res.data;
    if (res.ok && data.status === 'success') {
      return {
        success: true,
        newStatus: data.newStatus,
        message: data.message || `${docType === 'agreement' ? 'Loan agreement' : 'Sanction letter'} accepted successfully`
      };
    }
    return {
      success: false,
      message: data.message || `Failed to accept ${docType}`
    };
  }
};

export default mobileApiService;
