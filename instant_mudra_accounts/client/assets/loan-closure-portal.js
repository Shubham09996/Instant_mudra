/**
 * Instant Mudra Capital LMS — Loan Foreclosure, Settlement & Waive-Off Portal
 * Front-end controller interacting with /payment endpoints
 */

(function () {
  'use strict';

  // State
  let currentApplicationId = '';
  let activeTab = 'quote'; // quote, waive, foreclose, history
  let currentQuote = null;

  // Determine Base URL dynamically via config.js or localhost
  const API_BASE = (typeof window !== 'undefined' && window.__INSTANT_MUDRA_BASE_URL__)
    ? window.__INSTANT_MUDRA_BASE_URL__
    : ((window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')) ? 'http://localhost:5005' : 'https://instant-mudra-6.onrender.com');

  function getAuthHeader() {
    const token = localStorage.getItem('token') || localStorage.getItem('auth_token') || sessionStorage.getItem('token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  function showToast(message, isError = false) {
    let toast = document.getElementById('lms-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'lms-toast';
      toast.className = 'lms-toast';
      document.body.appendChild(toast);
    }
    toast.style.background = isError ? '#991b1b' : '#065f46';
    toast.innerHTML = `${isError ? '⚠️' : '✅'} <span>${message}</span>`;
    toast.classList.add('show');
    setTimeout(() => {
      toast.classList.remove('show');
    }, 4000);
  }

  // Build Portal DOM
  function createPortalModal() {
    if (document.getElementById('lms-portal-backdrop')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'lms-portal-backdrop';
    backdrop.className = 'lms-backdrop';

    backdrop.innerHTML = `
      <div class="lms-dialog" role="dialog" aria-modal="true">
        <!-- Header -->
        <div class="lms-header">
          <div class="lms-header-title">
            <span style="font-size: 22px;">🏛️</span>
            <div>
              <h2>Loan Closure & Waive-Off Portal</h2>
              <div style="font-size: 11.5px; opacity: 0.8; margin-top: 2px;">
                Instant Mudra Capital Core LMS & Lending Settlement System
              </div>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 12px;">
            <span id="lms-loan-status-badge" class="lms-badge lms-badge-green">ACTIVE</span>
            <button class="lms-close-btn" id="lms-close-btn" title="Close modal">&times;</button>
          </div>
        </div>

        <!-- Search Bar -->
        <div class="lms-search-bar">
          <div class="lms-search-input-wrap">
            <span class="lms-search-icon">🔍</span>
            <input 
              type="text" 
              id="lms-app-id-input" 
              class="lms-search-input" 
              placeholder="Enter Application ID / Lead ID / Loan Account No. (e.g. 355 or APP12345)"
            />
          </div>
          <button id="lms-search-fetch-btn" class="lms-fetch-btn">
            <span>⚡ Fetch Live Quote</span>
          </button>
        </div>

        <!-- Tabs -->
        <div class="lms-tabs">
          <div class="lms-tab active" data-tab="quote">📊 1. Live Payoff Quote</div>
          <div class="lms-tab" data-tab="waive">✂️ 2. Waive-Off (Write-Off)</div>
          <div class="lms-tab" data-tab="foreclose">🔒 3. Foreclose & Settle</div>
          <div class="lms-tab" data-tab="history">📜 4. Payment History</div>
        </div>

        <!-- Body -->
        <div class="lms-body" id="lms-body-content">
          <!-- Populated dynamically -->
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    // Event listeners
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closePortal();
    });

    document.getElementById('lms-close-btn').addEventListener('click', closePortal);

    document.getElementById('lms-search-fetch-btn').addEventListener('click', () => {
      const val = document.getElementById('lms-app-id-input').value.trim();
      if (val) loadLoanData(val);
      else showToast('Please enter an Application ID', true);
    });

    document.getElementById('lms-app-id-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const val = e.target.value.trim();
        if (val) loadLoanData(val);
      }
    });

    // Tab switcher
    backdrop.querySelectorAll('.lms-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        backdrop.querySelectorAll('.lms-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        activeTab = tab.dataset.tab;
        renderActiveTab();
      });
    });
  }

  // Open & Close
  function openPortal(applicationId) {
    createPortalModal();
    const backdrop = document.getElementById('lms-portal-backdrop');
    backdrop.classList.add('active');

    if (applicationId) {
      document.getElementById('lms-app-id-input').value = applicationId;
      loadLoanData(applicationId);
    } else {
      renderActiveTab();
    }
  }

  function closePortal() {
    const backdrop = document.getElementById('lms-portal-backdrop');
    if (backdrop) backdrop.classList.remove('active');
  }

  // Fetch Quote & Status
  async function loadLoanData(applicationId) {
    currentApplicationId = applicationId;
    const body = document.getElementById('lms-body-content');
    body.innerHTML = `
      <div style="text-align: center; padding: 40px 20px;">
        <div style="font-size: 28px; margin-bottom: 12px; animation: spin 1s infinite linear;">⏳</div>
        <div style="font-size: 14px; font-weight: 600; color: #334155;">Querying Core LMS for live closing amount...</div>
        <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">Calling /payment/closing-amount?applicationId=${applicationId}</div>
      </div>
    `;

    try {
      const res = await fetch(`${API_BASE}/payment/closing-amount?applicationId=${encodeURIComponent(applicationId)}`, {
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        }
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Failed to fetch closing amount (HTTP ${res.status})`);
      }

      currentQuote = await res.json();
      renderActiveTab();
      showToast('Live closing quote refreshed');
    } catch (err) {
      body.innerHTML = `
        <div class="lms-alert lms-alert-warning">
          <span>⚠️</span>
          <div>
            <strong>Unable to fetch loan details:</strong> ${err.message}
            <div style="margin-top: 6px; font-size: 12px;">Make sure the Application ID or Lead ID is correct and loan is active.</div>
          </div>
        </div>
      `;
    }
  }

  // Render Tabs
  function renderActiveTab() {
    const body = document.getElementById('lms-body-content');
    if (!currentApplicationId || !currentQuote) {
      body.innerHTML = `
        <div style="text-align: center; padding: 50px 20px; color: #64748b;">
          <div style="font-size: 40px; margin-bottom: 12px;">🔍</div>
          <div style="font-size: 15px; font-weight: 600; color: #1e293b;">Enter an Application ID above</div>
          <div style="font-size: 13px; margin-top: 4px;">Fetch real-time closing figures, apply selective fee waivers, or execute loan foreclosure.</div>
        </div>
      `;
      return;
    }

    if (activeTab === 'quote') renderQuoteTab(body);
    else if (activeTab === 'waive') renderWaiveTab(body);
    else if (activeTab === 'foreclose') renderForecloseTab(body);
    else if (activeTab === 'history') renderHistoryTab(body);
  }

  // 1. Live Payoff Quote Tab
  function renderQuoteTab(container) {
    const q = currentQuote;
    const isGrace = q.isGracePeriod;

    container.innerHTML = `
      ${isGrace ? `
        <div class="lms-alert lms-alert-info">
          <span>ℹ️</span>
          <div><strong>Disbursal Day (Day 0) Active:</strong> Loan was disbursed today. Accrued daily interest is ₹0.00.</div>
        </div>
      ` : ''}

      <div class="lms-quote-grid">
        <div class="lms-quote-card">
          <div class="lms-quote-label">Outstanding Principal</div>
          <div class="lms-quote-value">₹${Number(q.outstandingPrincipal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="lms-quote-sub">Unsettled principal balance</div>
        </div>

        <div class="lms-quote-card">
          <div class="lms-quote-label">Interest Payable</div>
          <div class="lms-quote-value">₹${Number(q.interestPayable || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="lms-quote-sub">${q.daysSinceLastPaidEmi || 0} days accrued @ ₹${q.perDayInterest || 0}/day</div>
        </div>

        <div class="lms-quote-card">
          <div class="lms-quote-label">Outstanding Fees</div>
          <div class="lms-quote-value" style="color: ${q.outstandingFees > 0 ? '#b45309' : '#059669'};">
            ₹${Number(q.outstandingFees || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div class="lms-quote-sub">Bounce + Overdue + Penalties</div>
        </div>

        <div class="lms-quote-card highlight">
          <div class="lms-quote-label" style="color: #047857;">Total Closing Payoff</div>
          <div class="lms-quote-value green">₹${Number(q.closingAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="lms-quote-sub">Exact amount to close loan today</div>
        </div>
      </div>

      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
        <h4 style="margin: 0 0 12px 0; font-size: 13.5px; color: #1e293b;">📋 Borrower & Fee Breakdown</h4>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; font-size: 13px;">
          <div><span style="color: #64748b;">Borrower:</span> <strong>${q.borrowerName || 'N/A'}</strong></div>
          <div><span style="color: #64748b;">Loan Account:</span> <strong>${q.loanId || currentApplicationId}</strong></div>
          <div><span style="color: #64748b;">Bounce Charges:</span> <strong>₹${q.bounceCharge || 0}</strong></div>
          <div><span style="color: #64748b;">Late Penalty:</span> <strong>₹${q.latePenalty || 0}</strong></div>
          <div><span style="color: #64748b;">Overdue Charges:</span> <strong>₹${q.overdueCharge || 0}</strong></div>
          <div><span style="color: #64748b;">Pending Tenure:</span> <strong>${q.pendingTenureDays || 0} days</strong></div>
        </div>
      </div>

      <div style="display: flex; gap: 12px;">
        <button class="lms-btn lms-btn-amber" id="lms-goto-waive-btn">
          <span>✂️ Apply Waive-Off (Write-Off)</span>
        </button>
        <button class="lms-btn lms-btn-primary" id="lms-goto-foreclose-btn">
          <span>🔒 Proceed to Foreclose & Settle</span>
        </button>
      </div>

      <div class="lms-curl-box">
        <button class="lms-copy-curl-btn" onclick="navigator.clipboard.writeText(this.nextElementSibling.innerText); alert('cURL copied!');">Copy cURL</button>
        <div>curl -X GET "${window.location.origin}/payment/closing-amount?applicationId=${currentApplicationId}" \\
  -H "Authorization: Bearer &lt;JWT&gt;"</div>
      </div>
    `;

    document.getElementById('lms-goto-waive-btn').addEventListener('click', () => {
      document.querySelector('[data-tab="waive"]').click();
    });
    document.getElementById('lms-goto-foreclose-btn').addEventListener('click', () => {
      document.querySelector('[data-tab="foreclose"]').click();
    });
  }

  // 2. Waive-Off / Write-Off Tab (API 5)
  function renderWaiveTab(container) {
    const q = currentQuote;

    container.innerHTML = `
      <div class="lms-alert lms-alert-info">
        <span>💡</span>
        <div>
          <strong>Waive-Off Rules:</strong> Loan stays <strong>OPEN</strong>. You can waive fees or interest selectively by percentage before collecting the final payoff.
        </div>
      </div>

      <div style="background: #ffffff; border: 1.5px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 20px;">
        <h4 style="margin: 0 0 12px 0; font-size: 14px; color: #0f172a;">Select Waive-Off Mode:</h4>
        
        <div style="display: flex; flex-direction: column; gap: 10px; font-size: 13.5px;">
          <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
            <input type="radio" name="waive_mode" value="selective" checked />
            <span><strong>Selective Waive:</strong> Bounce (flag1=8), Late Penalty (flag2=10), Overdue (flag3=9)</span>
          </label>
          <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
            <input type="radio" name="waive_mode" value="equal" />
            <span><strong>Equal Blanket Waive (flag=7):</strong> Waive Bounce + Overdue + Late Penalty equally by X%</span>
          </label>
          <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
            <input type="radio" name="waive_mode" value="all_fees" />
            <span><strong>100% Blanket Waive:</strong> Waive 100% of all outstanding fees (default)</span>
          </label>
        </div>

        <!-- Selective Controls -->
        <div id="lms-selective-controls" class="lms-waive-grid">
          <div class="lms-waive-box">
            <div class="lms-waive-box-header">
              <span>Bounce Charge (flag1=8)</span>
              <span id="lms-bounce-val" style="color: #059669; font-weight: 700;">50%</span>
            </div>
            <input type="range" class="lms-slider" id="lms-bounce-slider" min="0" max="100" value="50" />
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Current Fee: ₹${q.bounceCharge || 0}</div>
          </div>

          <div class="lms-waive-box">
            <div class="lms-waive-box-header">
              <span>Late Penalty (flag2=10)</span>
              <span id="lms-late-val" style="color: #059669; font-weight: 700;">30%</span>
            </div>
            <input type="range" class="lms-slider" id="lms-late-slider" min="0" max="100" value="30" />
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Current Fee: ₹${q.latePenalty || 0}</div>
          </div>

          <div class="lms-waive-box">
            <div class="lms-waive-box-header">
              <span>Overdue Charge (flag3=9)</span>
              <span id="lms-overdue-val" style="color: #059669; font-weight: 700;">20%</span>
            </div>
            <input type="range" class="lms-slider" id="lms-overdue-slider" min="0" max="100" value="20" />
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Current Fee: ₹${q.overdueCharge || 0}</div>
          </div>

          <div class="lms-waive-box">
            <div class="lms-waive-box-header">
              <span>Interest Waive (flag=2)</span>
              <span id="lms-interest-val" style="color: #4f46e5; font-weight: 700;">0%</span>
            </div>
            <input type="range" class="lms-slider" id="lms-interest-slider" min="0" max="100" value="0" />
            <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Pending Interest: ₹${q.interestPayable || 0}</div>
          </div>
        </div>

        <!-- Equal Blanket Controls -->
        <div id="lms-equal-controls" style="display: none; margin-top: 14px;">
          <div class="lms-waive-box">
            <div class="lms-waive-box-header">
              <span>Equal Waive Percentage for all 3 fee types (flag=7 & flagFee=X%)</span>
              <span id="lms-equal-val" style="color: #059669; font-weight: 700;">50%</span>
            </div>
            <input type="range" class="lms-slider" id="lms-equal-slider" min="1" max="100" value="50" />
          </div>
        </div>
      </div>

      <button class="lms-btn lms-btn-amber" id="lms-apply-waive-btn">
        <span>⚡ Apply Waive-Off Now</span>
      </button>

      <!-- Live Generated Curl Box -->
      <div class="lms-curl-box" style="margin-top: 16px;">
        <button class="lms-copy-curl-btn" id="lms-copy-waive-curl">Copy cURL</button>
        <div id="lms-waive-curl-text">...</div>
      </div>
    `;

    // Sliders event handling
    const bounceSlider = document.getElementById('lms-bounce-slider');
    const lateSlider = document.getElementById('lms-late-slider');
    const overdueSlider = document.getElementById('lms-overdue-slider');
    const interestSlider = document.getElementById('lms-interest-slider');
    const equalSlider = document.getElementById('lms-equal-slider');

    function updateCurlPreview() {
      const mode = document.querySelector('input[name="waive_mode"]:checked').value;
      let url = `${window.location.origin}/payment/writeoff?applicationId=${currentApplicationId}`;

      if (mode === 'all_fees') {
        // default 100% all fees
      } else if (mode === 'equal') {
        url += `&flag=7&flagFee=${equalSlider.value}`;
      } else {
        const b = Number(bounceSlider.value);
        const l = Number(lateSlider.value);
        const o = Number(overdueSlider.value);
        const i = Number(interestSlider.value);

        if (b > 0) url += `&flag1=8&flag1Fee=${b}`;
        if (l > 0) url += `&flag2=10&flag2Fee=${l}`;
        if (o > 0) url += `&flag3=9&flag3Fee=${o}`;
        if (i > 0) url += `&flag=2&flagInterest=${i}`;
      }

      document.getElementById('lms-waive-curl-text').innerText = `curl -X POST "${url}" \\\n  -H "Authorization: Bearer <JWT>"`;
    }

    bounceSlider.addEventListener('input', (e) => {
      document.getElementById('lms-bounce-val').innerText = e.target.value + '%';
      updateCurlPreview();
    });
    lateSlider.addEventListener('input', (e) => {
      document.getElementById('lms-late-val').innerText = e.target.value + '%';
      updateCurlPreview();
    });
    overdueSlider.addEventListener('input', (e) => {
      document.getElementById('lms-overdue-val').innerText = e.target.value + '%';
      updateCurlPreview();
    });
    interestSlider.addEventListener('input', (e) => {
      document.getElementById('lms-interest-val').innerText = e.target.value + '%';
      updateCurlPreview();
    });
    equalSlider.addEventListener('input', (e) => {
      document.getElementById('lms-equal-val').innerText = e.target.value + '%';
      updateCurlPreview();
    });

    document.querySelectorAll('input[name="waive_mode"]').forEach(r => {
      r.addEventListener('change', () => {
        const val = r.value;
        document.getElementById('lms-selective-controls').style.display = val === 'selective' ? 'grid' : 'none';
        document.getElementById('lms-equal-controls').style.display = val === 'equal' ? 'block' : 'none';
        updateCurlPreview();
      });
    });

    document.getElementById('lms-copy-waive-curl').addEventListener('click', () => {
      navigator.clipboard.writeText(document.getElementById('lms-waive-curl-text').innerText);
      showToast('cURL command copied to clipboard');
    });

    updateCurlPreview();

    // Submit Waive Off
    document.getElementById('lms-apply-waive-btn').addEventListener('click', async () => {
      const mode = document.querySelector('input[name="waive_mode"]:checked').value;
      const params = new URLSearchParams({ applicationId: currentApplicationId });

      if (mode === 'equal') {
        params.append('flag', '7');
        params.append('flagFee', equalSlider.value);
      } else if (mode === 'selective') {
        const b = Number(bounceSlider.value);
        const l = Number(lateSlider.value);
        const o = Number(overdueSlider.value);
        const i = Number(interestSlider.value);

        if (b > 0) { params.append('flag1', '8'); params.append('flag1Fee', b); }
        if (l > 0) { params.append('flag2', '10'); params.append('flag2Fee', l); }
        if (o > 0) { params.append('flag3', '9'); params.append('flag3Fee', o); }
        if (i > 0) { params.append('flag', '2'); params.append('flagInterest', i); }
      }

      const btn = document.getElementById('lms-apply-waive-btn');
      btn.disabled = true;
      btn.innerHTML = '<span>⏳ Applying Write-Off...</span>';

      try {
        const res = await fetch(`${API_BASE}/payment/writeoff?${params.toString()}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader(),
          }
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Write-off request failed');

        showToast('Waiver applied successfully! Refreshing live quote...');
        await loadLoanData(currentApplicationId);
      } catch (err) {
        showToast(err.message, true);
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>⚡ Apply Waive-Off Now</span>';
      }
    });
  }

  // 3. Foreclose & Settle Tab (API 3 & 4)
  function renderForecloseTab(container) {
    const q = currentQuote;

    container.innerHTML = `
      <div style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 20px;">
        <h4 style="margin: 0 0 12px 0; font-size: 14px; color: #0f172a;">Choose Settlement API Endpoint:</h4>
        
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px;">
          <label style="border: 1.5px solid #059669; border-radius: 8px; padding: 12px; background: #ecfdf5; cursor: pointer; display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <input type="radio" name="foreclose_api" value="fee_settle" checked />
              <strong style="color: #065f46;">API 4: Foreclose-Fee & Settle</strong>
            </div>
            <div style="font-size: 11.5px; color: #047857; margin-left: 24px;">
              <strong>Fees are collected.</strong> Waterfall: Principal → Interest → Fees. Pay full ₹${q.closingAmount} to close loan.
            </div>
          </label>

          <label style="border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 12px; background: #ffffff; cursor: pointer; display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <input type="radio" name="foreclose_api" value="waived_settle" />
              <strong style="color: #334155;">API 3: Foreclose & Settle (Fees Waived)</strong>
            </div>
            <div style="font-size: 11.5px; color: #64748b; margin-left: 24px;">
              <strong>All fees waived!</strong> Only pay principal ₹${q.outstandingPrincipal} (+ accrued interest) to close loan.
            </div>
          </label>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
          <div class="lms-form-group">
            <label class="lms-form-label">Payment Amount (₹)</label>
            <input type="number" id="lms-pay-amount" class="lms-form-control" value="${q.closingAmount}" step="0.01" />
          </div>

          <div class="lms-form-group">
            <label class="lms-form-label">Transaction Reference / UTR</label>
            <input type="text" id="lms-pay-tranid" class="lms-form-control" value="TXN${Date.now()}" />
          </div>

          <div class="lms-form-group">
            <label class="lms-form-label">Collection Channel (Service)</label>
            <select id="lms-pay-service" class="lms-form-control">
              <option value="Razorpay" selected>Razorpay</option>
              <option value="JUSTPAY">JUSTPAY / Juspay</option>
              <option value="Bank Transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
              <option value="Cash">Cash Collection</option>
            </select>
          </div>

          <div class="lms-form-group">
            <label class="lms-form-label">Payment Mode (paymentType)</label>
            <select id="lms-pay-type" class="lms-form-control">
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer (IMPS/NEFT)</option>
              <option value="CARD">Debit / Credit Card</option>
              <option value="NACH">NACH / e-Mandate</option>
              <option value="CASH">Cash</option>
              <option value="ONLINE" selected>ONLINE / Gateway</option>
            </select>
          </div>
        </div>

        <div class="lms-alert lms-alert-success" id="lms-case-indicator" style="margin-top: 10px; margin-bottom: 0;">
          <span>🎯</span>
          <div id="lms-case-text">
            <strong>Case A Payoff:</strong> Payment of ₹${q.closingAmount} will <strong>CLOSE</strong> the loan account.
          </div>
        </div>
      </div>

      <button class="lms-btn lms-btn-primary" id="lms-execute-foreclose-btn" style="width: 100%; padding: 14px; font-size: 15px;">
        <span>🔒 Confirm & Execute Loan Foreclosure</span>
      </button>

      <div class="lms-curl-box" style="margin-top: 16px;">
        <button class="lms-copy-curl-btn" id="lms-copy-foreclose-curl">Copy cURL</button>
        <div id="lms-foreclose-curl-text">...</div>
      </div>
    `;

    const apiRadios = container.querySelectorAll('input[name="foreclose_api"]');
    const amountInput = container.querySelector('#lms-pay-amount');
    const tranInput = container.querySelector('#lms-pay-tranid');
    const serviceSelect = container.querySelector('#lms-pay-service');
    const typeSelect = container.querySelector('#lms-pay-type');
    const caseText = container.querySelector('#lms-case-text');
    const caseBox = container.querySelector('#lms-case-indicator');

    function updateForecloseState() {
      const isFeeSettle = container.querySelector('input[name="foreclose_api"]:checked').value === 'fee_settle';
      const amt = Number(amountInput.value) || 0;
      const targetThreshold = isFeeSettle ? q.closingAmount : q.outstandingPrincipal;

      if (amt >= targetThreshold) {
        caseBox.className = 'lms-alert lms-alert-success';
        caseText.innerHTML = `<strong>Case A (Full Payoff):</strong> Loan account <strong>WILL CLOSE</strong>. Status set to CLOSED.`;
      } else {
        caseBox.className = 'lms-alert lms-alert-warning';
        caseText.innerHTML = `<strong>Case B (Partial Settle):</strong> Short payment. Loan <strong>STAYS OPEN</strong> with remaining principal/interest pending.`;
      }

      const endpoint = isFeeSettle ? '/payment/foreclose-fee/settle' : '/payment/foreclose/settle';
      const body = {
        tranId: tranInput.value,
        service: serviceSelect.value,
        customerId: q.leadRecordId || 1001,
        tranDate: new Date().toISOString().slice(0, 10),
        loanId: q.loanId || currentApplicationId,
        paymentAmount: amt,
        paymentType: typeSelect.value
      };

      document.getElementById('lms-foreclose-curl-text').innerText = `curl -X POST "${window.location.origin}${endpoint}?applicationId=${currentApplicationId}" \\\n  -H "Authorization: Bearer <JWT>" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(body, null, 2)}'`;
    }

    apiRadios.forEach(r => {
      r.addEventListener('change', () => {
        if (r.value === 'waived_settle') {
          amountInput.value = q.outstandingPrincipal;
        } else {
          amountInput.value = q.closingAmount;
        }
        updateForecloseState();
      });
    });

    amountInput.addEventListener('input', updateForecloseState);
    tranInput.addEventListener('input', updateForecloseState);
    serviceSelect.addEventListener('change', updateForecloseState);
    typeSelect.addEventListener('change', updateForecloseState);

    document.getElementById('lms-copy-foreclose-curl').addEventListener('click', () => {
      navigator.clipboard.writeText(document.getElementById('lms-foreclose-curl-text').innerText);
      showToast('cURL copied to clipboard');
    });

    updateForecloseState();

    // Execute foreclosure
    container.querySelector('#lms-execute-foreclose-btn').addEventListener('click', async () => {
      const isFeeSettle = container.querySelector('input[name="foreclose_api"]:checked').value === 'fee_settle';
      const amt = Number(amountInput.value);
      if (!amt || amt <= 0) return showToast('Please enter a valid payment amount', true);

      if (!confirm(`Are you sure you want to record payment of ₹${amt} and execute foreclosure?`)) {
        return;
      }

      const endpoint = isFeeSettle ? '/payment/foreclose-fee/settle' : '/payment/foreclose/settle';
      const payload = {
        tranId: tranInput.value.trim() || `TXN${Date.now()}`,
        service: serviceSelect.value,
        customerId: q.leadRecordId || 1001,
        tranDate: new Date().toISOString().slice(0, 10),
        loanId: q.loanId || currentApplicationId,
        paymentAmount: amt,
        paymentType: typeSelect.value,
      };

      const btn = container.querySelector('#lms-execute-foreclose-btn');
      btn.disabled = true;
      btn.innerHTML = '<span>⏳ Executing Foreclosure on LMS...</span>';

      try {
        const res = await fetch(`${API_BASE}${endpoint}?applicationId=${encodeURIComponent(currentApplicationId)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeader(),
          },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Foreclosure request failed');

        if (data.loanClosed) {
          showToast('🎉 Loan successfully FORECLOSED and CLOSED!');
          document.getElementById('lms-loan-status-badge').className = 'lms-badge lms-badge-green';
          document.getElementById('lms-loan-status-badge').innerText = 'CLOSED';
        } else {
          showToast('Payment applied successfully (Case B partial payment). Loan remains open.');
        }

        await loadLoanData(currentApplicationId);
      } catch (err) {
        showToast(err.message, true);
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>🔒 Confirm & Execute Loan Foreclosure</span>';
      }
    });
  }

  // 4. Payment History Tab (API 7)
  async function renderHistoryTab(container) {
    container.innerHTML = `
      <div style="text-align: center; padding: 24px;">
        <div style="font-size: 24px; animation: spin 1s infinite linear;">⏳</div>
        <div style="font-size: 13px; color: #64748b; margin-top: 6px;">Loading payment history from LMS...</div>
      </div>
    `;

    try {
      const res = await fetch(`${API_BASE}/payment/payment_history?application_id=${encodeURIComponent(currentApplicationId)}`, {
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader(),
        }
      });

      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const history = await res.json();

      if (!history || history.length === 0) {
        container.innerHTML = `
          <div style="text-align: center; padding: 40px 20px; color: #64748b;">
            <div style="font-size: 32px; margin-bottom: 8px;">📭</div>
            <div style="font-size: 14px; font-weight: 600;">No payment transactions recorded yet</div>
            <div style="font-size: 12px; margin-top: 4px;">All foreclosure, EMI collections, and settlements will appear here.</div>
          </div>
        `;
        return;
      }

      let rowsHtml = history.map(item => `
        <tr>
          <td><strong>${item.tran_id || 'N/A'}</strong></td>
          <td>₹${Number(item.tran_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td>${item.tran_type || 'Payment'}</td>
          <td>${item.service || 'Online'}</td>
          <td>${item.tran_date ? new Date(item.tran_date).toLocaleString('en-IN') : 'N/A'}</td>
          <td><span class="lms-badge lms-badge-green">${item.status || 'SUCCESS'}</span></td>
        </tr>
      `).join('');

      container.innerHTML = `
        <h4 style="margin: 0 0 12px 0; font-size: 14px; color: #0f172a;">Audit Trail — Recorded Transactions (${history.length})</h4>
        <table class="lms-table">
          <thead>
            <tr>
              <th>Ref / Tran ID</th>
              <th>Amount</th>
              <th>Mode / Type</th>
              <th>Service</th>
              <th>Date</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="lms-curl-box" style="margin-top: 20px;">
          <button class="lms-copy-curl-btn" onclick="navigator.clipboard.writeText(this.nextElementSibling.innerText); alert('cURL copied!');">Copy cURL</button>
          <div>curl -X GET "${window.location.origin}/payment/payment_history?application_id=${currentApplicationId}" \\
  -H "Authorization: Bearer &lt;JWT&gt;"</div>
        </div>
      `;
    } catch (err) {
      container.innerHTML = `
        <div class="lms-alert lms-alert-warning">
          <span>⚠️</span>
          <div>Could not load payment history: ${err.message}</div>
        </div>
      `;
    }
  }

  // Loan Closure Portal launcher: Never show intrusive button in top header or floating
  function injectLauncherButton() {
    const existing = document.getElementById('lms-launcher-btn');
    if (existing) existing.remove();
  }

  // Intercept lead details clicks or table actions
  function hookLeadRowClicks() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="foreclose"], [data-action="writeoff"], .btn-foreclose');
      if (btn) {
        e.preventDefault();
        const appId = btn.dataset.leadId || btn.dataset.applicationId || btn.dataset.id;
        openPortal(appId);
      }
    });
  }

  // Expose Global API
  window.openLoanClosureModal = openPortal;
  window.closeLoanClosureModal = closePortal;

  // Initialize and periodically check for dashboard mount after login
  window.addEventListener('DOMContentLoaded', () => {
    createPortalModal();
    injectLauncherButton();
    hookLeadRowClicks();
  });

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    createPortalModal();
    injectLauncherButton();
    hookLeadRowClicks();
  }

  // Observe DOM so button cleanly appears once user logs in
  setInterval(() => {
    if (!document.hidden) {
      injectLauncherButton();
    }
  }, 2000);
})();
