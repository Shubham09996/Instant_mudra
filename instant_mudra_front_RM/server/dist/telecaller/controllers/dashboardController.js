"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardStats = void 0;
const TelecallerDashboardModel_1 = require("../models/TelecallerDashboardModel");
const DASHBOARD_CACHE_TTL_MS = 30000;
const dashboardStatsCache = new Map();
const dashboardStatsInFlight = new Map();
const getDashboardStats = async (req, res) => {
    try {
        const telecaller = req.telecaller || {};
        const role = String(telecaller.role || '').toLowerCase();
        const email = String(telecaller.email || '').toLowerCase();
        const isAdmin = role === 'admin' || role === 'superadmin' || email === 'admin@friendlysalary.com';
        const cacheKey = `${telecaller.id || 'anon'}:${isAdmin ? 'admin' : role}:${req.query.filter || ''}`;
        const cached = dashboardStatsCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return res.status(200).json({ status: 'success', data: cached.data });
        }
        if (dashboardStatsInFlight.has(cacheKey)) {
            const shared = await dashboardStatsInFlight.get(cacheKey);
            return res.status(200).json({ status: 'success', data: shared });
        }
        const computeDashboardStats = async () => {
            const safeDash = (label, fn, fallback) => Promise.resolve().then(fn).catch((err) => {
                console.warn(`[getDashboardStats:${label}] fallback:`, err?.message || err);
                return fallback;
            });
            const defaultUnified = {
                leadStats: { todayLeads: 0, yesterdayLeads: 0, thisWeekLeads: 0, thisMonthLeads: 0, totalLeads: 0 },
                appStats: { total: 0, pending: 0, approved: 0, disbursed: 0, rejected: 0 },
                disbStats: { totalDisbAmt: 0, todaysDisbursement: 0 },
                followupStats: { todaysFollowups: 0, pendingFollowups: 0 },
                missingDocCount: 0
            };
            // Fetch unified stats and charts with individual fault-isolation (prevents single-widget 500 crashes)
            const [unifiedStats, collectionStats, connectedCalls, recent] = await Promise.all([
                safeDash('unified', () => TelecallerDashboardModel_1.TelecallerDashboardModel.getUnifiedStats(telecaller, null, isAdmin), defaultUnified),
                safeDash('collection', () => TelecallerDashboardModel_1.TelecallerDashboardModel.getCollectionStats(telecaller), { totalCollected: 0 }),
                safeDash('calls', () => TelecallerDashboardModel_1.TelecallerDashboardModel.getCallStats(telecaller, isAdmin), 0),
                safeDash('recent', () => TelecallerDashboardModel_1.TelecallerDashboardModel.getRecentApplications(telecaller, isAdmin), [])
            ]);
            const [monthlyDisbRows, collectionTrendRows, purposeRows, branchRows] = await Promise.all([
                safeDash('monthly', () => TelecallerDashboardModel_1.TelecallerDashboardModel.getMonthlyDisbursements(telecaller, isAdmin), []),
                safeDash('trend', () => TelecallerDashboardModel_1.TelecallerDashboardModel.getCollectionTrend(telecaller), []),
                safeDash('purpose', () => TelecallerDashboardModel_1.TelecallerDashboardModel.getPurposeDistribution(telecaller, isAdmin), []),
                safeDash('branches', () => TelecallerDashboardModel_1.TelecallerDashboardModel.getTopBranches(telecaller, isAdmin), [{ branch: 'Main Branch', count: 0, amount: '₹0' }])
            ]);
            const leadStats = unifiedStats.leadStats;
            const appStats = unifiedStats.appStats;
            const disbStats = unifiedStats.disbStats;
            const followups = unifiedStats.followupStats;
            const pendingDocuments = unifiedStats.missingDocCount;
            const totalDisbAmt = Number(disbStats.totalDisbAmt) || 0;
            const todaysDisbursement = Number(disbStats.todaysDisbursement) || 0;
            const totalCollected = Number(collectionStats.totalCollected) || 0;
            const totalOutstanding = Math.max(0, totalDisbAmt - totalCollected);
            const collectionRate = totalDisbAmt > 0 ? Math.min(100, Math.round((totalCollected / totalDisbAmt) * 100)) : 100;
            let tcReferralCode = null;
            let tcName = telecaller.name || '';
            if (telecaller.id) {
                try {
                    const db = require('../../config/db').default;
                    const [pRows] = await db.query('SELECT referral_code, name FROM panel_users WHERE id = ?', [telecaller.id]);
                    if (pRows && pRows.length > 0) {
                        tcReferralCode = pRows[0].referral_code;
                        tcName = pRows[0].name || tcName;
                        if (!tcReferralCode) {
                            const cleanName = (tcName || 'TC').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4) || 'TC';
                            tcReferralCode = `TC-${cleanName}${telecaller.id}`;
                            await db.query('UPDATE panel_users SET referral_code = ? WHERE id = ?', [tcReferralCode, telecaller.id]).catch(() => { });
                        }
                    }
                }
                catch (_) { }
            }
            const recentApps = recent.map((r) => ({
                id: r.leadId || `APP-${r.id}`,
                name: r.name || 'Applicant',
                mobile: r.mobile || '-',
                loanAmount: parseFloat(r.loanAmount) || 0,
                status: r.status || 'NEW_LEAD',
                appliedOn: r.appliedOn || 'Today'
            }));
            const monthlyDisbursement = Array.isArray(monthlyDisbRows) ? monthlyDisbRows : [];
            const tasksDueToday = (followups.todaysFollowups || 0) + (appStats.pending || 0);
            // Dynamically generated Follow-up items
            const followUpItems = [
                { label: "Active Call Queue", value: `${Number(leadStats.todayLeads) || Number(appStats.pending) || 0} Leads`, note: "Due for initial contact" },
                { label: "Scheduled Follow-ups", value: `${Number(followups.todaysFollowups) || 0} Calls`, note: "Scheduled for today" },
                { label: "Underwriting / Credit", value: `${Number(appStats.approved) || 0} Files`, note: "Sent to credit team" },
                { label: "Missing Documents", value: `${Number(pendingDocuments) || 0} Files`, note: "Awaiting customer upload" }
            ];
            // Dynamically generated Notification items from recent applications
            const notificationItems = recentApps.slice(0, 4).map(app => {
                const rawStatus = String(app.status || '').toUpperCase();
                let tag = 'New';
                if (rawStatus.includes('REJECTED'))
                    tag = 'Rejected';
                else if (rawStatus.includes('CREDIT') || rawStatus.includes('FCU') || rawStatus.includes('SANCTION'))
                    tag = 'Sent to Credit';
                else if (rawStatus.includes('DISBURSED'))
                    tag = 'Disbursed';
                else if (rawStatus.includes('PENDING') || rawStatus.includes('FOLLOW'))
                    tag = 'In Review';
                return {
                    title: `${app.name} (${app.id})`,
                    tag,
                    detail: `Loan ₹${(Number(app.loanAmount) || 0).toLocaleString('en-IN')} • Applied ${app.appliedOn}`
                };
            });
            if (notificationItems.length === 0) {
                notificationItems.push({
                    title: "Live Queue Active",
                    tag: "Live",
                    detail: "All incoming customer leads will appear here in real-time"
                });
            }
            // Dynamically generated Report items
            const totalTargetCalls = 40;
            const callAchievedPct = Math.min(100, Math.round(((Number(connectedCalls) || 0) / totalTargetCalls) * 100));
            const conversionPct = appStats.total > 0 ? Math.round((appStats.disbursed / appStats.total) * 100) : 0;
            const creditPct = appStats.total > 0 ? Math.round((appStats.approved / appStats.total) * 100) : 0;
            const reportItems = [
                { title: "Daily Calling Target", detail: `${callAchievedPct}% achieved (${connectedCalls}/${totalTargetCalls} calls)` },
                { title: "Lead to Disbursal Rate", detail: `${conversionPct}% conversion rate (${appStats.disbursed}/${appStats.total} loans)` },
                { title: "Credit Approval Rate", detail: `${creditPct}% sent to credit review` }
            ];
            // Dynamic alerts
            const todaysAlerts = [
                { type: "info", msg: `${Number(leadStats.todayLeads) || 0} new customer lead(s) assigned today` },
                { type: "warn", msg: `${Number(followups.todaysFollowups || followups.pendingFollowups) || 0} scheduled follow-up call(s) pending` }
            ];
            if (Number(appStats.pending) > 0) {
                todaysAlerts.push({ type: "error", msg: `${Number(appStats.pending)} application(s) awaiting telecaller review` });
            }
            return {
                leadStats: {
                    todayLeads: Number(leadStats.todayLeads) || 0,
                    yesterdayLeads: Number(leadStats.yesterdayLeads) || 0,
                    thisWeekLeads: Number(leadStats.thisWeekLeads) || 0,
                    thisMonthLeads: Number(leadStats.thisMonthLeads) || 0,
                    totalLeads: Number(leadStats.totalLeads) || 0,
                },
                appStats: {
                    total: Number(appStats.total) || 0,
                    pending: Number(appStats.pending) || 0,
                    approved: Number(appStats.approved) || 0,
                    disbursed: Number(appStats.disbursed) || 0,
                    rejected: Number(appStats.rejected) || 0,
                    totalDisbAmt: totalDisbAmt,
                    totalOutstanding: totalOutstanding,
                },
                disbursement: {
                    totalDisbursed: totalDisbAmt,
                    todaysDisbursement: todaysDisbursement,
                    target: 5000000,
                    achievementPct: totalDisbAmt > 0 ? Math.min(100, Math.round((totalDisbAmt / 5000000) * 100)) : 0,
                },
                collection: {
                    totalCollected: totalCollected,
                    totalOutstanding: totalOutstanding,
                    collectionRate: `${collectionRate}%`,
                    pendingFollowups: Number(followups.pendingFollowups) || 0,
                },
                activity: {
                    callsMade: Number(connectedCalls) || 0,
                    connectedCalls: Number(connectedCalls) || 0,
                    followupsPending: Number(followups.pendingFollowups) || 0,
                    followupsCompleted: Number(followups.todaysFollowups) || 0,
                    documentsPending: Number(pendingDocuments) || 0,
                    conversionRate: conversionPct,
                },
                kpis: {
                    tasksDueToday,
                    activeApplications: Number(appStats.pending) || 0,
                    approvedPendingDisbursal: Number(appStats.approved) || 0,
                    criticalAlerts: Number(appStats.pending) || 0,
                },
                telecallerMetrics: {
                    totalLeads: Number(leadStats.totalLeads) || 0,
                    newLeads: Number(leadStats.thisWeekLeads || leadStats.todayLeads) || 0,
                    todaysFollowups: Number(followups.todaysFollowups || followups.pendingFollowups) || 0,
                    connectedCalls: Number(connectedCalls) || 0,
                    pendingDocuments: Number(pendingDocuments) || 0,
                    approvedFiles: Number(appStats.approved) || 0,
                    rejectedFiles: Number(appStats.rejected) || 0,
                    todaysDisbursement: todaysDisbursement,
                    collectionRate: `${collectionRate}%`,
                    currentMonthYear: new Date().toLocaleString('default', { month: 'short', year: 'numeric' }),
                    tasksPending: String(tasksDueToday),
                    tasksDueToday: tasksDueToday
                },
                charts: {
                    monthlyDisbursement,
                    statusPieData: [
                        { name: "Approved / Credit", value: Number(appStats.approved) || 0, color: "#16a34a" },
                        { name: "Disbursed", value: Number(appStats.disbursed) || 0, color: "#2563eb" },
                        { name: "Pending", value: Number(appStats.pending) || 0, color: "#eab308" },
                        { name: "Rejected", value: Number(appStats.rejected) || 0, color: "#dc2626" }
                    ],
                    collectionTrend: collectionTrendRows || [],
                    currentMonthLong: new Date().toLocaleString('default', { month: 'long', year: 'numeric' }),
                    currentMonthYear: new Date().toLocaleString('default', { month: 'short', year: 'numeric' })
                },
                distributions: {
                    purposeDistribution: purposeRows || [],
                    topBranches: branchRows || [],
                    todaysAlerts: todaysAlerts
                },
                followUpItems: followUpItems,
                notificationItems: notificationItems,
                reportItems: reportItems,
                recentApplications: recentApps,
                monthlyDisbursement,
                collectionTrend: collectionTrendRows,
                purposeDistribution: purposeRows,
                topBranches: branchRows,
                referralInfo: {
                    referralCode: tcReferralCode,
                    referralLink: tcReferralCode ? `${(process.env.CLIENT_URL || process.env.FRONTEND_URL || 'https://instant-mudra.onrender.com').replace(/\/+$/, '')}/?ref=${tcReferralCode}` : '',
                    applyLink: tcReferralCode ? `${(process.env.CLIENT_URL || process.env.FRONTEND_URL || 'https://instant-mudra.onrender.com').replace(/\/+$/, '')}/apply?ref=${tcReferralCode}` : '',
                    name: tcName
                }
            };
        };
        const pendingPromise = computeDashboardStats();
        dashboardStatsInFlight.set(cacheKey, pendingPromise);
        try {
            const payload = await pendingPromise;
            if (dashboardStatsCache.size > 200)
                dashboardStatsCache.clear();
            dashboardStatsCache.set(cacheKey, { data: payload, expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS });
            return res.status(200).json({ status: 'success', data: payload });
        }
        finally {
            dashboardStatsInFlight.delete(cacheKey);
        }
    }
    catch (error) {
        console.error('getDashboardStats error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch dashboard stats' });
    }
};
exports.getDashboardStats = getDashboardStats;
