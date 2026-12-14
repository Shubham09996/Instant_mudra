import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function ClosedLoansPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('closed_loans');
  const metrics = getMetricsForTab('closed_loans');

  return (
    <PageContainer
      title="Closed Loans"
      metrics={metrics}
      tableTitle="CLOSED LOANS"
      leads={leads}
      hasCharts={false}
      onReview={onReview}
      currentTab="closed_loans"
    />
  );
}
