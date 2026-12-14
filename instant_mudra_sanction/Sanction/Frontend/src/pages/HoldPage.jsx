import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function HoldPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('hold');
  const metrics = getMetricsForTab('hold');

  return (
    <PageContainer
      title="Sanction Hold Applications"
      metrics={metrics}
      tableTitle="SANCTION HOLD APPLICATIONS"
      leads={leads}
      hasCharts={false}
      onReview={onReview}
      currentTab="hold"
    />
  );
}
