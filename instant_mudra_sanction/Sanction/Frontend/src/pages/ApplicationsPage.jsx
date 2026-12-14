import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function ApplicationsPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('applications');
  const metrics = getMetricsForTab('applications');

  return (
    <PageContainer
      title="All Applications"
      metrics={metrics}
      tableTitle="ALL APPLICATIONS"
      leads={leads}
      hasCharts={false}
      onReview={onReview}
      currentTab="applications"
    />
  );
}
