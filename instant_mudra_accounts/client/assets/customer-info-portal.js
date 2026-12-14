/**
 * ==============================================================================
 * Customer Info & Applicant Intelligence Portal
 * Instant Mudra Accounting CRM
 * ==============================================================================
 */

(function () {
  'use strict';

  function getApiBase() {
    if (typeof window !== "undefined" && window.__INSTANT_MUDRA_API_URL__) return window.__INSTANT_MUDRA_API_URL__;
    if (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) return "http://localhost:5005/api";
    return "https://instant-mudra-6.onrender.com/api";
  }

  const API_BASE = getApiBase();

  function sanitizeDocUrl(rawUrl, fallbackUrl) {
    const val = String(rawUrl || '').trim();
    if (!val) return fallbackUrl || '';
    const isLocalBrowser = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (!isLocalBrowser && /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?/i.test(val)) {
      const originBase = API_BASE.replace(/\/api\/?$/, '');
      return val.replace(/^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?/i, originBase);
    }
    return val;
  }

  async function apiFetch(endpoint, options = {}) {
    const token = (new URLSearchParams(window.location.search)).get('account_token') ||
                  localStorage.getItem('account_token') ||
                  localStorage.getItem('token') ||
                  localStorage.getItem('auth_token') ||
                  sessionStorage.getItem('token') ||
                  sessionStorage.getItem('account_token');
    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    };

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${API_BASE}${cleanEndpoint}`;

    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || data.error || `HTTP ${res.status}: Request failed`);
    }
    return data;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatINR(val) {
    const n = Number(val) || 0;
    return '₹' + n.toLocaleString('en-IN');
  }

  const CustomerInfoPortal = {
    selectedApplicantId: null,
    applicantList: [],
    currentDetails: null,
    isLoading: false,
    searchDebounceTimer: null,

    async init() {
      const checkAndMount = () => {
        const root = document.getElementById('customer-info-portal-root');
        if (root && !root.dataset.initialized) {
          root.dataset.initialized = 'true';
          this.renderMount(root);
          this.loadApplicantList();
        }
      };

      // Immediate check and interval fallback
      checkAndMount();
      setInterval(() => {
        if (!document.hidden) {
          checkAndMount();
        }
      }, 400);

      // Fast-react via MutationObserver
      try {
        const observer = new MutationObserver(() => checkAndMount());
        observer.observe(document.body, { childList: true, subtree: true });
      } catch (e) {}

      // Listen for hash or query navigation
      const urlParams = new URLSearchParams(window.location.search);
      const targetLead = urlParams.get('customer') || urlParams.get('leadId') || urlParams.get('lead');
      if (targetLead) {
        this.selectedApplicantId = targetLead;
      }
    },

    renderMount(container) {
      container.innerHTML = `
        <div class="cip-container">
          <!-- Top Header -->
          <div class="cip-header">
            <div class="cip-title-row">
              <div>
                <h2 class="cip-title">
                  <span>👤</span> <span>Customer Information &amp; Verification</span>
                </h2>
                <p class="cip-subtitle">
                  Applicant personal details, official email domain age verification, employment, and banking profile.
                </p>
              </div>
            </div>
          </div>

          <!-- Search & Selector Card -->
          <div class="cip-search-card">
            <div class="cip-search-flex">
              <div class="cip-search-input-wrapper">
                <span class="cip-search-icon">🔍</span>
                <input 
                  type="text" 
                  id="cip-search-input" 
                  class="cip-search-input" 
                  placeholder="Search applicant by Name, Mobile, PAN, Email, or Lead ID..." 
                />
              </div>

              <div class="cip-select-wrapper">
                <select id="cip-applicant-select" class="cip-applicant-select">
                  <option value="">Loading applicants...</option>
                </select>
              </div>

              <button type="button" id="cip-refresh-btn" class="cip-refresh-btn" title="Refresh applicant data">
                <span>🔄</span> Refresh
              </button>
            </div>
          </div>

          <!-- Main Content Area (Profile & Dossier) -->
          <div id="cip-content-area">
            <div class="cip-loading-state">
              <div class="cip-spinner"></div>
              <p style="font-size: 13px; font-weight: 600; color: #64748b; margin: 0;">Loading customer intelligence dossier...</p>
            </div>
          </div>
        </div>
      `;

      // Bind events
      const searchInput = container.querySelector('#cip-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => {
          clearTimeout(this.searchDebounceTimer);
          const q = e.target.value.trim();
          this.searchDebounceTimer = setTimeout(() => {
            this.loadApplicantList(q);
          }, 300);
        };
      }

      const selectEl = container.querySelector('#cip-applicant-select');
      if (selectEl) {
        selectEl.onchange = (e) => {
          const val = e.target.value;
          if (val) {
            this.selectedApplicantId = val;
            this.loadApplicantDetails(val);
          }
        };
      }

      const refreshBtn = container.querySelector('#cip-refresh-btn');
      if (refreshBtn) {
        refreshBtn.onclick = () => {
          if (this.selectedApplicantId) {
            this.loadApplicantDetails(this.selectedApplicantId);
          } else {
            this.loadApplicantList();
          }
        };
      }
    },

    async loadApplicantList(searchQuery = '') {
      try {
        const query = searchQuery ? `?search=${encodeURIComponent(searchQuery)}` : '';
        const res = await apiFetch(`/customer-info${query}`);
        const list = res.customers || [];
        this.applicantList = list;

        const selectEl = document.getElementById('cip-applicant-select');
        if (!selectEl) return;

        if (list.length === 0) {
          selectEl.innerHTML = '<option value="">No applicants found</option>';
          const contentArea = document.getElementById('cip-content-area');
          if (contentArea) {
            contentArea.innerHTML = `
              <div class="cip-empty-state">
                <span style="font-size: 32px;">🔍</span>
                <h3 style="font-size: 16px; font-weight: 700; color: #0f172a; margin: 0;">No Applicant Found</h3>
                <p style="font-size: 13px; color: #64748b; margin: 0;">Try searching with a different Name, Mobile, PAN, or Lead ID.</p>
              </div>
            `;
          }
          return;
        }

        selectEl.innerHTML = list.map((c) => {
          const leadNo = c.lead_number || `LEAD-${c.lead_id}`;
          const name = c.borrower_name || 'Borrower';
          const mobile = c.mobile ? `(${c.mobile})` : '';
          return `<option value="${c.lead_id || c.user_id}">${escapeHtml(name)} — ${escapeHtml(leadNo)} ${escapeHtml(mobile)}</option>`;
        }).join('');

        // If no applicant currently selected, default to first in list
        if (!this.selectedApplicantId || !list.some(c => String(c.lead_id) === String(this.selectedApplicantId) || String(c.user_id) === String(this.selectedApplicantId))) {
          this.selectedApplicantId = list[0].lead_id || list[0].user_id;
        }

        selectEl.value = this.selectedApplicantId;
        this.loadApplicantDetails(this.selectedApplicantId);
      } catch (err) {
        console.error('[CustomerInfoPortal] Error loading applicant list:', err);
        const contentArea = document.getElementById('cip-content-area');
        if (contentArea) {
          contentArea.innerHTML = `
            <div class="cip-empty-state">
              <span style="font-size: 32px; color: #ef4444;">⚠️</span>
              <h3 style="font-size: 15px; font-weight: 700; color: #ef4444; margin: 0;">Error Loading Applicants</h3>
              <p style="font-size: 13px; color: #64748b; margin: 0;">${escapeHtml(err.message)}</p>
            </div>
          `;
        }
      }
    },

    async loadApplicantDetails(applicantId) {
      const contentArea = document.getElementById('cip-content-area');
      if (!contentArea) return;

      contentArea.innerHTML = `
        <div class="cip-loading-state">
          <div class="cip-spinner"></div>
          <p style="font-size: 13px; font-weight: 600; color: #64748b; margin: 0;">Retrieving full applicant intelligence &amp; domain age...</p>
        </div>
      `;

      try {
        const res = await apiFetch(`/customer-info/${encodeURIComponent(applicantId)}`);
        if (!res || !res.data) throw new Error('Applicant details missing');
        this.currentDetails = res.data;
        this.renderApplicantDossier(res.data, contentArea);
      } catch (err) {
        console.error('[CustomerInfoPortal] Error loading applicant details:', err);
        contentArea.innerHTML = `
          <div class="cip-empty-state">
            <span style="font-size: 32px; color: #ef4444;">⚠️</span>
            <h3 style="font-size: 15px; font-weight: 700; color: #0f172a; margin: 0;">Failed to Load Applicant Dossier</h3>
            <p style="font-size: 13px; color: #64748b; margin: 0;">${escapeHtml(err.message)}</p>
          </div>
        `;
      }
    },

    renderApplicantDossier(d, container) {
      const p = d.personal || {};
      const id = d.identifiers || {};
      const emp = d.employment || {};
      const res = d.residence || {};
      const bnk = d.banking || {};
      const uw = d.loanUnderwriting || {};
      const emails = d.emailIntelligence || {};
      const officialIntel = emails.official?.intelligence || {};
      const personalIntel = emails.personal?.intelligence || {};
      const docs = d.documents || [];
      const refs = d.references || [];
      const audit = d.deviceAndAudit || {};

      const initials = (p.fullName || 'Borrower')
        .split(' ')
        .filter(Boolean)
        .map(w => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'B';

      container.innerHTML = `
        <!-- Top Profile Banner -->
        <div class="cip-profile-banner">
          <div class="cip-profile-left">
            <div class="cip-profile-avatar">
              ${p.selfieUrl ? `<img src="${escapeHtml(p.selfieUrl)}" alt="${escapeHtml(p.fullName)}" onerror="this.onerror=null; this.parentElement.innerText='${initials}'" />` : initials}
            </div>
            <div>
              <h3 class="cip-profile-name">
                <span>${escapeHtml(p.fullName || 'Borrower')}</span>
                <span class="cip-badge cip-badge-green">${escapeHtml(id.workflowStatus || 'ACTIVE')}</span>
              </h3>
              <div class="cip-profile-meta">
                <span><strong>Lead ID:</strong> ${escapeHtml(id.leadNumber || ('LEAD-' + id.leadId))}</span>
                <span>•</span>
                <span><strong>Phone:</strong> ${escapeHtml(p.mobile || '—')}</span>
                <span>•</span>
                <span><strong>PAN:</strong> ${escapeHtml(p.panNumber || '—')}</span>
                
              </div>
            </div>
          </div>

          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="cip-refresh-btn" onclick="window.switchTab && window.switchTab('disbursal')" style="background: #ffffff; border-color: #ccfbf1; color: #0f766e;">
              <span>⚡</span> Disbursal Tab
            </button>
            <button type="button" class="cip-refresh-btn" onclick="window.switchTab && window.switchTab('statements')" style="background: #ffffff;">
              <span>📄</span> Statement Tab
            </button>
          </div>
        </div>

        <!-- SPECIAL HIGHLIGHT CARD: Email & Domain Age Verification -->
        <div class="cip-email-intel-card">
          <div class="cip-card-header">
            <h4 class="cip-card-title">
              <span>🛡️</span> Email &amp; Domain Age Verification Intelligence
            </h4>
            <span class="cip-badge" style="background: ${officialIntel.riskColor || '#059669'}15; color: ${officialIntel.riskColor || '#059669'}; border: 1px solid ${officialIntel.riskColor || '#059669'}30;">
              ${escapeHtml(officialIntel.riskBadge || 'Domain Checked')}
            </span>
          </div>

          <div class="cip-email-grid">
            <!-- Official / Corporate Email -->
            <div class="cip-email-box cip-email-box-official">
              <div class="cip-email-type-tag">
                <span>Official / Work Email</span>
                <span style="color: #ea580c;">🏢 Employer Domain</span>
              </div>
              <div class="cip-email-address">
                <span>✉️</span> <span>${escapeHtml(p.officialEmail || 'Not Provided')}</span>
              </div>

              ${emails.official?.domain ? `
                <div class="cip-domain-age-banner">
                  <div class="cip-domain-age-headline">
                    <span class="cip-age-label">Domain Age (${escapeHtml(emails.official.domain)})</span>
                    <span class="cip-age-value" style="color: ${officialIntel.riskColor || '#059669'};">
                      ${escapeHtml(officialIntel.domainAge || 'Verified')}
                    </span>
                  </div>

                  <div class="cip-domain-details-list">
                    <div class="cip-detail-item">
                      <span class="cip-detail-item-label">Registered On</span>
                      <span class="cip-detail-item-val">${escapeHtml(officialIntel.registeredOn || 'N/A')}</span>
                    </div>
                    <div class="cip-detail-item">
                      <span class="cip-detail-item-label">Expiry Date</span>
                      <span class="cip-detail-item-val">${escapeHtml(officialIntel.expiresOn || 'N/A')}</span>
                    </div>
                    <div class="cip-detail-item">
                      <span class="cip-detail-item-label">Registrar</span>
                      <span class="cip-detail-item-val" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(officialIntel.registrar || 'ICANN Registrar')}">
                        ${escapeHtml(officialIntel.registrar || 'ICANN Registrar')}
                      </span>
                    </div>
                    <div class="cip-detail-item">
                      <span class="cip-detail-item-label">Domain Status</span>
                      <span class="cip-detail-item-val" style="color: #059669;">● ${escapeHtml(officialIntel.status || 'Active')}</span>
                    </div>
                  </div>
                </div>
              ` : `
                <p style="font-size: 12px; color: #94a3b8; margin: 8px 0 0 0;">No official corporate email address on file.</p>
              `}
            </div>

            <!-- Personal Email -->
            <div class="cip-email-box">
              <div class="cip-email-type-tag">
                <span>Personal Email</span>
                <span style="color: #2563eb;">👤 Primary Contact</span>
              </div>
              <div class="cip-email-address">
                <span>✉️</span> <span>${escapeHtml(p.personalEmail || 'Not Provided')}</span>
              </div>

              ${emails.personal?.domain ? `
                <div class="cip-domain-age-banner">
                  <div class="cip-domain-age-headline">
                    <span class="cip-age-label">Mail Provider (${escapeHtml(emails.personal.domain)})</span>
                    <span class="cip-age-value" style="color: #2563eb; font-size: 14px;">
                      ${escapeHtml(personalIntel.isPublicProvider ? 'Public Webmail' : (personalIntel.domainAge || 'Active'))}
                    </span>
                  </div>

                  <div class="cip-domain-details-list">
                    <div class="cip-detail-item">
                      <span class="cip-detail-item-label">Provider Type</span>
                      <span class="cip-detail-item-val">${personalIntel.isPublicProvider ? 'Consumer Webmail' : 'Private Domain'}</span>
                    </div>
                    <div class="cip-detail-item">
                      <span class="cip-detail-item-label">Domain Age</span>
                      <span class="cip-detail-item-val">${escapeHtml(personalIntel.domainAge || 'Established')}</span>
                    </div>
                    <div class="cip-detail-item">
                      <span class="cip-detail-item-label">Registrar</span>
                      <span class="cip-detail-item-val">${escapeHtml(personalIntel.registrar || 'Accredited Registrar')}</span>
                    </div>
                    <div class="cip-detail-item">
                      <span class="cip-detail-item-label">Mail Status</span>
                      <span class="cip-detail-item-val" style="color: #059669;">● Verified</span>
                    </div>
                  </div>
                </div>
              ` : `
                <p style="font-size: 12px; color: #94a3b8; margin: 8px 0 0 0;">No personal email address on file.</p>
              `}
            </div>
          </div>
        </div>

        <!-- 360 Degree Applicant Dossier Grid -->
        <div class="cip-sections-grid">
          <!-- 1. Personal & Demographics -->
          <div class="cip-section-card">
            <h4 class="cip-section-card-title">
              <span>👤</span> Personal &amp; Demographic Details
            </h4>
            <div class="cip-kv-grid">
              <div class="cip-kv-item">
                <span class="cip-kv-label">Full Name</span>
                <span class="cip-kv-value">${escapeHtml(p.fullName || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Gender / DOB</span>
                <span class="cip-kv-value">${escapeHtml(p.gender || '—')} • ${escapeHtml(p.dateOfBirth || '—')} (${p.age ? (p.age + ' yrs') : '—'})</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Father's Name</span>
                <span class="cip-kv-value">${escapeHtml(p.fatherName || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Mother's Name</span>
                <span class="cip-kv-value">${escapeHtml(p.motherName || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Marital Status</span>
                <span class="cip-kv-value">${escapeHtml(p.maritalStatus || 'Single')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Education / Religion</span>
                <span class="cip-kv-value">${escapeHtml(p.education || 'Graduate')} • ${escapeHtml(p.religion || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">PAN Number</span>
                <span class="cip-kv-value highlight">${escapeHtml(p.panNumber || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Aadhaar (Masked)</span>
                <span class="cip-kv-value">${escapeHtml(p.aadhaarNumberMasked || '—')}</span>
              </div>
            </div>
          </div>

          <!-- 2. Employment & Income -->
          <div class="cip-section-card">
            <h4 class="cip-section-card-title">
              <span>💼</span> Employment &amp; Income Background
            </h4>
            <div class="cip-kv-grid">
              <div class="cip-kv-item">
                <span class="cip-kv-label">Employer Name</span>
                <span class="cip-kv-value highlight">${escapeHtml(emp.employerName || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Company Type</span>
                <span class="cip-kv-value">${escapeHtml(emp.companyType || 'Private Limited')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Designation</span>
                <span class="cip-kv-value">${escapeHtml(emp.designation || 'Executive')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Industry</span>
                <span class="cip-kv-value">${escapeHtml(emp.industry || 'IT / Services')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Employment Type</span>
                <span class="cip-kv-value">${escapeHtml(emp.employmentType || 'Salaried')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Monthly Salary</span>
                <span class="cip-kv-value" style="color: #059669; font-size: 15px;">${formatINR(emp.monthlyIncome)}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Salary Mode / Date</span>
                <span class="cip-kv-value">${escapeHtml(emp.salaryMode || 'Bank Transfer')} • ${escapeHtml(emp.salaryDate || '1st of month')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">UAN (PF Number)</span>
                <span class="cip-kv-value">${escapeHtml(emp.uan || '—')}</span>
              </div>
            </div>
          </div>

          <!-- 3. Banking & Mandate -->
          <div class="cip-section-card">
            <h4 class="cip-section-card-title">
              <span>🏦</span> Bank Account &amp; eNACH Mandate
            </h4>
            <div class="cip-kv-grid">
              <div class="cip-kv-item">
                <span class="cip-kv-label">Bank Name</span>
                <span class="cip-kv-value">${escapeHtml(bnk.bankName || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Account Number</span>
                <span class="cip-kv-value highlight">${escapeHtml(bnk.accountNumber || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">IFSC Code</span>
                <span class="cip-kv-value">${escapeHtml(bnk.ifscCode || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Account Holder</span>
                <span class="cip-kv-value">${escapeHtml(bnk.accountHolderName || p.fullName || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Account Type / Branch</span>
                <span class="cip-kv-value">${escapeHtml(bnk.accountType || 'SAVINGS')} • ${escapeHtml(bnk.branchName || 'Main')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Penny Drop Status</span>
                <span class="cip-kv-value" style="color: #059669;">✓ ${escapeHtml(bnk.pennyDropStatus || 'SUCCESS')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">eNACH Status</span>
                <span class="cip-kv-value" style="color: #059669;">● ${escapeHtml(bnk.enachStatus || 'ACTIVE')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Mandate ID</span>
                <span class="cip-kv-value" style="font-family: monospace; font-size: 11px;">${escapeHtml(bnk.enachMandateId || '—')}</span>
              </div>
            </div>
          </div>

          <!-- 4. Loan Underwriting & CAM Summary -->
          <div class="cip-section-card">
            <h4 class="cip-section-card-title">
              <span>📊</span> Loan Underwriting &amp; CAM Summary
            </h4>
            <div class="cip-kv-grid">
              <div class="cip-kv-item">
                <span class="cip-kv-label">Sanctioned Amount</span>
                <span class="cip-kv-value highlight" style="font-size: 16px;">${formatINR(uw.sanctionedAmount)}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Net Disbursal Amount</span>
                <span class="cip-kv-value" style="color: #059669; font-size: 16px;">${formatINR(uw.netDisbursedAmount)}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Processing Fee + GST</span>
                <span class="cip-kv-value">${formatINR(uw.processingFee)} + ${formatINR(uw.gstOnProcessingFee)}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Doc &amp; CF Charges (incl. GST)</span>
                <span class="cip-kv-value">${formatINR(uw.documentationCharges || 0)} + ${formatINR(uw.otherCharges || 0)}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Daily ROI / APR</span>
                <span class="cip-kv-value">${uw.dailyRoiPercent}% / day (${(uw.dailyRoiPercent * 365).toFixed(1)}% p.a.)</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Tenure &amp; Repay Date</span>
                <span class="cip-kv-value">${uw.tenureDays} Days • Due: ${escapeHtml(uw.repayDate || 'On Maturity')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Total Repayable</span>
                <span class="cip-kv-value">${formatINR(uw.totalRepayableAmount)}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">CIBIL Score</span>
                <span class="cip-kv-value" style="color: #059669; font-weight: 800;">${escapeHtml(uw.cibilScore || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Bureau Report</span>
                <span class="cip-kv-value">
                  ${uw.cibilPdfUrl ? `<a href="${escapeHtml(uw.cibilPdfUrl)}" target="_blank" style="color: #0d9488; font-weight: 600;">Download CIBIL PDF ↗</a>` : 'Attached via KYC'}
                </span>
              </div>
            </div>
          </div>

          <!-- 5. Residential Address & Residence Details -->
          <div class="cip-section-card">
            <h4 class="cip-section-card-title">
              <span>📍</span> Residential Address
            </h4>
            <div class="cip-kv-grid">
              <div class="cip-kv-item" style="grid-column: 1 / -1;">
                <span class="cip-kv-label">Current Address</span>
                <span class="cip-kv-value">${escapeHtml(res.currentAddress || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">City, State</span>
                <span class="cip-kv-value">${escapeHtml(res.city || '—')}, ${escapeHtml(res.state || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Pincode</span>
                <span class="cip-kv-value highlight">${escapeHtml(res.pincode || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Residence Type</span>
                <span class="cip-kv-value">${escapeHtml(res.residenceType || 'Rented')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Living Since</span>
                <span class="cip-kv-value">${escapeHtml(res.residenceSince || '2 Years')}</span>
              </div>
            </div>
          </div>

          <!-- 6. Emergency References & Device Audit -->
          <div class="cip-section-card">
            <h4 class="cip-section-card-title">
              <span>📞</span> References &amp; Device Security
            </h4>
            <div class="cip-kv-grid">
              ${refs.length > 0 ? refs.map((ref, i) => `
                <div class="cip-kv-item">
                  <span class="cip-kv-label">Reference ${i + 1} (${escapeHtml(ref.relation || 'Contact')})</span>
                  <span class="cip-kv-value">${escapeHtml(ref.name || '—')} • ${escapeHtml(ref.phone || '—')}</span>
                </div>
              `).join('') : `
                <div class="cip-kv-item">
                  <span class="cip-kv-label">Emergency References</span>
                  <span class="cip-kv-value">Recorded via Mobile Prefill</span>
                </div>
              `}
              <div class="cip-kv-item">
                <span class="cip-kv-label">IP Address</span>
                <span class="cip-kv-value" style="font-family: monospace;">${escapeHtml(audit.ipAddress || '—')}</span>
              </div>
              <div class="cip-kv-item">
                <span class="cip-kv-label">Device Model</span>
                <span class="cip-kv-value">${escapeHtml(audit.deviceModel || 'Android / Chrome')}</span>
              </div>
            </div>
          </div>

          <!-- 7. KYC Documents & Verification Proofs -->
          <div class="cip-section-card cip-section-card-full">
            <h4 class="cip-section-card-title">
              <span>📑</span> KYC &amp; Verification Documents (${docs.length})
            </h4>
            ${docs.length > 0 ? `
              <div class="cip-docs-grid">
                ${docs.map(doc => {
                  const encName = encodeURIComponent(doc.file_name || '');
                  const vUrl = (doc.viewUrl && doc.viewUrl.startsWith('http')) 
                    ? doc.viewUrl 
                    : `${API_BASE}/documents/${encName}/view`;
                  const dUrl = sanitizeDocUrl((doc.file_path && /^https?:\/\//i.test(doc.file_path)) ? doc.file_path : (doc.directUrl && !doc.directUrl.includes('/customer_documents/') ? doc.directUrl : `${API_BASE}/documents/${encName}/view`), `${API_BASE}/documents/${encName}/view`);
                  const dlUrl = (doc.downloadUrl && doc.downloadUrl.startsWith('http')) 
                    ? doc.downloadUrl 
                    : `${API_BASE}/documents/${encName}/download`;
                  const isPdf = String(doc.file_name || '').toLowerCase().endsWith('.pdf');
                  const icon = isPdf ? '📑' : (/\.(jpg|jpeg|png|webp)$/i.test(doc.file_name || '') ? '🖼️' : '📄');

                  return `
                    <div class="cip-doc-item">
                      <div style="display: flex; align-items: center; gap: 10px; overflow: hidden; flex: 1;">
                        <div class="cip-doc-icon">${icon}</div>
                        <div style="overflow: hidden;">
                          <div class="cip-doc-name" title="${escapeHtml(doc.file_name)}">${escapeHtml(doc.file_name)}</div>
                          <div class="cip-doc-type">${escapeHtml(doc.doc_type || 'DOCUMENT')}</div>
                        </div>
                      </div>
                      <div style="display: flex; align-items: center; gap: 6px; shrink: 0;">
                        <button 
                          type="button" 
                          class="cip-doc-link" 
                          title="Preview document in viewer"
                          onclick="CustomerInfoPortal.openDocModal('${escapeHtml(doc.file_name)}', '${escapeHtml(doc.doc_type || 'KYC Document')}', '${escapeHtml(sanitizeDocUrl(vUrl, `${API_BASE}/documents/${encName}/view`))}', '${escapeHtml(dUrl)}', '${escapeHtml(dlUrl)}')"
                        >
                          👁️ View
                        </button>
                        <a 
                          href="${escapeHtml(sanitizeDocUrl(vUrl, `${API_BASE}/documents/${encName}/view`))}" 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          class="cip-doc-link cip-doc-link-ext" 
                          title="Open document in new browser tab"
                        >
                          ↗
                        </a>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `
              <p style="font-size: 13px; color: #94a3b8; margin: 10px 0 0 0;">No document files attached in record.</p>
            `}
          </div>
        </div>
      `;
    },

    openDocModal(fileName, docType, viewUrl, directUrl, downloadUrl) {
      const encNameModal = encodeURIComponent(fileName || '');
      const fallbackViewModal = `${API_BASE}/documents/${encNameModal}/view`;
      viewUrl = sanitizeDocUrl(viewUrl, fallbackViewModal);
      directUrl = sanitizeDocUrl(directUrl && !directUrl.includes('/customer_documents/') ? directUrl : viewUrl, viewUrl);
      downloadUrl = sanitizeDocUrl(downloadUrl, `${API_BASE}/documents/${encNameModal}/download`);
      let modal = document.getElementById('cip-doc-preview-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'cip-doc-preview-modal';
        modal.className = 'cip-modal-overlay';
        document.body.appendChild(modal);
      }

      const isPdf = String(fileName || '').toLowerCase().endsWith('.pdf');
      const isVideo = /\.(webm|mp4|mov|ogg)$/i.test(fileName || '');
      const isAudio = /\.(mp3|wav|aac|ogg|m4a)$/i.test(fileName || '');
      const isImage = !isPdf && !isVideo && !isAudio;

      modal.innerHTML = `
        <div class="cip-modal-backdrop" onclick="CustomerInfoPortal.closeDocModal()"></div>
        <div class="cip-modal-card">
          <div class="cip-modal-header">
            <div style="display: flex; align-items: center; gap: 10px; overflow: hidden;">
              <span style="font-size: 20px;">${isPdf ? '📑' : (isImage ? '🖼️' : (isVideo ? '🎥' : '🎵'))}</span>
              <div style="overflow: hidden;">
                <div class="cip-modal-title" title="${escapeHtml(fileName)}">${escapeHtml(fileName)}</div>
                <div class="cip-modal-subtitle">${escapeHtml(docType || 'KYC Document')}</div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <a href="${escapeHtml(viewUrl)}" target="_blank" rel="noopener noreferrer" class="cip-modal-btn cip-modal-btn-ext" title="Open in new browser tab">
                <span>↗</span> Open Tab
              </a>
              <a href="${escapeHtml(downloadUrl)}" download="${escapeHtml(fileName)}" class="cip-modal-btn cip-modal-btn-dl" title="Download Document">
                <span>⬇</span> Download
              </a>
              <button type="button" class="cip-modal-close-btn" onclick="CustomerInfoPortal.closeDocModal()" title="Close Viewer (Esc)">
                ✕
              </button>
            </div>
          </div>
          <div class="cip-modal-body">
            ${isImage ? `
              <div class="cip-modal-img-wrap">
                <img 
                  src="${escapeHtml(viewUrl)}" 
                  alt="${escapeHtml(fileName)}" 
                  class="cip-modal-img"
                  onerror="if(this.src!=='${escapeHtml(directUrl)}'){console.log('[CIP Modal] Trying fallback cPanel direct URL...'); this.src='${escapeHtml(directUrl)}';}else{this.parentElement.innerHTML='<div class=\\'cip-modal-err\\'>⚠️ Could not load image preview.<br><a href=\\'${escapeHtml(directUrl)}\\' target=\\'_blank\\' style=\\'color:#0d9488; text-decoration:underline;\\'>Click here to open direct file link</a></div>';}" 
                />
              </div>
            ` : (isPdf ? `
              <iframe 
                src="${escapeHtml(viewUrl)}" 
                class="cip-modal-iframe" 
                title="${escapeHtml(fileName)}"
                onerror="this.src='${escapeHtml(directUrl)}';"
              ></iframe>
            ` : (isVideo ? `
              <video controls autoplay class="cip-modal-video">
                <source src="${escapeHtml(viewUrl)}">
                <source src="${escapeHtml(directUrl)}">
                Your browser does not support the video tag.
              </video>
            ` : `
              <audio controls autoplay class="cip-modal-audio">
                <source src="${escapeHtml(viewUrl)}">
                <source src="${escapeHtml(directUrl)}">
                Your browser does not support the audio tag.
              </audio>
            `))}
          </div>
          <div class="cip-modal-footer">
            <span style="font-size: 11.5px; color: #64748b;">
              Direct File Link: <a href="${escapeHtml(directUrl)}" target="_blank" rel="noopener noreferrer" style="color: #0d9488; text-decoration: underline;">${escapeHtml(fileName)}</a>
            </span>
            <button type="button" class="cip-refresh-btn" onclick="CustomerInfoPortal.closeDocModal()" style="padding: 6px 14px; font-size: 12px;">
              Close
            </button>
          </div>
        </div>
      `;

      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';

      const escHandler = (e) => {
        if (e.key === 'Escape') {
          CustomerInfoPortal.closeDocModal();
          window.removeEventListener('keydown', escHandler);
        }
      };
      window.addEventListener('keydown', escHandler);
    },

    closeDocModal() {
      const modal = document.getElementById('cip-doc-preview-modal');
      if (modal) {
        modal.style.display = 'none';
        modal.innerHTML = '';
      }
      document.body.style.overflow = '';
    }
  };

  window.CustomerInfoPortal = CustomerInfoPortal;
  window.openCustomerInfoTab = (applicantId) => {
    CustomerInfoPortal.selectedApplicantId = applicantId;
    if (window.switchTab) {
      window.switchTab('customer-info');
    }
    setTimeout(() => {
      CustomerInfoPortal.loadApplicantDetails(applicantId);
    }, 200);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => CustomerInfoPortal.init());
  } else {
    CustomerInfoPortal.init();
  }
})();
