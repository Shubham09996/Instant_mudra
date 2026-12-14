import React, { useState, useEffect, useRef } from 'react';
import TopNav from './TopNav';
import NavigationTabs from './NavigationTabs';
import MetricCards from './MetricCards';
import ChartsSection from './ChartsSection';
import BottomStatusBar from './BottomStatusBar';
import ApplicationsQueue from './ApplicationsQueue';
import ApplicationDetailView from './ApplicationDetailView';
import api from '../services/api';

// Helper to map lead status to its corresponding dashboard queue tab
const mapStatusToQueueTab = (status) => {
  if (!status) return 'applications';
  const s = String(status).toUpperCase().trim();
  if (
    s.includes('APPROV') ||
    s.includes('SANCTION') ||
    s.includes('SENT_TO_SANCTION') ||
    s.includes('CAM_APPROVED') ||
    s.includes('DISBURSEMENT_PENDING')
  ) {
    return 'approved';
  }
  if (s.includes('HOLD') || s.includes('PENDING')) {
    return 'pending';
  }
  if (s.includes('DISBURS') || s.includes('PAID') || s.includes('REPAID') || s.includes('FUNDS_TRANSFERRED') || s === 'CLOSED') {
    return 'disbursed';
  }
  if (s.includes('REJECT') || s.includes('FRAUD') || s.includes('CANCEL') || s.includes('CLOSED_REJECTED') || s.includes('DROPPED')) {
    return 'rejected';
  }
  return 'applications';
};

export default function Dashboard({ user, onLogout }) {
  // Read last persisted tab so refreshing the browser retains the exact tab (or defaults to 'dashboard')
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const saved = localStorage.getItem('credit_active_tab');
      if (saved && ['dashboard', 'applications', 'only_leads', 'pending', 'approved', 'disbursed', 'rejected', 'reports'].includes(saved)) {
        return saved;
      }
    } catch (e) {}
    return 'dashboard';
  });

  const [currentQueueTab, setCurrentQueueTab] = useState(() => {
    try {
      const savedQueue = localStorage.getItem('credit_queue_tab');
      if (savedQueue && ['applications', 'only_leads', 'pending', 'approved', 'disbursed', 'rejected'].includes(savedQueue)) {
        return savedQueue;
      }
      const savedActive = localStorage.getItem('credit_active_tab');
      if (savedActive && ['applications', 'only_leads', 'pending', 'approved', 'disbursed', 'rejected'].includes(savedActive)) {
        return savedActive;
      }
    } catch (e) {}
    return 'applications';
  });

  const [selectedApplication, setSelectedApplication] = useState(null);
  const [timeRange, setTimeRange] = useState('This Month');
  const [loading, setLoading] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [chartsData, setChartsData] = useState(null);
  const inFlightRef = useRef(false);

  const handleTabChange = (tab) => {
    if (['applications', 'pending', 'approved', 'disbursed', 'rejected'].includes(tab)) {
      setCurrentQueueTab(tab);
      try {
        localStorage.setItem('credit_queue_tab', tab);
      } catch (e) {}
    }
    setActiveTab(tab);
    if (tab !== 'application_detail') {
      setSelectedApplication(null);
      try {
        localStorage.setItem('credit_active_tab', tab);
      } catch (e) {}
    }
  };

  // Fetch live dashboard metrics from backend with mutex lock
  const fetchDashboardData = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    try {
      const [sumRes, chartRes] = await Promise.allSettled([
        api.get(`/dashboard/summary?timeRange=${encodeURIComponent(timeRange)}`),
        api.get(`/dashboard/charts?timeRange=${encodeURIComponent(timeRange)}`),
      ]);

      if (sumRes.status === 'fulfilled' && sumRes.value?.data?.success) {
        setSummaryData(sumRes.value.data.data);
      }
      if (chartRes.status === 'fulfilled' && chartRes.value?.data?.success) {
        setChartsData(chartRes.value.data.data);
      }
    } catch (err) {
      console.warn('Dashboard fetch error:', err.message);
    } finally {
      setLoading(false);
      inFlightRef.current = false;
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [timeRange]);

  // Debounced real-time synchronization when any lead action (Hold, Sanction, Reject, etc.) is taken
  useEffect(() => {
    let timer = null;
    const handleLeadUpdate = (e) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        fetchDashboardData();
        if (e.detail?.leadId && selectedApplication) {
          const tId = Number(e.detail.leadId);
          const curId = Number(selectedApplication.id || selectedApplication.dbId);
          if (tId === curId && e.detail.newStatus) {
            setSelectedApplication((prev) => (prev ? { ...prev, status: e.detail.newStatus } : prev));
            const updatedTab = mapStatusToQueueTab(e.detail.newStatus);
            if (updatedTab) {
              setCurrentQueueTab(updatedTab);
            }
          }
        }
      }, 400);
    };
    window.addEventListener('credit:lead-updated', handleLeadUpdate);
    return () => {
      window.removeEventListener('credit:lead-updated', handleLeadUpdate);
      if (timer) clearTimeout(timer);
    };
  }, [selectedApplication]);

  const handleViewApplication = (app) => {
    // Preserve the current tab (e.g. approved, pending, disbursed) or deduce from application status
    const originTab = (activeTab && activeTab !== 'application_detail')
      ? activeTab
      : mapStatusToQueueTab(app?.status || app?.leadStage || currentQueueTab);
    setCurrentQueueTab(originTab);
    setSelectedApplication(app);
    setActiveTab('application_detail');
  };

  const handleOpenLeadById = (leadId, leadStatus = null) => {
    const cleanLeadId = leadId ? (String(leadId).startsWith('LEAD-') ? leadId : `LEAD-${leadId}`).replace(/^FL-+/i, '') : '';
    const originTab = leadStatus ? mapStatusToQueueTab(leadStatus) : currentQueueTab;
    setCurrentQueueTab(originTab);
    setSelectedApplication({ id: leadId, dbId: leadId, leadId: cleanLeadId, status: leadStatus });
    setActiveTab('application_detail');
  };

  return (
    <div className="min-h-screen bg-[#EDF7F5] flex flex-col justify-between text-slate-800">
      {/* 1. Sticky Top Navigation */}
      <TopNav user={user} onLogout={onLogout} onOpenLead={handleOpenLeadById} />

      {/* 2. Main Content Container */}
      <div className="flex-1 w-full max-w-[1520px] mx-auto px-4 md:px-6 space-y-4">
        {/* Navigation Tabs (Dashboard, Applications, Approved, Disbursed, Rejected, Reports) */}
        <NavigationTabs
          activeTab={activeTab === 'application_detail' ? currentQueueTab : activeTab}
          setActiveTab={handleTabChange}
          timeRange={timeRange}
          setTimeRange={setTimeRange}
          onRefresh={fetchDashboardData}
          loading={loading}
          counts={{
            applications: summaryData?.tabCounts?.applications || 0,
            onlyLeads: summaryData?.tabCounts?.onlyLeads ?? summaryData?.tabCounts?.only_leads ?? 0,
            pending: summaryData?.tabCounts?.pending || 0,
            approved: summaryData?.tabCounts?.approved || 0,
            disbursed: summaryData?.tabCounts?.disbursed || 0,
            rejected: summaryData?.tabCounts?.rejected || 0,
          }}
        />

        {/* 3. Render Views conditionally based on activeTab */}
        {activeTab === 'application_detail' ? (
          /* Application Detail / Credit Underwriting & Appraisal View */
          <ApplicationDetailView
            application={selectedApplication}
            onBack={() => {
              handleTabChange(currentQueueTab || 'applications');
            }}
          />
        ) : activeTab === 'dashboard' ? (
          /* Default Dashboard View (Metric cards + 4 charts) */
          <>
            <MetricCards
              loading={loading}
              metrics={{
                dailyAssigned: summaryData?.kpiRow1?.dailyCasesAssigned ?? (summaryData?.dailyAssigned || 0),
                dailyAssignedSub: summaryData?.kpiRow1?.dailyCasesSub,
                pendingVerification: summaryData?.kpiRow1?.pendingVerification ?? (summaryData?.pendingVerification || 0),
                pendingSub: summaryData?.kpiRow1?.pendingSub,
                completedVerification: summaryData?.kpiRow1?.completedVerification ?? (summaryData?.completedVerification || 0),
                completedSub: summaryData?.kpiRow1?.completedSub,
                avgTat: summaryData?.kpiRow1?.averageTat ?? (summaryData?.avgTat || '—'),
                avgTatSub: summaryData?.kpiRow1?.averageTatSub,
                totalCasesMtd: summaryData?.kpiRow2?.totalCasesMtd ?? (summaryData?.totalCasesMtd || 0),
                totalCasesMtdSub: summaryData?.kpiRow2?.totalCasesMtdSub,
                approvalRatio: summaryData?.kpiRow2?.approvalRatio ?? (summaryData?.approvalRatio || 0),
                approvedCount: summaryData?.tabCounts?.approved ?? (summaryData?.approvedCount || 0),
                approvalSub: summaryData?.kpiRow2?.approvalSub,
                approvalDelta: summaryData?.kpiRow2?.approvalDelta,
                approvalPositive: summaryData?.kpiRow2?.approvalPositive,
                rejectionRatio: summaryData?.kpiRow2?.rejectionRatio ?? (summaryData?.rejectionRatio || 0),
                rejectedCount: summaryData?.tabCounts?.rejected ?? (summaryData?.rejectedCount || 0),
                rejectionSub: summaryData?.kpiRow2?.rejectionSub,
                rejectionDelta: summaryData?.kpiRow2?.rejectionDelta,
                rejectionPositive: summaryData?.kpiRow2?.rejectionPositive,
                fraudDetected: summaryData?.kpiRow2?.fraudDetected ?? (summaryData?.fraudDetected || 0),
                fraudDetectedSub: summaryData?.kpiRow2?.fraudDetectedSub,
                ingested: summaryData?.topBadges?.ingested ?? (summaryData?.totalIngested || 0),
                cleared: summaryData?.topBadges?.cleared ?? (summaryData?.clearedCases || 0),
                fraudFlags: summaryData?.topBadges?.fraudFlags ?? (summaryData?.fraudFlags || 0),
                slaTat: summaryData?.topBadges?.slaTat ?? (summaryData?.slaTat || '—'),
              }}
            />
            <ChartsSection chartData={chartsData || {}} />
          </>
        ) : (
          /* Applications Queue Table (Applications, Approved, Disbursed, Rejected) */
          <ApplicationsQueue
            onViewApplication={handleViewApplication}
            activeTab={activeTab}
          />
        )}
      </div>

      {/* 4. Bottom Engine Status Bar */}
      <BottomStatusBar />
    </div>
  );
}
