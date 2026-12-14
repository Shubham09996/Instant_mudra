"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoanRepaymentModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const crypto_1 = __importDefault(require("crypto"));

class LoanRepaymentModel {
    /**
     * Create disbursed loan in loans table
     * Requires explicit loanAccountNumber provided manually
     */
    static async createDisbursedLoan(data) {
        const loanAccountNumber = data.loanAccountNumber || data.loan_account_number || data.loanId || data.loan_id;
        if (!loanAccountNumber || String(loanAccountNumber).trim() === '') {
            throw new Error('Loan ID / Loan Account Number must be manually provided. System auto-generation is disabled.');
        }

        const principalAmount = Number(data.principalAmount || data.amount || 0);
        const dailyRoi = 0.01; // 1% per day fixed standard ROI
        const penalDailyRoi = 0.02; // 2% per day overdue penal ROI
        const tenureDays = Number(data.tenureDays || 30);
        const interestAmount = Number(data.interestAmount || Math.round(principalAmount * dailyRoi * tenureDays));
        const feesAmount = Number(data.feesAmount || 0);
        const totalPayable = principalAmount + interestAmount + feesAmount;

        const leadId = data.leadId || data.applicationId || null;
        const userId = data.userId || data.customerId || 1;

        const [result] = await db_1.default.query(
            `INSERT INTO loans (
                loan_account_number, lead_id, user_id,
                principal_amount, interest_amount, fees_amount, total_payable,
                tenure_days, interest_rate, disbursement_date, maturity_date,
                status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY), 'ACTIVE')`,
            [
                loanAccountNumber,
                leadId,
                userId,
                principalAmount,
                interestAmount,
                feesAmount,
                totalPayable,
                tenureDays,
                dailyRoi,
                tenureDays
            ]
        );
        const loanId = result.insertId;

        // Update lead status and loan_id to DISBURSED
        if (leadId) {
            try {
                await db_1.default.query('UPDATE leads SET status = "DISBURSED", loan_id = ? WHERE id = ?', [loanAccountNumber, leadId]);
            } catch (_) {}
        }

        return { loanId, loanAccountNumber, uuid: loanAccountNumber, totalPayable };
    }

    /**
     * Get loan by lead or application
     */
    static async getLoanByApplication(leadOrAppId) {
        if (!leadOrAppId) return null;
        const [rows] = await db_1.default.query('SELECT * FROM loans WHERE lead_id = ? OR loan_account_number = ? ORDER BY id DESC LIMIT 1', [leadOrAppId, leadOrAppId]);
        return rows.length > 0 ? rows[0] : null;
    }

    /**
     * Get loan by ID
     */
    static async getLoanById(loanId) {
        if (!loanId) return null;
        const [rows] = await db_1.default.query(
            `SELECT l.*, u.name, u.name as first_name, '' as last_name,
                    COALESCE(u.mobile_number, u.phone) as mobile, u.email,
                    l.total_payable as total_due
             FROM loans l
             LEFT JOIN users u ON l.user_id = u.id
             WHERE l.id = ? OR l.loan_account_number = ? OR l.lead_id = ?
             ORDER BY l.id DESC
             LIMIT 1`,
            [loanId, loanId, loanId]
        );
        if (rows.length > 0) return rows[0];

        // Fallback check in leads table
        const [leadRows] = await db_1.default.query(
            `SELECT ld.id as lead_id, ld.id, ld.loan_id as loan_account_number, ld.user_id,
                    COALESCE(ld.approved_amount, ld.requested_amount, 0) as principal_amount,
                    30 as tenure_days,
                    0.01 as daily_roi,
                    ld.created_at as disbursement_date, NULL as maturity_date,
                    ld.status, 0 as fees_amount, 0 as interest_amount, COALESCE(ld.approved_amount, ld.requested_amount, 0) as total_payable,
                    u.name, u.name as first_name, '' as last_name,
                    COALESCE(ld.mobile, u.mobile_number, u.phone) as mobile, COALESCE(ld.email, u.email) as email
             FROM leads ld
             LEFT JOIN users u ON ld.user_id = u.id
             WHERE ld.id = ? OR ld.loan_id = ? OR ld.lead_number = ?
             ORDER BY ld.id DESC
             LIMIT 1`,
            [loanId, loanId, loanId]
        );
        if (leadRows.length > 0) return leadRows[0];
        return null;
    }

    /**
     * Get loan by account number, lead_number, or mobile
     */
    static async findLoan(identifier) {
        if (!identifier) return null;
        const clean = String(identifier).trim();
        const cleanMobile = clean.replace(/\D/g, '').slice(-10);

        const [rows] = await db_1.default.query(
            `SELECT l.*, COALESCE(ld.name, u.name) as name, COALESCE(ld.name, u.name) as first_name, '' as last_name,
                    COALESCE(ld.mobile, u.mobile_number, u.phone) as mobile, COALESCE(ld.email, u.email) as email,
                    l.total_payable as total_due
             FROM loans l
             LEFT JOIN users u ON l.user_id = u.id
             LEFT JOIN leads ld ON l.lead_id = ld.id
             WHERE l.loan_account_number = ? 
                OR l.id = ? 
                OR l.lead_id = ?
                OR ld.loan_id = ?
                OR ld.lead_number = ?
                OR ld.mobile = ?
                OR ld.mobile LIKE ?
                OR u.mobile_number = ? 
                OR u.phone = ?
                OR u.mobile_number LIKE ?
             ORDER BY l.id DESC
             LIMIT 1`,
            [clean, clean, clean, clean, clean, cleanMobile, `%${cleanMobile}`, cleanMobile, cleanMobile, `%${cleanMobile}`]
        );
        if (rows.length > 0) return rows[0];

        // Also check if lead has loan_id assigned or matches identifier
        const [leadRows] = await db_1.default.query(
            `SELECT ld.id as lead_id, ld.loan_id as loan_account_number, ld.user_id,
                    COALESCE(ld.approved_amount, ld.requested_amount, 0) as principal_amount,
                    30 as tenure_days,
                    0.01 as daily_roi,
                    ld.created_at as disbursement_date, NULL as maturity_date,
                    ld.status, 0 as fees_amount, 0 as interest_amount, COALESCE(ld.approved_amount, ld.requested_amount, 0) as total_payable,
                    COALESCE(ld.name, u.name) as name, COALESCE(ld.name, u.name) as first_name, '' as last_name,
                    COALESCE(ld.mobile, u.mobile_number) as mobile, COALESCE(ld.email, u.email) as email
             FROM leads ld
             LEFT JOIN users u ON ld.user_id = u.id
             WHERE (ld.loan_id = ? OR ld.lead_number = ? OR ld.id = ? OR ld.mobile = ? OR ld.mobile LIKE ? OR u.mobile_number = ? OR u.phone = ?)
             ORDER BY ld.id DESC
             LIMIT 1`,
            [clean, clean, clean, cleanMobile, `%${cleanMobile}`, cleanMobile, cleanMobile]
        );
        if (leadRows.length > 0) {
            const lr = leadRows[0];
            const [existingLoans] = await db_1.default.query(
                'SELECT * FROM loans WHERE lead_id = ? OR loan_account_number = ? OR user_id = ? ORDER BY id DESC LIMIT 1',
                [lr.lead_id, lr.loan_account_number, lr.user_id]
            );
            if (existingLoans.length > 0) {
                const el = existingLoans[0];
                return {
                    ...el,
                    name: lr.name,
                    first_name: lr.first_name,
                    last_name: lr.last_name,
                    mobile: lr.mobile,
                    email: lr.email
                };
            }
            return {
                id: lr.lead_id,
                lead_id: lr.lead_id,
                loan_account_number: lr.loan_account_number,
                user_id: lr.user_id,
                principal_amount: lr.principal_amount,
                tenure_days: lr.tenure_days,
                daily_roi: lr.daily_roi,
                disbursement_date: lr.disbursement_date,
                maturity_date: lr.maturity_date,
                status: lr.status,
                name: lr.name,
                mobile: lr.mobile,
                email: lr.email,
                total_payable: lr.total_payable || lr.principal_amount
            };
        }
        return null;
    }

    /**
     * Get repayment schedules for a loan
     */
    static async getRepaymentSchedule(loanId) {
        const [rows] = await db_1.default.query('SELECT * FROM loans WHERE id = ? LIMIT 1', [loanId]);
        if (rows.length === 0) return [];
        const l = rows[0];

        // Check overdue calculation (2% per day for overdue days)
        const dueDate = new Date(l.maturity_date);
        const today = new Date();
        const isOverdue = today > dueDate && l.status !== 'CLOSED' && l.status !== 'REPAID';
        const overdueDays = isOverdue ? Math.max(0, Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24))) : 0;
        const penalInterest = overdueDays > 0 ? Math.round(Number(l.principal_amount) * 0.02 * overdueDays) : 0;
        const totalDue = Number(l.total_payable) + penalInterest;

        return [{
            id: l.id,
            loan_id: l.id,
            installment_number: 1,
            due_date: l.maturity_date,
            principal_due: l.principal_amount,
            interest_due: l.interest_amount,
            penal_interest_due: penalInterest,
            overdue_days: overdueDays,
            fees_due: l.fees_amount,
            total_due: totalDue,
            amount_paid: 0,
            status: l.status === 'CLOSED' ? 'PAID' : (isOverdue ? 'OVERDUE' : 'PENDING')
        }];
    }

    /**
     * Record a payment in payments and loan_repayments tables & update collections / loans / leads
     */
    static async recordPayment(data) {
        const amount = Number(data.amount || 0);
        const validMethods = ['UPI', 'BANK_TRANSFER', 'CASH', 'CARD', 'NACH', 'OTHER'];
        const inputMethod = String(data.paymentMethod || 'UPI').toUpperCase();
        const method = validMethods.includes(inputMethod) ? inputMethod : 'UPI';
        const txnRef = data.transactionReference || data.reference || data.razorpay_payment_id || null;

        // 1. Insert into payments table
        const [payResult] = await db_1.default.query(
            `INSERT INTO payments (
                loan_id, lead_id, amount,
                payment_method, transaction_reference, payment_date,
                status, remarks, created_by
            ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?)`,
            [
                data.loanId,
                data.leadId || null,
                amount,
                method,
                txnRef,
                data.status || 'SUCCESS',
                data.remarks || 'Payment recorded',
                data.createdBy || null
            ]
        );
        const paymentRecordId = payResult.insertId;

        // 2. Fetch loan and user details for secondary table updates
        if (data.status === 'SUCCESS' && data.loanId) {
            try {
                const [loanRows] = await db_1.default.query(
                    `SELECT l.*, l.loan_account_number as loan_acc, ld.lead_number
                     FROM loans l
                     LEFT JOIN leads ld ON l.lead_id = ld.id
                     WHERE l.id = ? LIMIT 1`,
                    [data.loanId]
                );

                const currentLoan = loanRows.length > 0 ? loanRows[0] : null;
                const loanAccNo = currentLoan?.loan_acc || currentLoan?.loan_account_number || String(data.loanId);
                const leadNum = currentLoan?.lead_number || null;
                const userId = currentLoan?.user_id || data.userId || null;
                const totalPayable = Number(currentLoan?.total_payable || 0);

                // Calculate cumulative paid
                const [totalRows] = await db_1.default.query(
                    'SELECT COALESCE(SUM(amount), 0) as paid_total FROM payments WHERE loan_id = ? AND status = "SUCCESS"',
                    [data.loanId]
                );
                const totalPaid = Number(totalRows[0]?.paid_total || 0);
                const waiverAmt = Number(data.waiverAmount || 0);
                const remainingBal = Math.max(0, totalPayable - totalPaid - waiverAmt);
                const isFullyClosed = totalPayable > 0 && (totalPaid + waiverAmt) >= totalPayable;
                const paymentType = isFullyClosed ? 'FULL_CLOSURE' : 'PARTIAL';

                // 3. Insert into loan_repayments table
                try {
                    const rawPayload = typeof data.rawResponse === 'object' 
                        ? JSON.stringify(data.rawResponse) 
                        : (data.rawResponse || JSON.stringify({
                            paymentRecordId,
                            amount,
                            method,
                            txnRef,
                            orderId: data.orderId || data.razorpay_order_id || null,
                            recordedAt: new Date().toISOString()
                        }));

                    await db_1.default.query(
                        `INSERT INTO loan_repayments (
                            user_id, loan_id, order_id, payment_session_id, razorpay_order_id, razorpay_payment_id,
                            razorpay_signature, amount, currency, payment_method, payment_group, bank_reference,
                            payment_message, status, payment_time, raw_response, waiver_amount, payment_type, balance_after_payment
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?)`,
                        [
                            userId,
                            loanAccNo,
                            data.orderId || data.razorpay_order_id || null,
                            data.orderId || data.razorpay_order_id || null,
                            data.razorpay_order_id || data.orderId || null,
                            txnRef,
                            data.razorpay_signature || null,
                            amount,
                            method,
                            data.paymentGroup || method,
                            data.bankReference || null,
                            data.remarks || `Repayment received: ₹${amount.toFixed(2)}. Remaining: ₹${remainingBal.toFixed(2)}`,
                            data.status || 'SUCCESS',
                            rawPayload,
                            waiverAmt,
                            paymentType,
                            remainingBal
                        ]
                    );
                } catch (lrErr) {
                    console.error('[LoanRepaymentModel] loan_repayments insert warning:', lrErr.message);
                }

                // 4. Update collections table if active record exists
                try {
                    await db_1.default.query(
                        `UPDATE collections 
                         SET amount_received = amount_received + ?, 
                             balance_due = GREATEST(0, invoice_amount - (amount_received + ? + ?)),
                             payment_status = IF(invoice_amount <= (amount_received + ? + ?), 'PAID', 'PARTIALLY_PAID'),
                             last_payment_date = CURRENT_TIMESTAMP,
                             payment_method = ?,
                             updated_at = CURRENT_TIMESTAMP
                         WHERE invoice_no = ? OR invoice_no = ? OR (user_id = ? AND status != 'PAID')`,
                        [
                            amount, amount, waiverAmt,
                            amount, waiverAmt,
                            method,
                            loanAccNo, leadNum, userId
                        ]
                    );
                } catch (colErr) {
                    console.error('[LoanRepaymentModel] collections update warning:', colErr.message);
                }

                // 5. Update loans & leads status to CLOSED if fully cleared
                if (isFullyClosed) {
                    await db_1.default.query(
                        'UPDATE loans SET status = "CLOSED", waiver_amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                        [waiverAmt, data.loanId]
                    );
                    if (currentLoan?.lead_id) {
                        await db_1.default.query(
                            'UPDATE leads SET status = "CLOSED", waiver_amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
                            [waiverAmt, currentLoan.lead_id]
                        );
                    }
                    // Also update loan_accounts table if present
                    try {
                        const userMobile = currentLoan?.mobile || currentLoan?.phone || '';
                        await db_1.default.query(
                            `UPDATE loan_accounts 
                             SET status = 'Settled', outstanding = 0, total_paid = ?, 
                                 closed_at = CURRENT_TIMESTAMP, settled_at = CURRENT_TIMESTAMP, waiver_amount = ? 
                             WHERE id = ? OR id = ? OR (phone = ? AND phone != '')`,
                            [amount, waiverAmt, loanAccNo, leadNum, userMobile]
                        );
                    } catch (_) {}
                }
            } catch (err) {
                console.error('[LoanRepaymentModel] secondary tables sync notice:', err.message);
            }
        }

        return paymentRecordId;
    }

    /**
     * Get payments history for a loan
     */
    static async getPayments(loanId) {
        const [rows] = await db_1.default.query(
            `SELECT p.*, pu.name as created_by_name
             FROM payments p
             LEFT JOIN panel_users pu ON p.created_by = pu.id
             WHERE p.loan_id = ?
             ORDER BY p.payment_date DESC`,
            [loanId]
        );
        return rows;
    }
}

exports.LoanRepaymentModel = LoanRepaymentModel;

