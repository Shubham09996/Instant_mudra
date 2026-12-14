/**
 * Loan Waiver & One-Time Settlement (OTS) Frontend Module
 * Implements LoanWaiverCalculatorCard and PenaltyWaiverModal
 * with two-way sync, 60-min timer, supervisor authorization, and PG link generation.
 */

(function(window) {
  'use strict';

  // Format currency in Indian format
  function formatINR(val) {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN');
  }

  // Format date helper
  function formatDate(d) {
    if (!d) return 'N/A';
    try {
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return String(d);
      return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return String(d);
    }
  }

  // Calculate live financial breakdown
  function calculateLoanFinancials(loan) {
    const principal = Number(loan.principal) || Number(loan.bankDisbursedAmount || loan.disbursedAmount || 0);
    const tenureDays = Number(loan.tenure || loan.tenureDays || 30);
    const dailyRate = (loan.interestRate !== undefined && loan.interestRate !== null ? Number(loan.interestRate) : 1.0) / 100;
    const penalRate = 0.02; // 2% per day penalty
    const totalPaid = Number(loan.totalPaid || loan.total_paid || 0);

    const disbStr = loan.disbursementDate || loan.disbursed_on || loan.disbursedDate;
    let diffDays = tenureDays;

    if (disbStr) {
      const parts = String(disbStr).split(/[-\/]/);
      let d = null;
      if (parts.length === 3) {
        d = parts[0].length === 4
          ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
          : new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
      } else {
        d = new Date(disbStr);
      }
      if (d && !isNaN(d.getTime())) {
        d.setHours(0, 0, 0, 0);
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        diffDays = Math.max(0, Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
      }
    }

    const isOverdue = diffDays > tenureDays;
    const overdueDays = isOverdue ? diffDays - tenureDays : 0;
    const regularDays = Math.min(tenureDays, diffDays);

    const regularInterest = Math.round(principal * dailyRate * regularDays);
    const overdueInterest = isOverdue ? Math.round(principal * penalRate * overdueDays) : 0;
    const totalAccruedInterest = regularInterest + overdueInterest;

    // Base Outstanding Balance
    const baseOutstanding = Math.max(0, (principal + totalAccruedInterest) - totalPaid);
    const currentOutstanding = baseOutstanding > 0 ? baseOutstanding : Number(loan.outstanding || loan.total_repayable || (principal + totalAccruedInterest));

    const isClosed = Boolean(
      loan.isClosedByAccounts ||
      ['closed', 'paid', 'settled'].includes(String(loan.status || '').toLowerCase()) ||
      ['closed', 'paid', 'settled'].includes(String(loan.rawStatus || '').toLowerCase()) ||
      currentOutstanding <= 0
    );

    return {
      principal,
      tenureDays,
      dailyRatePercent: (dailyRate * 100).toFixed(1) + '%',
      penalRatePercent: '2.0%',
      diffDays,
      regularDays,
      overdueDays,
      isOverdue,
      regularInterest,
      overdueInterest,
      totalAccruedInterest,
      totalPaid,
      currentOutstanding: isClosed ? 0 : currentOutstanding,
      isClosed,
      disbursementDateStr: formatDate(disbStr),
      dueDateStr: formatDate(loan.dueDate || loan.due_date),
    };
  }

  /**
   * LoanWaiverCalculatorCard Widget
   */
  class LoanWaiverCalculatorCard {
    constructor(container, loan, options = {}) {
      this.container = typeof container === 'string' ? document.querySelector(container) : container;
      this.loan = loan;
      this.options = options;
      this.financials = calculateLoanFinancials(loan);

      this.state = {
        selectedPreset: 'custom', // '20', '35', '50', 'principal_only', 'custom'
        currentOutstanding: this.financials.currentOutstanding,
        waiverAmount: 0,
        payableAmount: this.financials.currentOutstanding,
        supervisorCode: 'SUP-CREDIT-9901',
        waiverReason: 'Financial / Medical Hardship',
        activePaymentLink: null,
        expiresAt: null,
        remainingSeconds: 0,
        timerInterval: null,
        isLoading: false,
        statusMessage: null,
        isStatusSuccess: true,
      };

      this.init();
    }

    init() {
      // Check existing active waiver on loan
      if (this.loan.waiver_expires_at || this.loan.waiverExpiresAt) {
        const expTime = new Date(this.loan.waiver_expires_at || this.loan.waiverExpiresAt).getTime();
        const rem = Math.max(0, Math.floor((expTime - Date.now()) / 1000));
        if (rem > 0) {
          const wAmt = Number(this.loan.waiver_amount || this.loan.waiverAmount || 0);
          this.state.waiverAmount = wAmt;
          this.state.payableAmount = Math.max(1, this.state.currentOutstanding - wAmt);
          this.state.expiresAt = new Date(expTime).toISOString();
          this.state.remainingSeconds = rem;
          this.startTimer();
        }
      }
      this.render();
    }

    startTimer() {
      if (this.state.timerInterval) clearInterval(this.state.timerInterval);
      this.state.timerInterval = setInterval(() => {
        if (this.state.remainingSeconds <= 1) {
          clearInterval(this.state.timerInterval);
          this.state.remainingSeconds = 0;
          this.state.expiresAt = null;
          this.state.activePaymentLink = null;
          this.state.waiverAmount = 0;
          this.state.payableAmount = this.state.currentOutstanding;
          this.render();
          return;
        }
        this.state.remainingSeconds--;
        const badge = this.container.querySelector('.waiver-countdown-badge');
        if (badge) {
          const m = Math.floor(this.state.remainingSeconds / 60);
          const s = this.state.remainingSeconds % 60;
          badge.textContent = `Expires in: ${m}m ${String(s).padStart(2, '0')}s`;
        }
      }, 1000);
    }

    applyPreset(preset) {
      this.state.selectedPreset = preset;
      const totalAccrued = this.financials.totalAccruedInterest;
      const outstanding = this.state.currentOutstanding;

      let discount = 0;
      if (preset === '20') {
        discount = Math.round(totalAccrued * 0.20);
      } else if (preset === '35') {
        discount = Math.round(totalAccrued * 0.35);
      } else if (preset === '50') {
        discount = Math.round(totalAccrued * 0.50);
      } else if (preset === 'principal_only') {
        discount = totalAccrued; // 100% interest waiver
      }

      // Discount Bounds: waiverDiscount = Math.min(currentOutstanding, Math.max(0, waiverDiscountInput))
      discount = Math.min(outstanding, Math.max(0, discount));
      // Minimum Payable Rule: finalPayable = Math.max(1, currentOutstanding - waiverDiscount)
      const payable = Math.max(1, outstanding - discount);

      this.state.waiverAmount = discount;
      this.state.payableAmount = payable;
      this.render();
    }

    handlePayableChange(val) {
      this.state.selectedPreset = 'custom';
      const num = Number(val) || 0;
      const outstanding = this.state.currentOutstanding;

      // Real-time two-way synchronization: typing payable recalculates waiver
      const boundedPayable = Math.max(1, Math.min(outstanding, num));
      const waiver = Math.max(0, outstanding - boundedPayable);

      this.state.payableAmount = boundedPayable;
      this.state.waiverAmount = waiver;
      this.updateInputValues();
    }

    handleWaiverChange(val) {
      this.state.selectedPreset = 'custom';
      const num = Number(val) || 0;
      const outstanding = this.state.currentOutstanding;

      // Real-time two-way synchronization: typing waiver recalculates payable
      const boundedWaiver = Math.min(outstanding, Math.max(0, num));
      const payable = Math.max(1, outstanding - boundedWaiver);

      this.state.waiverAmount = boundedWaiver;
      this.state.payableAmount = payable;
      this.updateInputValues();
    }

    updateInputValues() {
      const payableInput = this.container.querySelector('.payable-input-field');
      const waiverInput = this.container.querySelector('.waiver-input-field');
      const payableDisplay = this.container.querySelector('.final-payable-display');
      const waiverDisplay = this.container.querySelector('.calculated-waiver-display');

      if (payableInput) payableInput.value = this.state.payableAmount;
      if (waiverInput) waiverInput.value = this.state.waiverAmount;
      if (payableDisplay) payableDisplay.textContent = formatINR(this.state.payableAmount);
      if (waiverDisplay) waiverDisplay.textContent = formatINR(this.state.waiverAmount);
    }

    async generatePaymentLink() {
      if (this.financials.isClosed) {
        alert('This loan account is already settled and closed.');
        return;
      }

      if (!this.state.supervisorCode.trim()) {
        alert('Please enter a valid Supervisor Authorization Code (e.g., SUP-CREDIT-9901).');
        return;
      }

      this.state.isLoading = true;
      this.state.statusMessage = null;
      this.render();

      try {
        const payload = {
          loan_id: this.loan.id,
          payable_amount: this.state.payableAmount,
          waiver_amount: this.state.waiverAmount,
          reason: this.state.waiverReason,
          supervisor_code: this.state.supervisorCode.trim(),
        };

        const headers = window.getHeaders ? window.getHeaders() : {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        };

        const res = await fetch((window.__COLLECTION_API_BASE__ || '/api') + '/payments/waiver/apply-link', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });

        const json = await res.json();

        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Failed to generate waiver payment link');
        }

        const data = json.data;
        this.state.activePaymentLink = data.linkUrl || data.cfDirectUrl;
        this.state.expiresAt = data.expiresAt;
        this.state.remainingSeconds = 3600; // 60 minutes
        this.state.statusMessage = `✅ Waiver of ${formatINR(this.state.waiverAmount)} Approved & Payment Link Generated!`;
        this.state.isStatusSuccess = true;
        this.startTimer();
      } catch (err) {
        this.state.statusMessage = `❌ Error: ${err.message}`;
        this.state.isStatusSuccess = false;
      } finally {
        this.state.isLoading = false;
        this.render();
      }
    }

    copyPaymentLink() {
      if (!this.state.activePaymentLink) return;
      navigator.clipboard.writeText(this.state.activePaymentLink).then(() => {
        alert('Payment Link copied to clipboard!');
      });
    }

    sendViaWhatsApp() {
      if (!this.state.activePaymentLink) return;
      const borrowerName = this.loan.borrower || this.loan.borrowerName || 'Customer';
      const cleanPhone = String(this.loan.phone || this.loan.borrowerPhone || '').replace(/\D/g, '').slice(-10);
      const msg = encodeURIComponent(
        `Dear ${borrowerName},\nYour One-Time Settlement (OTS) request for Loan ${this.loan.id} has been approved.\n` +
        `• Total Outstanding: ${formatINR(this.state.currentOutstanding)}\n` +
        `• Approved Concession: ${formatINR(this.state.waiverAmount)}\n` +
        `• Final Settlement Amount: ${formatINR(this.state.payableAmount)}\n` +
        `⏳ Valid for 1 Hour only. Pay here:\n${this.state.activePaymentLink}\n\nFriendly Salary Financial Services`
      );
      window.open(`https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${msg}`, '_blank');
    }

    render() {
      if (!this.container) return;
      const f = this.financials;

      if (f.isClosed) {
        this.container.innerHTML = `
          <div class="bg-white border border-teal-200 rounded-2xl p-6 shadow-sm text-slate-800 space-y-4">
            <div class="size-14 rounded-full bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto shadow-xs">
              <svg class="size-8 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
              </svg>
            </div>
            <div class="text-center">
              <h3 class="text-base font-extrabold text-teal-950 uppercase tracking-wide">Loan Settled & Closed</h3>
              <p class="text-xs text-teal-800/90 mt-1 leading-relaxed">
                This account has been settled in full with <strong class="font-mono">₹0.00</strong> outstanding dues.
              </p>
            </div>
            <div class="grid grid-cols-2 gap-2 pt-2">
              <a href="${window.__COLLECTION_API_BASE__ || '/api'}/settlement/download-pdf/${encodeURIComponent(this.loan.id)}" target="_blank"
                 class="py-2.5 px-3 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl text-center shadow-xs transition-colors flex items-center justify-center gap-1.5">
                📜 Download Settlement Letter
              </a>
              <button type="button" onclick="window.open('${window.__COLLECTION_API_BASE__ || '/api'}/settlement/download-pdf/${encodeURIComponent(this.loan.id)}?type=noc', '_blank')"
                 class="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl text-center shadow-xs transition-colors flex items-center justify-center gap-1.5">
                🛡️ Download NOC
              </button>
            </div>
          </div>
        `;
        return;
      }

      const m = Math.floor(this.state.remainingSeconds / 60);
      const s = this.state.remainingSeconds % 60;
      const timerText = `${m}m ${String(s).padStart(2, '0')}s`;

      this.container.innerHTML = `
        <div class="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 w-full text-slate-800 font-sans">
          <!-- 1. FINANCIAL OVERVIEW DISPLAY -->
          <div class="border-b border-slate-100 pb-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-base">🧮</span>
                <span class="text-xs font-extrabold tracking-wider uppercase text-slate-700">Loan Settlement & Waiver Calculator</span>
              </div>
              <span class="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">${this.loan.id}</span>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2">
            <div>
              <p class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">PRINCIPAL</p>
              <p class="text-xs font-bold text-slate-900 font-mono mt-0.5">${formatINR(f.principal)}</p>
            </div>
            <div>
              <p class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">DISBURSED ON</p>
              <p class="text-xs font-bold text-slate-900 mt-0.5">${f.disbursementDateStr}</p>
            </div>
            <div>
              <p class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">DUE DATE</p>
              <p class="text-xs font-bold text-slate-900 mt-0.5">${f.dueDateStr}</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-0.5">
            <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-center">
              <p class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">TENURE</p>
              <p class="text-xs font-bold text-slate-800 mt-0.5">${f.tenureDays} Days</p>
            </div>
            <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 text-center">
              <p class="text-[9px] font-bold text-slate-400 uppercase tracking-wider">DAILY ROI / PENALTY</p>
              <p class="text-xs font-bold text-slate-800 mt-0.5">${f.dailyRatePercent} / ${f.penalRatePercent}</p>
            </div>
          </div>

          <!-- Live Amount to Pay Till Date breakdown -->
          <div class="bg-slate-50/70 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
            <div class="flex justify-between text-slate-600">
              <span>Principal Amount:</span>
              <span class="font-mono font-bold">${formatINR(f.principal)}</span>
            </div>
            <div class="flex justify-between text-slate-600">
              <span>Regular Interest (${f.regularDays}d @ ${f.dailyRatePercent}):</span>
              <span class="font-mono font-bold text-emerald-700">+${formatINR(f.regularInterest)}</span>
            </div>
            ${f.isOverdue ? `
              <div class="flex justify-between text-red-600">
                <span>Overdue Delay Penalty (${f.overdueDays}d @ 2%/day):</span>
                <span class="font-mono font-bold">+${formatINR(f.overdueInterest)}</span>
              </div>
            ` : ''}
            <div class="flex justify-between border-t border-slate-200 pt-1.5 font-bold">
              <span class="text-slate-800">Total Demand Till Date:</span>
              <span class="font-mono text-rose-700 text-sm">${formatINR(f.currentOutstanding)}</span>
            </div>
          </div>

          <!-- 2. INTERACTIVE WAIVER CONTROLS & PRESET BUTTONS -->
          <div class="space-y-2 pt-1">
            <div class="flex items-center justify-between">
              <label class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Quick Preset Discounts:</label>
              ${this.state.remainingSeconds > 0 ? `
                <span class="waiver-countdown-badge text-[10px] font-mono font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded border border-amber-300 animate-pulse">
                  Expires in: ${timerText}
                </span>
              ` : ''}
            </div>
            <div class="grid grid-cols-5 gap-1.5">
              ${[
                { id: '20', label: '20% Off' },
                { id: '35', label: '35% Off' },
                { id: '50', label: '50% Off' },
                { id: 'principal_only', label: 'Principal Only' },
                { id: 'custom', label: 'Custom' },
              ].map(p => `
                <button type="button" data-preset="${p.id}"
                  class="preset-btn py-1.5 px-1 text-[10px] font-bold rounded-lg border text-center transition-all cursor-pointer ${
                    this.state.selectedPreset === p.id
                      ? 'bg-teal-600 border-teal-600 text-white shadow-xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }">
                  ${p.label}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Real-Time Two-Way Synchronized Inputs -->
          <div class="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Payable Amount (₹)</label>
              <input type="number" min="1" max="${this.state.currentOutstanding}"
                class="payable-input-field w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-teal-600"
                value="${this.state.payableAmount}">
            </div>
            <div>
              <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Discount Waiver (₹)</label>
              <input type="number" min="0" max="${this.state.currentOutstanding}"
                class="waiver-input-field w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-emerald-700 font-mono focus:outline-none focus:ring-1 focus:ring-teal-600"
                value="${this.state.waiverAmount}">
            </div>
          </div>

          <!-- 3. SUPERVISOR AUTHORIZATION INPUT -->
          <div class="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Waiver Reason</label>
              <select class="waiver-reason-select w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-600">
                <option value="Financial / Medical Hardship" ${this.state.waiverReason === 'Financial / Medical Hardship' ? 'selected' : ''}>Financial / Medical Hardship</option>
                <option value="Disputed Interest / Technical Delay" ${this.state.waiverReason === 'Disputed Interest / Technical Delay' ? 'selected' : ''}>Disputed Interest / Delay</option>
                <option value="Loss of Employment" ${this.state.waiverReason === 'Loss of Employment' ? 'selected' : ''}>Loss of Employment</option>
                <option value="OTS Settlement Agreement" ${this.state.waiverReason === 'OTS Settlement Agreement' ? 'selected' : ''}>OTS Settlement Agreement</option>
              </select>
            </div>
            <div>
              <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Supervisor Code</label>
              <input type="text"
                class="supervisor-code-input w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold font-mono text-slate-800 uppercase focus:outline-none focus:ring-1 focus:ring-teal-600"
                placeholder="SUP-CREDIT-9901" value="${this.state.supervisorCode}">
            </div>
          </div>

          <!-- Financial Settlement Summary Display -->
          <div class="bg-teal-50/70 border border-teal-200 rounded-xl p-3.5 flex items-center justify-between">
            <div>
              <p class="text-[9px] font-bold text-teal-800 uppercase tracking-wider">Final Settlement Payable</p>
              <p class="final-payable-display text-lg font-extrabold text-teal-900 font-mono mt-0.5">${formatINR(this.state.payableAmount)}</p>
            </div>
            <div class="text-right">
              <span class="text-[9px] font-bold text-emerald-700 uppercase tracking-wider">Approved Concession</span>
              <p class="calculated-waiver-display text-xs font-extrabold text-emerald-800 font-mono mt-0.5">${formatINR(this.state.waiverAmount)}</p>
            </div>
          </div>

          ${this.state.statusMessage ? `
            <div class="p-2.5 rounded-lg text-xs font-semibold ${this.state.isStatusSuccess ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-200 text-red-800'}">
              ${this.state.statusMessage}
            </div>
          ` : ''}

          <!-- 4. ACTION BUTTONS -->
          <div class="space-y-2 pt-1">
            <button type="button" class="btn-confirm-waiver w-full py-2.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              ${this.state.isLoading ? 'disabled' : ''}>
              ${this.state.isLoading ? `
                <svg class="size-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                </svg>
                <span>Authorizing & Generating Payment Link...</span>
              ` : `
                <span>⚡ Confirm Waiver & Generate PG Link (${formatINR(this.state.payableAmount)})</span>
              `}
            </button>

            ${this.state.activePaymentLink ? `
              <div class="grid grid-cols-2 gap-2 pt-1">
                <button type="button" class="btn-copy-link py-2 px-3 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs">
                  📋 Copy Payment Link
                </button>
                <button type="button" class="btn-whatsapp py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs">
                  💬 Send via WhatsApp
                </button>
              </div>
            ` : ''}
          </div>
        </div>
      `;

      this.bindEvents();
    }

    bindEvents() {
      // Presets
      const presetButtons = this.container.querySelectorAll('.preset-btn');
      presetButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          this.applyPreset(btn.dataset.preset);
        });
      });

      // Inputs
      const payableInput = this.container.querySelector('.payable-input-field');
      if (payableInput) {
        payableInput.addEventListener('input', (e) => this.handlePayableChange(e.target.value));
      }

      const waiverInput = this.container.querySelector('.waiver-input-field');
      if (waiverInput) {
        waiverInput.addEventListener('input', (e) => this.handleWaiverChange(e.target.value));
      }

      const reasonSelect = this.container.querySelector('.waiver-reason-select');
      if (reasonSelect) {
        reasonSelect.addEventListener('change', (e) => {
          this.state.waiverReason = e.target.value;
        });
      }

      const codeInput = this.container.querySelector('.supervisor-code-input');
      if (codeInput) {
        codeInput.addEventListener('input', (e) => {
          this.state.supervisorCode = e.target.value;
        });
      }

      // Actions
      const confirmBtn = this.container.querySelector('.btn-confirm-waiver');
      if (confirmBtn) {
        confirmBtn.addEventListener('click', () => this.generatePaymentLink());
      }

      const copyBtn = this.container.querySelector('.btn-copy-link');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => this.copyPaymentLink());
      }

      const waBtn = this.container.querySelector('.btn-whatsapp');
      if (waBtn) {
        waBtn.addEventListener('click', () => this.sendViaWhatsApp());
      }
    }
  }

  /**
   * PenaltyWaiverModal Popup Widget
   */
  function openPenaltyWaiverModal(loan, onCloseCallback) {
    const existingModal = document.getElementById('global-penalty-waiver-modal');
    if (existingModal) existingModal.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'global-penalty-waiver-modal';
    backdrop.className = 'fixed inset-0 z-[99999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200';

    const cardContainer = document.createElement('div');
    cardContainer.className = 'max-w-lg w-full relative';
    backdrop.appendChild(cardContainer);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'absolute top-4 right-4 z-10 text-slate-400 hover:text-slate-600 bg-white/80 rounded-full p-1 cursor-pointer';
    closeBtn.innerHTML = `
      <svg class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
      </svg>
    `;
    closeBtn.addEventListener('click', () => {
      backdrop.remove();
      if (onCloseCallback) onCloseCallback();
    });
    cardContainer.appendChild(closeBtn);

    document.body.appendChild(backdrop);
    new LoanWaiverCalculatorCard(cardContainer, loan);
  }

  // Expose to window
  window.LoanWaiverCalculatorCard = LoanWaiverCalculatorCard;
  window.openPenaltyWaiverModal = openPenaltyWaiverModal;
  window.calculateLoanFinancials = calculateLoanFinancials;

})(typeof window !== 'undefined' ? window : globalThis);

