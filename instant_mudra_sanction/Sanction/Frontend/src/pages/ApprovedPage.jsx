import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function ApprovedPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('approved');
  const metrics = getMetricsForTab('approved');

  return (
    <PageContainer
      title="Approved Applications"
      metrics={metrics}
      tableTitle="APPROVED APPLICATIONS"
      leads={leads}
      hasCharts={false}
      onReview={onReview}
      currentTab="approved"
    />
  );
}
