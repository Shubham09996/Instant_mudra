import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function ActiveLoansPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('active_loans');
  const metrics = getMetricsForTab('active_loans');

  return (
    <PageContainer
      title="Active Loans"
      metrics={metrics}
      tableTitle="ACTIVE LOANS"
      leads={leads}
      hasCharts={false}
      onReview={onReview}
      currentTab="active_loans"
    />
  );
}
