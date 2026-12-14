"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGatewayConfig = exports.razorpayWebhookHandler = exports.cashfreeWebhookHandler = exports.verifyRepaymentOrder = exports.createRepaymentOrder = exports.lookupLoan = void 0;
const LoanRepaymentModel_1 = require("../models/LoanRepaymentModel");
const razorpayService_1 = require("../../services/razorpayService");
const cashfreeService_1 = require("../../services/cashfreeService");
const db_1 = __importDefault(require("../../config/db"));

/**
 * 0. Get Public Gateway Config
 */
const getGatewayConfig = async (req, res) => {
    try {
        res.status(200).json({
            status: 'success',
            data: {
                gateway: 'CASHFREE',
                mode: cashfreeService_1.CashfreeService.getEnv(),
                appId: cashfreeService_1.CashfreeService.getAppId(),
                currency: 'INR'
            }
        });
    } catch (error) {
        res.status(500).json({ status: 'error', message: 'Failed to retrieve gateway config' });
    }
};
exports.getGatewayConfig = getGatewayConfig;

/**
 * 1. Lookup Loan for Repayment by Identifier (Loan Number, Mobile, or ID)
 */
const lookupLoan = async (req, res) => {
    try {
        const body = req.body || {};
        const query = req.query || {};
        const params = req.params || {};
        const { identifier, mobile, loanNumber, loanId, mobileNumber } = { ...params, ...query, ...body };
        const target = identifier || loanNumber || mobile || mobileNumber || loanId;

        if (!target) {
            res.status(400).json({ status: 'error', message: 'Loan account number or registered mobile is required' });
            return;
        }

        const loan = await LoanRepaymentModel_1.LoanRepaymentModel.findLoan(target);
        if (!loan) {
            res.status(404).json({ status: 'error', message: 'No active or eligible loan found for this account or mobile number' });
            return;
        }

        if (!loan.loan_account_number) {
            res.status(400).json({
                status: 'error',
                message: 'No official Loan ID assigned to this account yet. A Loan ID must be manually assigned before repayment can be initiated.'
            });
            return;
        }

        const schedules = await LoanRepaymentModel_1.LoanRepaymentModel.getRepaymentSchedule(loan.id);
        const payments = await LoanRepaymentModel_1.LoanRepaymentModel.getPayments(loan.id);
        
        // Calculate total payments already made
        const [totalPaidRows] = await db_1.default.query(
            'SELECT COALESCE(SUM(amount), 0) as total_paid FROM payments WHERE loan_id = ? AND status = "SUCCESS"',
            [loan.id]
        );
        const totalPaid = Number(totalPaidRows[0]?.total_paid || 0);

        const principalAmount = Number(loan.principal_amount || 0);
        const tenureDays = Number(loan.tenure_days || 30);
        const rawRoi = Number(loan.daily_roi || loan.interest_rate || 0.01);
        const dailyRoi = rawRoi > 0.05 ? (rawRoi >= 10 ? (rawRoi / 365) / 100 : rawRoi / 100) : (rawRoi || 0.01);
        const dailyRoiPercent = Number((dailyRoi * 100).toFixed(2));
        const dailyRoiDisplay = `${dailyRoiPercent.toString().replace(/\.00$/, '')}% / day`;

        // Helper to parse dates strictly into local midnight dates
        const parseLocalDate = (dateInput) => {
            if (!dateInput) {
                const now = new Date();
                return new Date(now.getFullYear(), now.getMonth(), now.getDate());
            }
            if (dateInput instanceof Date) {
                return new Date(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate());
            }
            const str = String(dateInput).trim();
            const match = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
            if (match) {
                const year = parseInt(match[1], 10);
                const month = parseInt(match[2], 10) - 1;
                const day = parseInt(match[3], 10);
                return new Date(year, month, day);
            }
            const d = new Date(str);
            return isNaN(d.getTime()) 
                ? new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) 
                : new Date(d.getFullYear(), d.getMonth(), d.getDate());
        };

        // Calculate elapsed days since disbursement:
        // Disbursal day is NOT counted (Day 0 = 0% ROI).
        // Next day onwards, 1% per day standard interest accrues.
        const disbursalDateRaw = loan.disbursement_date || loan.created_at || new Date();
        const disbursalStart = parseLocalDate(disbursalDateRaw);
        const today = new Date();
        const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        
        const maturityDateObj = loan.maturity_date 
            ? parseLocalDate(loan.maturity_date) 
            : new Date(disbursalStart.getTime() + tenureDays * 24 * 60 * 60 * 1000);

        const rawDiffDays = Math.floor((todayStart.getTime() - disbursalStart.getTime()) / (1000 * 60 * 60 * 24));
        const totalTermInterest = Math.round((principalAmount * dailyRoi * tenureDays) * 100) / 100;
        const isOverdue = todayStart.getTime() > maturityDateObj.getTime() && (principalAmount + totalTermInterest - totalPaid) > 0;
        const overdueDays = isOverdue ? Math.max(1, Math.floor((todayStart.getTime() - maturityDateObj.getTime()) / (1000 * 60 * 60 * 24))) : 0;
        const penalInterest = overdueDays > 0 ? Math.round(principalAmount * 0.02 * overdueDays) : 0;

        const elapsedDays = isOverdue ? tenureDays : Math.max(0, Math.min(tenureDays, rawDiffDays));

        // Accrued interest till today based on kitne din huye
        const dailyInterestRupees = Math.round((principalAmount * dailyRoi) * 100) / 100;
        const accruedInterestTillToday = Math.round((dailyInterestRupees * elapsedDays) * 100) / 100;

        const totalMaturityPayable = Math.round((principalAmount + totalTermInterest + Number(loan.fees_amount || 0)) * 100) / 100;
        const accruedRemainingDue = isOverdue
          ? Math.max(0, Math.round((principalAmount + totalTermInterest + penalInterest - totalPaid) * 100) / 100)
          : Math.max(0, Math.round((principalAmount + accruedInterestTillToday - totalPaid) * 100) / 100);

        // Check 1-Hour Waiver from loans, loan_accounts, or leads
        let activeWaiverInfo = null;
        let activeWaiverAmt = 0;
        let isWaiverActive = false;
        let waiverExpiresAtISO = null;
        let waiverRemainingSecs = 0;

        try {
            // Check loan_accounts record
            let loanAccRecord = null;
            const userPhone = loan.mobile || loan.phone || '';
            const userEmail = loan.email || '';
            const loanAccNo = loan.loan_account_number || loan.id || '';
            const [laRows] = await db_1.default.query(
                'SELECT waiver_amount, waiver_expires_at, updated_at FROM loan_accounts WHERE id = ? OR phone = ? OR email = ? ORDER BY id DESC LIMIT 1',
                [loanAccNo, userPhone, userEmail]
            );
            if (Array.isArray(laRows) && laRows.length > 0) {
                loanAccRecord = laRows[0];
            }

            let rawWaiver = 0;
            let rawExpiry = null;
            let rawUpdated = null;

            if (loanAccRecord && Number(loanAccRecord.waiver_amount || 0) > 0) {
                rawWaiver = Number(loanAccRecord.waiver_amount);
                rawExpiry = loanAccRecord.waiver_expires_at || null;
                rawUpdated = loanAccRecord.updated_at || null;
            } else if (loan && Number(loan.waiver_amount || 0) > 0) {
                rawWaiver = Number(loan.waiver_amount);
                rawExpiry = loan.waiver_expires_at || null;
                rawUpdated = loan.updated_at || null;
            }

            if (rawWaiver > 0) {
                const now = new Date();
                const expiryDate = rawExpiry ? new Date(rawExpiry) : new Date(new Date(rawUpdated || now).getTime() + 60 * 60 * 1000);
                if (expiryDate.getTime() > now.getTime()) {
                    isWaiverActive = true;
                    activeWaiverAmt = rawWaiver;
                    waiverRemainingSecs = Math.max(0, Math.floor((expiryDate.getTime() - now.getTime()) / 1000));
                    waiverExpiresAtISO = expiryDate.toISOString();
                    activeWaiverInfo = {
                        amount: rawWaiver,
                        waiver_amount: rawWaiver,
                        original_waiver_amount: rawWaiver,
                        expires_at: waiverExpiresAtISO,
                        waiver_expires_at: waiverExpiresAtISO,
                        is_active: true,
                        remaining_seconds: waiverRemainingSecs,
                        remaining_minutes: Math.ceil(waiverRemainingSecs / 60)
                    };
                }
            }
        } catch (wErr) {
            console.error('[lookupLoan] waiver check warning:', wErr.message);
        }

        const discountedRemainingDue = isWaiverActive
            ? Math.max(0, Math.round((accruedRemainingDue - activeWaiverAmt) * 100) / 100)
            : accruedRemainingDue;

        res.status(200).json({
            status: 'success',
            data: {
                loanId: loan.id,
                loanNumber: loan.loan_account_number,
                borrowerName: `${loan.first_name || loan.name || ''} ${loan.last_name || ''}`.trim() || 'Valued Borrower',
                mobile: loan.mobile,
                email: loan.email || '',
                principalAmount: principalAmount,
                standardInterest: accruedInterestTillToday,
                totalTermInterest: totalTermInterest,
                elapsedDays: elapsedDays,
                feesAmount: Number(loan.fees_amount || 0),
                totalPayable: totalMaturityPayable,
                totalPaid: totalPaid,
                originalTotalDue: accruedRemainingDue,
                totalDue: discountedRemainingDue,
                remainingBalance: discountedRemainingDue,
                waiverAmount: isWaiverActive ? activeWaiverAmt : 0,
                isWaiverActive: isWaiverActive,
                waiverExpiresAt: waiverExpiresAtISO,
                waiverRemainingSeconds: waiverRemainingSecs,
                waiver: activeWaiverInfo,
                activeWaiver: activeWaiverInfo,
                disbursementDate: loan.disbursement_date,
                maturityDate: loan.maturity_date,
                tenureDays: loan.tenure_days,
                isOverdue,
                penalInterest,
                overdueDays,
                dailyRoi: dailyRoiDisplay,
                penalRoi: "2.0% / day (Post Due Date)",
                status: discountedRemainingDue <= 0 ? 'CLOSED' : (isOverdue ? 'OVERDUE' : loan.status),
                repaymentSchedule: schedules,
                payments,
                gateway: 'CASHFREE',
                gatewayMode: cashfreeService_1.CashfreeService.getEnv(),
                gatewayAppId: cashfreeService_1.CashfreeService.getAppId()
            }
        });
    } catch (error) {
        console.error('lookupLoan error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to lookup loan details' });
    }
};
exports.lookupLoan = lookupLoan;

/**
 * 2. Create Razorpay Repayment Order
 */
const createRepaymentOrder = async (req, res) => {
    try {
        const { loanId, amount, identifier, customerName, customerMobile, customerEmail } = req.body;
        const numericAmount = Number(amount);

        if (!numericAmount || numericAmount <= 0) {
            res.status(400).json({ status: 'error', message: 'A valid repayment amount greater than ₹0 is required' });
            return;
        }

        let loan = null;
        if (loanId) {
            loan = await LoanRepaymentModel_1.LoanRepaymentModel.getLoanById(loanId);
        }
        if (!loan && identifier) {
            loan = await LoanRepaymentModel_1.LoanRepaymentModel.findLoan(identifier);
        }

        if (!loan) {
            res.status(404).json({
                status: 'error',
                message: 'Active loan not found. Please ensure the loan has been disbursed and assigned an official Loan ID manually before initiating repayment.'
            });
            return;
        }

        // Layer 9: Order Creation Ownership Check
        const callerUserId = req.user?.userId || req.user?.id || req.userId;
        const callerRole = String(req.user?.role || '').toLowerCase();
        const isStaff = ['admin', 'superadmin', 'telecaller', 'credit', 'operations', 'collection'].includes(callerRole);
        if (callerUserId && !isStaff && loan.user_id && String(callerUserId).trim() !== String(loan.user_id).trim()) {
            res.status(403).json({
                status: 'error',
                code: 'IDOR_ACCESS_DENIED',
                message: 'Access Denied: You cannot create repayment orders for another applicant.'
            });
            return;
        }

        const finalLoanId = loan.id;
        const loanNumber = loan.loan_account_number;
        if (!loanNumber) {
            res.status(400).json({
                status: 'error',
                message: 'No Loan ID assigned to this account. Loan ID must be manually assigned before making a repayment.'
            });
            return;
        }

        const borrowerName = customerName || loan?.name || 'Valued Borrower';
        const mobile = customerMobile || loan?.mobile || '';
        const email = customerEmail || loan?.email || 'customer@friendlysalary.com';

        const cfOrderId = `CF_RP_${finalLoanId}_${Date.now()}`.slice(0, 45);
        const returnUrl = req.body?.returnUrl || undefined;

        const orderResult = await cashfreeService_1.CashfreeService.createOrder({
            orderId: cfOrderId,
            orderAmount: numericAmount,
            orderCurrency: 'INR',
            customerId: loan?.user_id || finalLoanId,
            customerPhone: mobile,
            customerName: borrowerName,
            customerEmail: email,
            returnUrl,
            orderTags: {
                loanId: String(finalLoanId),
                loanNumber: String(loanNumber)
            },
            orderNote: `Friendly Salary Loan Repayment - #${loanNumber}`
        });

        if (!orderResult.success || !orderResult.paymentSessionId) {
            res.status(502).json({
                status: 'error',
                message: orderResult.error || 'Failed to initialize Cashfree payment order'
            });
            return;
        }

        res.status(200).json({
            status: 'success',
            data: {
                gateway: 'CASHFREE',
                mode: cashfreeService_1.CashfreeService.getEnv(),
                appId: cashfreeService_1.CashfreeService.getAppId(),
                orderId: orderResult.orderId,
                paymentSessionId: orderResult.paymentSessionId,
                amount: numericAmount,
                currency: 'INR',
                receipt: cfOrderId,
                loanId: finalLoanId,
                loanNumber: loanNumber,
                borrowerName: borrowerName,
                customerMobile: mobile,
                customerEmail: email
            }
        });
    } catch (error) {
        console.error('createRepaymentOrder error:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to create repayment order' });
    }
};
exports.createRepaymentOrder = createRepaymentOrder;

/**
 * 2b. Create Hosted Razorpay Payment Link (rzp.io)
 */
const createPaymentLinkHandler = async (req, res) => {
    try {
        const { loanId, amount, identifier, customerName, customerMobile, customerEmail } = req.body;
        const numericAmount = Number(amount);

        if (!numericAmount || numericAmount <= 0) {
            res.status(400).json({ status: 'error', message: 'A valid repayment amount greater than ₹0 is required' });
            return;
        }

        let loan = null;
        if (loanId) {
            loan = await LoanRepaymentModel_1.LoanRepaymentModel.getLoanById(loanId);
        }
        if (!loan && identifier) {
            loan = await LoanRepaymentModel_1.LoanRepaymentModel.findLoan(identifier);
        }

        if (!loan) {
            res.status(404).json({
                status: 'error',
                message: 'Active loan not found. Please ensure the loan has been disbursed and assigned an official Loan ID manually.'
            });
            return;
        }

        const finalLoanId = loan.id;
        const loanNumber = loan.loan_account_number;
        if (!loanNumber) {
            res.status(400).json({
                status: 'error',
                message: 'No Loan ID assigned to this account. Loan ID must be manually assigned before generating payment link.'
            });
            return;
        }

        const borrowerName = customerName || loan?.name || 'Valued Borrower';
        const mobile = customerMobile || loan?.mobile || '';
        const email = customerEmail || loan?.email || '';

        const linkResult = await cashfreeService_1.CashfreeService.createPaymentLink({
            amount: numericAmount,
            loanId: finalLoanId,
            loanNumber: loanNumber,
            customerName: borrowerName,
            customerMobile: mobile,
            customerEmail: email
        });

        if (!linkResult.success) {
            res.status(500).json({
                status: 'error',
                message: linkResult.error || 'Failed to generate Cashfree payment link'
            });
            return;
        }

        res.status(200).json({
            status: 'success',
            data: {
                gateway: 'CASHFREE',
                paymentLinkId: linkResult.paymentLinkId,
                paymentUrl: linkResult.shortUrl,
                shortUrl: linkResult.shortUrl,
                amount: numericAmount,
                loanId: finalLoanId,
                loanNumber: loanNumber
            }
        });
    } catch (error) {
        console.error('createPaymentLinkHandler error:', error);
        res.status(500).json({ status: 'error', message: error.message || 'Failed to generate payment link' });
    }
};
exports.createPaymentLinkHandler = createPaymentLinkHandler;

/**
 * 3. Verify Cashfree (or Legacy Razorpay) Repayment Order & Record Payment
 */
const verifyRepaymentOrder = async (req, res) => {
    try {
        const {
            loanId,
            orderId: bodyOrderId,
            order_id: bodyOrderIdSnake,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            amount,
            paymentMethod = 'UPI'
        } = req.body;

        const targetOrderId = bodyOrderId || bodyOrderIdSnake || razorpay_order_id || null;

        if (req.body?.forceSuccess) {
            console.warn('[Payment Security] Client passed forceSuccess bypass flag! Forcing standard verification.');
        }

        if (!targetOrderId && !razorpay_payment_id) {
            res.status(400).json({ status: 'error', message: 'Order ID or Payment reference ID is required for verification' });
            return;
        }

        let isCaptured = false;
        let detectedMethod = paymentMethod;
        let verifiedAmount = Number(amount || 0);
        let txnReference = razorpay_payment_id || targetOrderId;
        let resolvedLoanId = loanId || null;
        let bankReference = null;
        let paymentGroup = null;
        let gatewayRaw = req.body;
        let gatewayLabel = 'Cashfree';

        // 1. Primary path: Verify live status via Cashfree PG REST API
        if (targetOrderId && (!razorpay_payment_id || String(targetOrderId).startsWith('CF_') || String(targetOrderId).startsWith('order_') === false)) {
            const cfOrder = await cashfreeService_1.CashfreeService.getOrderDetails(targetOrderId);
            if (cfOrder?.success && ['PAID'].includes(String(cfOrder.orderStatus || '').toUpperCase())) {
                isCaptured = true;
                verifiedAmount = Number(cfOrder.orderAmount || verifiedAmount || 0);
                gatewayRaw = cfOrder.data;
                if (!resolvedLoanId && cfOrder.data?.order_tags?.loanId) {
                    resolvedLoanId = cfOrder.data.order_tags.loanId;
                }
                const cfPayments = await cashfreeService_1.CashfreeService.getOrderPayments(targetOrderId);
                if (cfPayments?.success && Array.isArray(cfPayments.data)) {
                    const paidTxn = cfPayments.data.find(p => String(p.payment_status || '').toUpperCase() === 'SUCCESS') || cfPayments.data[0];
                    if (paidTxn) {
                        txnReference = String(paidTxn.cf_payment_id || txnReference);
                        verifiedAmount = Number(paidTxn.payment_amount || verifiedAmount || 0);
                        bankReference = paidTxn.bank_reference || null;
                        paymentGroup = paidTxn.payment_group || null;
                        const grp = String(paidTxn.payment_group || '').toUpperCase();
                        if (grp.includes('UPI')) detectedMethod = 'UPI';
                        else if (grp.includes('CARD')) detectedMethod = 'CARD';
                        else if (grp.includes('NET_BANKING') || grp.includes('NB')) detectedMethod = 'BANK_TRANSFER';
                        else detectedMethod = 'UPI';
                        gatewayRaw = paidTxn;
                    }
                }
            }
        }

        // 2. Fallback for legacy Razorpay transactions if razorpay_payment_id explicitly provided
        if (!isCaptured && razorpay_payment_id) {
            gatewayLabel = 'Razorpay';
            if (razorpay_order_id) {
                if (!razorpay_signature) {
                    res.status(400).json({ status: 'error', code: 'SIGNATURE_REQUIRED', message: 'Payment signature required for order verification' });
                    return;
                }
                const isValidSig = razorpayService_1.RazorpayService.verifyPaymentSignature({
                    razorpay_order_id,
                    razorpay_payment_id,
                    razorpay_signature
                });
                if (!isValidSig) {
                    res.status(400).json({ status: 'error', message: 'Invalid payment signature. Verification failed.' });
                    return;
                }
            }
            const livePayment = await razorpayService_1.RazorpayService.fetchPayment(razorpay_payment_id);
            isCaptured = Boolean(livePayment.success && livePayment.payment && ['captured', 'authorized', 'paid'].includes(String(livePayment.payment.status || '').toLowerCase()));
            if (isCaptured && livePayment.payment) {
                const p = livePayment.payment;
                if (p.method) {
                    const m = String(p.method).toUpperCase();
                    if (m === 'UPI') detectedMethod = 'UPI';
                    else if (m === 'CARD') detectedMethod = 'CARD';
                    else if (m === 'NETBANKING') detectedMethod = 'BANK_TRANSFER';
                    else detectedMethod = 'OTHER';
                }
                if (p.amount) verifiedAmount = p.amount / 100;
                gatewayRaw = p;
            }
        }

        if (!isCaptured) {
            res.status(400).json({
                status: 'error',
                code: 'PAYMENT_NOT_CAPTURED',
                message: 'Payment has not been completed or captured yet by Cashfree.'
            });
            return;
        }

        // 3. Find active loan and pending schedule
        let targetLoan = null;
        if (resolvedLoanId) {
            targetLoan = await LoanRepaymentModel_1.LoanRepaymentModel.getLoanById(resolvedLoanId);
        }
        if (!targetLoan && resolvedLoanId) {
            targetLoan = await LoanRepaymentModel_1.LoanRepaymentModel.findLoan(resolvedLoanId);
        }

        if (!targetLoan) {
            res.status(404).json({
                status: 'error',
                message: 'Active loan record not found for payment recording. Please ensure a Loan ID is manually assigned before payment recording.'
            });
            return;
        }

        const validLoanId = targetLoan.id;
        const schedules = await LoanRepaymentModel_1.LoanRepaymentModel.getRepaymentSchedule(validLoanId);
        const pendingSchedule = schedules.find(s => s.status !== 'PAID') || schedules[0];

        // 4. Idempotency: Do not double-insert the same verified transaction
        const [existingPayRows] = await db_1.default.query(
            'SELECT id FROM payments WHERE transaction_reference = ? LIMIT 1',
            [txnReference]
        );
        if (Array.isArray(existingPayRows) && existingPayRows.length > 0) {
            const currentLoanState = await LoanRepaymentModel_1.LoanRepaymentModel.getLoanById(validLoanId);
            res.status(200).json({
                status: 'success',
                message: 'Payment already verified and recorded',
                data: {
                    paymentId: existingPayRows[0].id,
                    transactionReference: txnReference,
                    orderId: targetOrderId,
                    amount: verifiedAmount,
                    waiverAmount: 0,
                    paymentMethod: detectedMethod,
                    paymentDate: new Date().toISOString(),
                    loanClosed: currentLoanState?.status === 'CLOSED',
                    loanStatus: currentLoanState?.status || 'ACTIVE'
                }
            });
            return;
        }

        // 5. Check if an active 1-hour waiver is valid for this loan
        let activeWaiverAmt = 0;
        try {
            let candidateWaiver = Number(targetLoan?.waiver_amount || 0);
            let candidateExpiry = targetLoan?.waiver_expires_at || null;
            let candidateUpdated = targetLoan?.updated_at || new Date();

            const userPhone = targetLoan.mobile || targetLoan.phone || '';
            const userEmail = targetLoan.email || '';
            const loanAccNo = targetLoan.loan_account_number || validLoanId || '';

            const [laRows] = await db_1.default.query(
                'SELECT waiver_amount, waiver_expires_at, updated_at FROM loan_accounts WHERE id = ? OR phone = ? OR email = ? ORDER BY id DESC LIMIT 1',
                [loanAccNo, userPhone, userEmail]
            );
            if (Array.isArray(laRows) && laRows.length > 0) {
                const laWaiver = Number(laRows[0].waiver_amount || 0);
                if (laWaiver > 0) {
                    candidateWaiver = laWaiver;
                    candidateExpiry = laRows[0].waiver_expires_at || null;
                    candidateUpdated = laRows[0].updated_at || new Date();
                }
            }

            const expDate = candidateExpiry ? new Date(candidateExpiry) : new Date(new Date(candidateUpdated).getTime() + 60 * 60 * 1000);
            if (candidateWaiver > 0 && expDate.getTime() > Date.now()) {
                activeWaiverAmt = candidateWaiver;
            }
        } catch (_) {}

        // 6. Record payment in database
        const paymentId = await LoanRepaymentModel_1.LoanRepaymentModel.recordPayment({
            loanId: validLoanId,
            leadId: targetLoan?.lead_id || null,
            userId: targetLoan?.user_id || null,
            repaymentScheduleId: pendingSchedule?.id || null,
            amount: verifiedAmount,
            waiverAmount: activeWaiverAmt,
            paymentMethod: detectedMethod,
            paymentGroup: paymentGroup || detectedMethod,
            bankReference,
            transactionReference: txnReference,
            razorpay_payment_id: gatewayLabel === 'Razorpay' ? txnReference : null,
            razorpay_order_id: targetOrderId,
            razorpay_signature: razorpay_signature || null,
            orderId: targetOrderId,
            rawResponse: gatewayRaw,
            status: 'SUCCESS',
            remarks: `${gatewayLabel} Online Repayment (Order: ${targetOrderId || 'Direct'}${activeWaiverAmt > 0 ? ` | ₹${activeWaiverAmt} 1-Hour Waiver Applied` : ''})`
        });

        // 7. Log activity in panel_logs & webhook_logs
        try {
            if (targetLoan?.lead_id) {
                await db_1.default.query(
                    `INSERT INTO panel_logs (lead_id, panel_name, user_name, action, old_status, new_status, remarks, details)
                     VALUES (?, 'OPERATIONS', ?, 'REPAYMENT_COLLECTED', ?, ?, ?, ?)`,
                    [
                        targetLoan.lead_id,
                        `${gatewayLabel} Gateway`,
                        targetLoan.status || 'ACTIVE',
                        targetLoan.status || 'ACTIVE',
                        `Online repayment of ₹${verifiedAmount} received via ${gatewayLabel} (${txnReference})${activeWaiverAmt > 0 ? ` with ₹${activeWaiverAmt} Waiver Applied` : ''}`,
                        JSON.stringify({
                            paymentId,
                            orderId: targetOrderId,
                            transactionReference: txnReference,
                            amount: verifiedAmount,
                            waiverAmount: activeWaiverAmt,
                            method: detectedMethod,
                            verifiedAt: new Date().toISOString()
                        })
                    ]
                );
            }

            await db_1.default.query(
                `INSERT INTO webhook_logs (
                    event, payment_id, order_id, loan_id, amount, signature_verified, status, action_type, payload, response_msg
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    'site.payment_verified',
                    txnReference,
                    targetOrderId || null,
                    targetLoan.loan_account_number || String(validLoanId),
                    verifiedAmount,
                    1,
                    'SUCCESS',
                    'REPAYMENT_COLLECTED',
                    JSON.stringify(gatewayRaw),
                    `Repayment verified and recorded via ${gatewayLabel}${activeWaiverAmt > 0 ? ` with ₹${activeWaiverAmt} Waiver Applied` : ''}`
                ]
            );
        } catch (logErr) {
            console.error('[verifyRepaymentOrder] log warning:', logErr.message);
        }

        const updatedLoan = await LoanRepaymentModel_1.LoanRepaymentModel.getLoanById(validLoanId);
        const isClosed = updatedLoan?.status === 'CLOSED';

        res.status(200).json({
            status: 'success',
            message: 'Payment verified and recorded successfully',
            data: {
                paymentId,
                transactionReference: txnReference,
                orderId: targetOrderId,
                amount: verifiedAmount,
                waiverAmount: activeWaiverAmt,
                paymentMethod: detectedMethod,
                paymentDate: new Date().toISOString(),
                loanClosed: isClosed,
                loanStatus: updatedLoan?.status || 'ACTIVE'
            }
        });
    } catch (error) {
        console.error('verifyRepaymentOrder error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to verify and record repayment' });
    }
};
exports.verifyRepaymentOrder = verifyRepaymentOrder;

/**
 * 4. Set 1-Hour Waiver for Loan / Customer Account
 */
const setWaiverHandler = async (req, res) => {
    try {
        // Enforce staff/admin authorization
        const staffUser = req.telecaller || req.user;
        const clientKey = req.headers['x-client-signature'];
        const hasValidKey = Boolean(clientKey && process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY);

        if (!staffUser && !hasValidKey) {
            res.status(401).json({
                status: 'error',
                code: 'UNAUTHORIZED_WAIVER_ACTION',
                message: 'Unauthorized: Staff or administrative authentication required to grant settlement waiver.'
            });
            return;
        }

        const { loanId, identifier, waiverAmount, durationMinutes = 60 } = req.body;
        const amount = Number(waiverAmount);
        if (isNaN(amount) || amount < 0) {
            res.status(400).json({ status: 'error', message: 'Valid waiver amount is required' });
            return;
        }

        const targetLoan = (loanId ? await LoanRepaymentModel_1.LoanRepaymentModel.getLoanById(loanId) : null) || 
                           (identifier ? await LoanRepaymentModel_1.LoanRepaymentModel.findLoan(identifier) : null);

        const duration = Number(durationMinutes) || 60;
        const expiryDate = new Date(Date.now() + duration * 60 * 1000);

        if (targetLoan) {
            await db_1.default.query(
                'UPDATE loans SET waiver_amount = ?, waiver_expires_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                [amount, expiryDate, targetLoan.id]
            );
            if (targetLoan.lead_id) {
                await db_1.default.query(
                    'UPDATE leads SET waiver_amount = ?, waiver_expires_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                    [amount, expiryDate, targetLoan.lead_id]
                );
            }
        }

        const searchVal = targetLoan?.loan_account_number || identifier || loanId;
        const searchMobile = targetLoan?.mobile || identifier;
        await db_1.default.query(
            'UPDATE loan_accounts SET waiver_amount = ?, waiver_expires_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? OR phone = ? OR email = ?',
            [amount, expiryDate, searchVal, searchMobile, targetLoan?.email || '']
        );

        res.status(200).json({
            status: 'success',
            message: `Waiver of ₹${amount} granted successfully. Valid for ${duration} minutes (1 hour).`,
            data: {
                waiverAmount: amount,
                waiverExpiresAt: expiryDate.toISOString(),
                durationMinutes: duration,
                expiresInSeconds: duration * 60
            }
        });
    } catch (err) {
        console.error('setWaiverHandler error:', err);
        res.status(500).json({ status: 'error', message: 'Failed to apply waiver' });
    }
};
exports.setWaiverHandler = setWaiverHandler;

/**
 * 4. Razorpay Webhook Handler
 */
const razorpayWebhookHandler = async (req, res) => {
    try {
        const signature = req.headers['x-razorpay-signature'] || req.headers['x-webhook-signature'];
        const event = req.body;

        // Layer 9: Verify HMAC SHA256 Webhook Signature
        const rawBodyStr = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body);
        const isValidSig = signature ? razorpayService_1.RazorpayService.verifyWebhookSignature(rawBodyStr, signature) : false;

        if (!signature || !isValidSig) {
            console.warn('[Razorpay Webhook] Invalid or missing webhook signature rejected!');
            res.status(401).json({ status: 'error', code: 'WEBHOOK_SIGNATURE_INVALID', message: 'Invalid or missing webhook signature' });
            return;
        }

        console.log('[Razorpay Webhook] Verified event received:', event?.event);

        if (event?.event === 'payment.captured' || event?.event === 'order.paid') {
            const payment = event.payload?.payment?.entity;
            const order = event.payload?.order?.entity;
            
            const paymentId = payment?.id;
            const orderId = order?.id || payment?.order_id;
            const amount = payment?.amount ? payment.amount / 100 : (order?.amount ? order.amount / 100 : 0);
            const loanId = payment?.notes?.loanId || order?.notes?.loanId;
            const method = payment?.method ? String(payment.method).toUpperCase() : 'UPI';

            // Layer 9: Query gateway API directly to confirm order actually has PAID/captured status
            if (paymentId) {
                const liveCheck = await razorpayService_1.RazorpayService.fetchPayment(paymentId);
                if (!liveCheck.success || !['captured', 'paid'].includes(String(liveCheck.payment?.status || '').toLowerCase())) {
                    console.warn('[Razorpay Webhook] Gateway live check failed or payment status not captured:', paymentId);
                    res.status(400).json({ status: 'error', code: 'PAYMENT_GATEWAY_UNVERIFIED', message: 'Gateway payment check failed' });
                    return;
                }
            } else if (orderId) {
                const cfCheck = await cashfreeService_1.CashfreeService.getOrderDetails(orderId);
                if (!cfCheck?.success || (cfCheck.orderStatus !== 'PAID' && cfCheck.order_status !== 'PAID')) {
                    console.warn('[Razorpay Webhook] Cashfree order status check failed:', orderId);
                    res.status(400).json({ status: 'error', code: 'PAYMENT_GATEWAY_UNVERIFIED', message: 'Cashfree order check failed' });
                    return;
                }
            }

            // Webhook logging
            try {
                await db_1.default.query(
                    `INSERT INTO webhook_logs (
                        event, payment_id, order_id, loan_id, amount, signature_verified, status, action_type, payload, response_msg
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        event.event,
                        paymentId || null,
                        orderId || null,
                        loanId ? String(loanId) : null,
                        amount,
                        1,
                        'SUCCESS',
                        'REPAYMENT_COLLECTED',
                        JSON.stringify(event),
                        'Razorpay verified webhook event processed successfully'
                    ]
                );
            } catch (whErr) {
                console.error('[Razorpay Webhook] webhook_logs notice:', whErr.message);
            }

            if (paymentId && loanId) {
                // Check if payment is already recorded
                const [existing] = await db_1.default.query(
                    'SELECT id FROM payments WHERE transaction_reference = ? LIMIT 1',
                    [paymentId]
                );

                if (existing.length === 0) {
                    await LoanRepaymentModel_1.LoanRepaymentModel.recordPayment({
                        loanId: Number(loanId) || loanId,
                        amount: Number(amount),
                        paymentMethod: method === 'NETBANKING' ? 'BANK_TRANSFER' : (['UPI','CARD','BANK_TRANSFER'].includes(method) ? method : 'UPI'),
                        transactionReference: paymentId,
                        razorpay_payment_id: paymentId,
                        razorpay_order_id: orderId,
                        orderId: orderId,
                        rawResponse: event,
                        status: 'SUCCESS',
                        remarks: `Razorpay Webhook Auto-Sync (${event.event})`
                    });
                    console.log(`[Razorpay Webhook] Auto-recorded payment ${paymentId} for loan ${loanId}`);
                }
            }
        }

        res.status(200).json({ status: 'success' });
    } catch (error) {
        console.error('[Razorpay Webhook] Error:', error);
        res.status(200).json({ status: 'error', message: error.message });
    }
};
exports.razorpayWebhookHandler = razorpayWebhookHandler;

const cashfreeWebhookHandler = async (req, res) => {
    try {
        if (req.headers['x-razorpay-signature']) {
            return razorpayWebhookHandler(req, res);
        }
        const signature = req.headers['x-webhook-signature'];
        const timestamp = req.headers['x-webhook-timestamp'];
        const rawBodyStr = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {});
        if (!signature || !timestamp || !cashfreeService_1.CashfreeService.verifyWebhookSignature(rawBodyStr, timestamp, signature)) {
            console.warn('[Cashfree Webhook] Invalid or missing signature rejected');
            return res.status(401).json({ status: 'error', code: 'WEBHOOK_SIGNATURE_INVALID', message: 'Invalid Cashfree webhook signature' });
        }

        const event = req.body || {};
        const evType = String(event.type || '').toUpperCase();
        const orderObj = event.data?.order || {};
        const paymentObj = event.data?.payment || {};
        const orderId = orderObj.order_id;
        const cfPaymentId = paymentObj.cf_payment_id ? String(paymentObj.cf_payment_id) : null;
        const amount = Number(paymentObj.payment_amount || orderObj.order_amount || 0);
        const loanId = orderObj.order_tags?.loanId || (orderId && String(orderId).match(/^(?:CF_)?RP_(\d+)_/)?.[1]) || null;

        if ((evType.includes('PAYMENT_SUCCESS') || String(paymentObj.payment_status || '').toUpperCase() === 'SUCCESS') && orderId) {
            const cfCheck = await cashfreeService_1.CashfreeService.getOrderDetails(orderId);
            if (!cfCheck?.success || String(cfCheck.orderStatus || '').toUpperCase() !== 'PAID') {
                return res.status(400).json({ status: 'error', code: 'PAYMENT_GATEWAY_UNVERIFIED', message: 'Cashfree order status check did not confirm PAID' });
            }

            try {
                await db_1.default.query(
                    `INSERT INTO webhook_logs (
                        event, payment_id, order_id, loan_id, amount, signature_verified, status, action_type, payload, response_msg
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        evType || 'PAYMENT_SUCCESS_WEBHOOK',
                        cfPaymentId || orderId,
                        orderId,
                        loanId ? String(loanId) : null,
                        amount,
                        1,
                        'SUCCESS',
                        'REPAYMENT_COLLECTED',
                        JSON.stringify(event),
                        'Cashfree verified webhook processed successfully'
                    ]
                );
            } catch (_) {}

            const txnRef = cfPaymentId || orderId;
            if (txnRef && loanId) {
                const [existing] = await db_1.default.query(
                    'SELECT id FROM payments WHERE transaction_reference = ? LIMIT 1',
                    [txnRef]
                );
                if (existing.length === 0) {
                    const grp = String(paymentObj.payment_group || '').toUpperCase();
                    const method = grp.includes('CARD') ? 'CARD' : (grp.includes('NET_BANKING') ? 'BANK_TRANSFER' : 'UPI');
                    await LoanRepaymentModel_1.LoanRepaymentModel.recordPayment({
                        loanId: Number(loanId) || loanId,
                        amount,
                        paymentMethod: method,
                        paymentGroup: paymentObj.payment_group || method,
                        bankReference: paymentObj.bank_reference || null,
                        transactionReference: txnRef,
                        orderId,
                        rawResponse: event,
                        status: 'SUCCESS',
                        remarks: `Cashfree Webhook Auto-Sync (${evType})`
                    });
                }
            }
        }
        return res.status(200).json({ status: 'success' });
    } catch (error) {
        console.error('[Cashfree Webhook] Error:', error);
        return res.status(200).json({ status: 'error', message: error.message });
    }
};
exports.cashfreeWebhookHandler = cashfreeWebhookHandler;
