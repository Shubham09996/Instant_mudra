import React from 'react';
import PageContainer from '../components/PageContainer';
import { useLeads } from '../context/LeadsContext';

export default function AllLeadsPage({ onReview }) {
  const { filterLeadsByTab, getMetricsForTab } = useLeads();
  const leads = filterLeadsByTab('all_leads');
  const metrics = getMetricsForTab('all_leads');

  return (
    <PageContainer
      title="All Registered Leads"
      metrics={metrics}
      tableTitle="ALL REGISTERED APPLICANTS"
      leads={leads}
      hasCharts={false}
      onReview={onReview}
      currentTab="all_leads"
    />
  );
}
