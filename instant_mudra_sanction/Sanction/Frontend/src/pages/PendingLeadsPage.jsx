import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function PendingLeadsPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('leads');
  const metrics = getMetricsForTab('leads');

  return (
    <PageContainer
      title="Pending Leads"
      metrics={metrics}
      tableTitle="PENDING LEADS"
      leads={leads}
      hasCharts={false}
      onReview={onReview}
      currentTab="leads"
    />
  );
}
