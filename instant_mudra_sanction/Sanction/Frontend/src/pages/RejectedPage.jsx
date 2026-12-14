import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function RejectedPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('rejected');
  const metrics = getMetricsForTab('rejected');

  return (
    <PageContainer
      title="Rejected Applications"
      metrics={metrics}
      tableTitle="REJECTED APPLICATIONS"
      leads={leads}
      hasCharts={false}
      onReview={onReview}
      currentTab="rejected"
    />
  );
}
