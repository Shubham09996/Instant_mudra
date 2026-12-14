import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function DashboardPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('dashboard');
  const metrics = getMetricsForTab('dashboard');

  return (
    <PageContainer
      title="Sanction Underwriting Dashboard"
      metrics={metrics}
      leads={leads}
      hasCharts={true}
      showTable={false}
      onReview={onReview}
      currentTab="dashboard"
    />
  );
}
