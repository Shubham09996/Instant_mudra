import React, { useState, useEffect } from 'react';
import {
  Search,
  IndianRupee,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  QrCode,
  Smartphone,
  Landmark,
  CreditCard,
  Lock,
  ArrowRight,
  RefreshCw,
  Printer,
  Download,
  CheckCheck,
  Zap,
  HelpCircle,
  FileText,
  User,
  Phone,
  Calendar,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import BankLogo from './BankLogo';

export default function Repay() {
  const [identifier, setIdentifier] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [loanData, setLoanData] = useState(null);

  const [paymentAmountType, setPaymentAmountType] = useState('full'); // 'full' | 'custom'
  const [customAmount, setCustomAmount] = useState('');
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [paymentResult, setPaymentResult] = useState(null);

  const isClientLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const injectedApi = (typeof window !== 'undefined' && window.__BACKEND_API_URL__) ? String(window.__BACKEND_API_URL__).replace(/\/+$/, '') : '';
  const API_BASE_URL = injectedApi || (isClientLocal ? 'http://localhost:5000/api' : '/api');
  const CANDIDATE_API_BASES = [API_BASE_URL];

  const apiPaymentCall = async (endpoint, payload) => {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    let lastError = null;

    for (const base of CANDIDATE_API_BASES) {
      try {
        const url = `${base}${cleanEndpoint}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = await res.json();
          if (res.ok && (json.status === 'success' || json.data)) {
            return json;
          }
          if (json && json.message) {
            lastError = new Error(json.message);
            // Server returned explicit error payload, stop falling through to avoid misleading network errors
            break;
          }
        } else {
          const text = await res.text();
          console.warn(`[apiPaymentCall] Non-JSON response from ${url}:`, text ? text.slice(0, 80) : 'empty');
          continue;
        }
      } catch (err) {
        if (!lastError) {
          lastError = err;
        }
        console.warn(`[apiPaymentCall] Notice on ${base}${cleanEndpoint}:`, err?.message || err);
      }
    }

    throw lastError || new Error('Could not connect to payment server. Please check your network connection.');
  };

  const loadCashfreeScript = () => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined') return resolve(false);
      if (window.Cashfree) return resolve(true);
      const existingScript = document.getElementById('cashfree-js-sdk');
      if (existingScript) {
        existingScript.addEventListener('load', () => resolve(true));
        existingScript.addEventListener('error', () => resolve(false));
        return;
      }
      const script = document.createElement('script');
      script.id = 'cashfree-js-sdk';
      script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  // Auto-check if mobile is stored in local storage
  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      const storedMobile = localStorage.getItem('userMobile') || localStorage.getItem('mobile');
      if (storedMobile && !identifier) {
        setIdentifier(storedMobile);
      }
    }
  }, []);

  const handleLookupLoan = async (e) => {
    if (e) e.preventDefault();
    const cleanId = String(identifier || '').trim();
    if (!cleanId) {
      setLookupError('Please enter your registered mobile number or Loan Account Number');
      return;
    }

    setLookingUp(true);
    setLookupError('');
    setLoanData(null);
    setPaymentSuccess(false);

    try {
      const json = await apiPaymentCall('/payments/lookup', {
        identifier: cleanId,
        mobile: cleanId,
        loanNumber: cleanId
      });

      if (!json || json.status !== 'success' || !json.data) {
        throw new Error(json?.message || 'No active loan account found for this number or loan ID.');
      }

      setLoanData(json.data);
      if (json.data.totalDue > 0) {
        setCustomAmount(String(json.data.totalDue));
      }
    } catch (err) {
      console.error('Lookup error:', err);
      setLookupError(err.message || 'Unable to find active loan account.');
    } finally {
      setLookingUp(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const returnedOrderId = params.get('order_id');
    if (!returnedOrderId) return;

    params.delete('order_id');
    const cleanSearch = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`);

    setPaymentProcessing(true);
    apiPaymentCall('/payments/verify-order', {
      orderId: returnedOrderId,
      paymentMethod: 'Cashfree Return Redirect'
    })
      .then((verifyJson) => {
        if (verifyJson?.data) {
          setPaymentResult({
            paymentId: verifyJson.data.transactionReference || returnedOrderId,
            orderId: verifyJson.data.orderId || returnedOrderId,
            amount: verifyJson.data.amount || 0,
            date: verifyJson.data.paymentDate || new Date().toISOString(),
            method: verifyJson.data.paymentMethod || 'Cashfree Payment Gateway',
            loanClosed: Boolean(verifyJson.data.loanClosed)
          });
          setPaymentSuccess(true);
        }
      })
      .catch((err) => {
        setPaymentError(err?.message || 'Unable to verify Cashfree payment.');
      })
      .finally(() => {
        setPaymentProcessing(false);
      });
  }, []);

  const handlePayViaCashfree = async () => {
    if (!loanData) return;
    const totalDue = Number(loanData.totalDue || loanData.totalPayable || 0);
    const rawAmt = paymentAmountType === 'full' ? totalDue : Number(customAmount || totalDue);
    const payAmount = Math.max(1, Math.round(Number(rawAmt)));

    if (!payAmount || isNaN(payAmount) || payAmount < 1) {
      setPaymentError('Please enter a valid repayment amount of at least ₹1');
      return;
    }

    setPaymentProcessing(true);
    setPaymentError('');

    try {
      const isLoaded = await loadCashfreeScript();
      if (!isLoaded || !window.Cashfree) {
        throw new Error('Could not load Cashfree payment gateway checkout library.');
      }

      const json = await apiPaymentCall('/payments/create-order', {
        loanId: loanData.loanId,
        identifier: loanData.loanNumber || loanData.mobile || '',
        amount: payAmount,
        customerName: loanData.borrowerName,
        customerMobile: loanData.mobile,
        customerEmail: loanData.email || 'customer@friendlysalary.com',
        returnUrl: `${window.location.origin}/repay?order_id={order_id}`
      });

      if (!json || json.status !== 'success' || !json.data?.paymentSessionId) {
        throw new Error(json?.message || 'Failed to create Cashfree repayment order.');
      }

      const orderData = json.data;
      const cashfree = window.Cashfree({
        mode: orderData.mode === 'sandbox' ? 'sandbox' : 'production'
      });

      const checkoutResult = await cashfree.checkout({
        paymentSessionId: orderData.paymentSessionId,
        redirectTarget: '_modal'
      });

      if (checkoutResult?.error) {
        setPaymentError(checkoutResult.error?.message || 'Payment cancelled or failed.');
        return;
      }

      if (checkoutResult?.paymentDetails || checkoutResult?.redirect === undefined) {
        const verifyJson = await apiPaymentCall('/payments/verify-order', {
          loanId: loanData.loanId,
          orderId: orderData.orderId,
          amount: payAmount,
          paymentMethod: 'Cashfree Online'
        });

        setPaymentResult({
          paymentId: verifyJson?.data?.transactionReference || orderData.orderId,
          orderId: orderData.orderId,
          amount: verifyJson?.data?.amount || payAmount,
          date: verifyJson?.data?.paymentDate || new Date().toISOString(),
          method: verifyJson?.data?.paymentMethod || 'Cashfree Payment Gateway',
          loanClosed: Boolean(verifyJson?.data?.loanClosed || (payAmount >= totalDue))
        });
        setPaymentSuccess(true);
      }
    } catch (err) {
      console.error('Cashfree payment error:', err);
      setPaymentError(err.message || 'Failed to initialize Cashfree payment.');
    } finally {
      setPaymentProcessing(false);
    }
  };

  const handlePrintReceipt = () => {
    if (!loanData || !paymentResult) return;
    const printWin = window.open('', '_blank', 'width=800,height=900');
    if (!printWin) {
      alert('Please enable popups to print your receipt.');
      return;
    }

    const rAmt = Number(paymentResult.amount || 0).toLocaleString('en-IN');
    const rDate = new Date(paymentResult.date).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const rRef = paymentResult.paymentId || `TXN-${Date.now()}`;

    const html = `<!DOCTYPE html>
<html>
<head>
  <title>Friendly Salary Repayment Receipt - ${rRef}</title>
  <style>
    body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 40px; color: #0f172a; background: #fff; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0d9488; padding-bottom: 20px; }
    .logo-text { font-size: 26px; font-weight: 900; color: #0d9488; }
    .sub-text { font-size: 11px; color: #64748b; }
    .title-box { background: #fdf2f9; border: 1px solid #f7cde9; border-radius: 12px; padding: 16px; margin: 24px 0; text-align: center; }
    .title { font-size: 18px; font-weight: bold; color: #115e59; margin: 0; }
    .table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    .table td { padding: 12px 14px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    .table td:first-child { color: #64748b; width: 40%; font-weight: 600; }
    .table td:last-child { font-weight: bold; color: #0f172a; }
    .amount-row td { background: #f8fafc; font-size: 16px; color: #059669 !important; }
    .footer { margin-top: 40px; border-top: 1px dashed #cbd5e1; padding-top: 20px; font-size: 11px; color: #64748b; text-align: center; }
    .badge { display: inline-block; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; padding: 4px 12px; border-radius: 9999px; font-weight: bold; font-size: 12px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo-text">Friendly Salary</div>
      <div class="sub-text">Digital Lending Platform &bull; Friendly Salary Finance</div>
    </div>
    <div style="text-align: right;">
      <span class="badge">✓ PAYMENT VERIFIED</span>
      <div class="sub-text" style="margin-top: 6px;">Receipt #${rRef.slice(-8)}</div>
    </div>
  </div>

  <div class="title-box">
    <h1 class="title">OFFICIAL LOAN REPAYMENT RECEIPT</h1>
    <div class="sub-text" style="margin-top: 4px;">Electronic Confirmation of Direct Settlement</div>
  </div>

  <table class="table">
    <tr>
      <td>Borrower Name</td>
      <td>${loanData.borrowerName}</td>
    </tr>
    <tr>
      <td>Loan Account Number</td>
      <td>${loanData.loanNumber}</td>
    </tr>
    <tr>
      <td>Registered Mobile Number</td>
      <td>+91 ${loanData.mobile}</td>
    </tr>
    <tr>
      <td>Payment Reference (Cashfree ID)</td>
      <td style="font-family: monospace;">${rRef}</td>
    </tr>
    <tr>
      <td>Payment Date &amp; Time</td>
      <td>${rDate}</td>
    </tr>
    <tr>
      <td>Payment Channel</td>
      <td>${paymentResult.method || 'Cashfree Payment Gateway'}</td>
    </tr>
    <tr class="amount-row">
      <td><strong>Amount Paid (INR)</strong></td>
      <td><strong>₹${rAmt}</strong></td>
    </tr>
    <tr>
      <td>Payment Status</td>
      <td style="color: #059669;">SUCCESS &bull; SETTLED</td>
    </tr>
  </table>

  <div style="margin: 30px 0; padding: 14px; background: #f1f5f9; border-radius: 10px; font-size: 11px; color: #475569;">
    <strong>Credit Bureau Reporting Notice:</strong> This repayment has been recorded in Friendly Salary's core ledger and will be reported to TransUnion CIBIL, Experian, and CRIF High Mark to positively boost your credit profile.
  </div>

  <div class="footer">
    <p>This is a computer-generated official receipt and requires no physical signature.<br/>Friendly Salary &bull; Support: support@friendlysalary.com &bull; Helpline: +91 7669100120</p>
    <button class="no-print" onclick="window.print()" style="margin-top: 15px; padding: 10px 24px; background: #0f172a; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">Print / Save as PDF</button>
  </div>
</body>
</html>`;
    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-20 font-sans">
      
      {/* Hero Banner */}
      <section className="bg-gradient-to-r from-[#040b29] via-[#1a0833] to-[#0d9488] text-white py-14 px-4 sm:px-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-white/5 blur-[120px] pointer-events-none" />
        <div className="max-w-5xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-white/10 border border-white/20 text-emerald-300 text-xs font-bold mb-4">
            <Zap className="w-3.5 h-3.5" />
            <span>INSTANT CASHFREE PAYMENT GATEWAY</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight font-heading">
            Repay Your Friendly Salary Loan
          </h1>
          <p className="text-white/80 text-sm sm:text-base mt-3 max-w-2xl mx-auto leading-relaxed">
            Enter your registered mobile number or Loan Account Number to view your outstanding balance and make an instant, secure repayment.
          </p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 -mt-8 relative z-20">
        
        {/* Step 1: Search Form Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xl mb-8">
          <h2 className="text-base font-extrabold text-slate-900 mb-1 flex items-center gap-2 font-heading">
            <Search className="w-5 h-5 text-[#0d9488]" />
            <span>Find Your Active Loan Account</span>
          </h2>
          <p className="text-xs text-slate-500 mb-6 font-medium">
            Search using your 10-digit mobile number or Loan ID (e.g. LN-123456)
          </p>

          <form onSubmit={handleLookupLoan} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <span className="absolute left-4 top-3.5 text-slate-400 font-bold text-sm">#</span>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter 10-digit mobile or Loan Account Number"
                className="w-full pl-9 pr-4 py-3 text-sm font-bold rounded-2xl border border-slate-300 focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20 outline-none transition-all shadow-xs"
              />
            </div>
            <button
              type="submit"
              disabled={lookingUp}
              className="px-8 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-[#0d9488] text-white font-extrabold text-sm hover:opacity-95 transition-all shadow-md shadow-[#0d9488]/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
            >
              {lookingUp ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <span>Lookup Loan</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {lookupError && (
            <div className="mt-4 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-semibold">{lookupError}</span>
            </div>
          )}
        </div>

        {/* Step 2: Payment Success Screen */}
        {paymentSuccess && paymentResult && (
          <div className="bg-white rounded-3xl p-8 border border-emerald-200 shadow-xl text-center mb-8 animate-in zoom-in-95">
            <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4 animate-bounce">
              <CheckCheck className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-black text-slate-900 font-heading">
              Repayment Successful!
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Your payment has been verified by Razorpay and settled directly to your loan account.
            </p>

            <div className="mt-6 p-6 rounded-2xl bg-emerald-50/80 border border-emerald-200 max-w-lg mx-auto text-left text-xs space-y-3">
              <div className="flex justify-between">
                <span className="text-slate-600 font-medium">Borrower Name</span>
                <span className="font-bold text-slate-900">{loanData?.borrowerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 font-medium">Loan Account Number</span>
                <span className="font-mono font-bold text-slate-900">{loanData?.loanNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 font-medium">Cashfree Payment ID</span>
                <span className="font-mono font-bold text-slate-900">{paymentResult.paymentId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 font-medium">Amount Paid</span>
                <span className="font-black text-emerald-700 text-base font-num">₹{Number(paymentResult.amount).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-emerald-200">
                <span className="text-slate-600 font-medium">Loan Status</span>
                <span className="font-bold text-emerald-800">
                  {paymentResult.loanClosed ? 'CLOSED &bull; FULLY REPAID' : 'ACTIVE &bull; PARTIAL PAYMENT CREDITED'}
                </span>
              </div>
            </div>

            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center max-w-md mx-auto">
              <button
                onClick={handlePrintReceipt}
                className="flex-1 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-emerald-600/20"
              >
                <Printer className="w-4 h-4" />
                <span>Print Official Receipt</span>
              </button>
              <a
                href="/loan-dashboard"
                className="flex-1 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all text-center"
              >
                <span>Go to Loan Dashboard</span>
              </a>
            </div>
          </div>
        )}

        {/* Step 3: Loan Details & Cashfree Checkout Card */}
        {loanData && !paymentSuccess && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xl mb-8 space-y-6 animate-in fade-in">
            
            {/* Header info */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-100 gap-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#0d9488] bg-teal-50 px-3 py-1 rounded-full border border-teal-200">
                  Active Loan Record
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-2 font-heading">
                  {loanData.borrowerName}
                </h3>
                <p className="text-xs text-slate-500 mt-1 font-mono">
                  Account: <strong>{loanData.loanNumber}</strong> &bull; Registered Mobile: +91 {loanData.mobile}
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-right sm:text-right">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">Total Outstanding Balance</span>
                <span className="text-2xl font-black text-slate-900 font-num text-emerald-700 block mt-0.5">
                  ₹{Number(loanData.totalDue || loanData.totalPayable).toLocaleString('en-IN')}
                </span>
                <span className="text-[10px] text-slate-400 font-medium">0% Prepayment Charges</span>
              </div>
            </div>

            {/* Breakdown table */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 text-[10px] font-bold uppercase block">Principal Amount</span>
                <span className="font-extrabold text-slate-900 font-num text-sm mt-0.5 block">
                  ₹{Number(loanData.principalAmount).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 text-[10px] font-bold uppercase block">Accrued ROI ({loanData.dailyRoi || '1%/day'})</span>
                <span className="font-extrabold text-slate-900 font-num text-sm mt-0.5 block">
                  ₹{Number(loanData.standardInterest || 0).toLocaleString('en-IN')} <span className="text-[10px] text-slate-400 font-normal">({loanData.elapsedDays || 1}d)</span>
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 text-[10px] font-bold uppercase block">Penal Charges</span>
                <span className="font-extrabold text-rose-600 font-num text-sm mt-0.5 block">
                  ₹{Number(loanData.penalInterest || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 text-[10px] font-bold uppercase block">Amount Paid So Far</span>
                <span className="font-extrabold text-emerald-700 font-num text-sm mt-0.5 block">
                  ₹{Number(loanData.totalPaid || 0).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Amount Selection */}
            <div>
              <label className="text-xs font-black uppercase tracking-wider text-slate-700 block mb-3 font-display">
                Select Repayment Amount
              </label>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentAmountType('full')}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    paymentAmountType === 'full'
                      ? 'border-[#0d9488] bg-teal-50 text-[#115e59] ring-2 ring-[#0d9488]/20 shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-[10px] font-bold block uppercase tracking-wider font-display">
                    Full Outstanding Settlement
                  </span>
                  <span className="text-lg font-black block mt-0.5 font-num">
                    ₹{Number(loanData.totalDue || loanData.totalPayable).toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-emerald-700 font-bold block mt-1">✓ Closes Loan Instantly</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentAmountType('custom')}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    paymentAmountType === 'custom'
                      ? 'border-[#0d9488] bg-teal-50 text-[#115e59] ring-2 ring-[#0d9488]/20 shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-[10px] font-bold block uppercase tracking-wider font-display">
                    Custom Partial Repayment
                  </span>
                  <span className="text-lg font-black block mt-0.5 font-heading">
                    Custom Amount
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium block mt-1">Pay any partial installment</span>
                </button>
              </div>

              {paymentAmountType === 'custom' && (
                <div className="mt-3">
                  <div className="relative">
                    <span className="absolute left-4 top-3 text-slate-500 font-bold">₹</span>
                    <input
                      type="number"
                      placeholder="Enter amount (Min ₹1)"
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      className="w-full pl-8 pr-4 py-3 text-sm font-bold rounded-2xl border border-slate-300 focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20 outline-none font-num"
                    />
                  </div>
                </div>
              )}
            </div>

            {paymentError && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-semibold">{paymentError}</span>
              </div>
            )}

            {/* Payment Channel Highlights */}
            <div className="p-4.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-purple-100 text-[#0d9488] flex items-center justify-center font-bold">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-bold text-slate-900">Supported Repayment Modes</p>
                  <p className="text-[11px] text-slate-500">Google Pay, PhonePe, Paytm, CRED, UPI QR, Net Banking, Debit/Credit Cards</p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                Live Cashfree PG Escrow
              </span>
            </div>

            {/* CTA Button */}
            <button
              type="button"
              disabled={paymentProcessing}
              onClick={handlePayViaCashfree}
              className="w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wider text-white bg-gradient-to-r from-emerald-600 via-[#0d9488] to-[#0c163b] hover:opacity-95 shadow-xl shadow-[#0d9488]/25 transition-all flex items-center justify-center gap-2 cursor-pointer font-display disabled:opacity-60"
            >
              {paymentProcessing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Connecting to Cashfree...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>
                    Pay ₹{(paymentAmountType === 'full' ? Number(loanData.totalDue || loanData.totalPayable) : Number(customAmount || 0)).toLocaleString('en-IN')} via Cashfree
                  </span>
                </>
              )}
            </button>

            <p className="text-[11px] text-slate-400 text-center flex items-center justify-center gap-1.5 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>256-Bit SSL Encrypted &bull; Direct Cashfree NBFC Escrow &bull; CIBIL Reporting Active</span>
            </p>

          </div>
        )}

        {/* Benefits & Safety Section */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs mt-6">
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 mb-2" />
            <h4 className="font-bold text-slate-900 text-sm">Instant Credit Score Boost</h4>
            <p className="text-slate-500 mt-1 leading-relaxed">
              On-time loan repayments are automatically reported to TransUnion CIBIL, Equifax, and Experian.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
            <Zap className="w-5 h-5 text-[#0d9488] mb-2" />
            <h4 className="font-bold text-slate-900 text-sm">Unlock Higher Limits</h4>
            <p className="text-slate-500 mt-1 leading-relaxed">
              Closing your loan opens pre-approved higher limits up to ₹2,00,000 with zero re-verification.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
            <ShieldCheck className="w-5 h-5 text-indigo-600 mb-2" />
            <h4 className="font-bold text-slate-900 text-sm">Instant Repayment Receipt</h4>
            <p className="text-slate-500 mt-1 leading-relaxed">
              Get an instant official digital payment receipt and statement confirmation upon settling your loan balance.
            </p>
          </div>
        </div>

      </div>

    </div>
  );
}
