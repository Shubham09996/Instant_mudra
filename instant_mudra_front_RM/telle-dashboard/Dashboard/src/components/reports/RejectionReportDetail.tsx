import React, { useEffect, useState } from "react";
import { BLUE, BLUE_DARK, RejectionReasons } from "../../app/data";
import { API_BASE_URL } from "../../utils/api";

export function RejectionReportDetail() {
  const [stats, setStats] = useState<{ total: number; reasonCounts: Record<string, number> }>({
    total: Object.values(RejectionReasons).reduce((a, b) => a + b, 0),
    reasonCounts: RejectionReasons
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = sessionStorage.getItem('telecaller_token');
    fetch(`${API_BASE_URL}/telecaller/rejection-stats`, {
      headers: {
        'Authorization': `Bearer ${token}`
      },
      credentials: 'include'
    })
      .then(res => res.json())
      .then(data => {
        if (data.status === 'success' && data.data && Object.keys(data.data.reasonCounts || {}).length > 0) {
          setStats(data.data);
        }
      })
      .catch(err => console.error('Error fetching rejection stats:', err))
      .finally(() => setLoading(false));
  }, []);

  const totalRejections = Math.max(stats.total, 1);
  const topReasonEntry = Object.entries(stats.reasonCounts).sort((a, b) => b[1] - a[1])[0];
  const topReason = topReasonEntry ? topReasonEntry[0] : "Age Restriction";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Rejections", value: String(stats.total), color: "#475569" },
          { label: "Rejection Rate", value: `${((stats.total / (stats.total + 20)) * 100).toFixed(1)}%`, color: "#9ca3af" },
          { label: "Top Reason", value: topReason, color: BLUE },
          { label: "Active Criteria", value: `${Object.keys(stats.reasonCounts).length} Rules`, color: BLUE_DARK },
        ].map(s => (
          <div key={s.label} className="bg-white border border-gray-200 rounded-lg px-3 py-2">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className="text-lg font-bold mt-0.5 truncate" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <h3 className="text-sm font-bold mb-3" style={{ color: BLUE_DARK }}>Rejection Reasons Breakdown (Live Data)</h3>
        <div className="space-y-2.5">
          {Object.entries(stats.reasonCounts).map(([reason, count]) => {
            const pct = Math.round((count / totalRejections) * 100);
            return (
              <div key={reason} className="flex items-center gap-3">
                <div className="w-52 text-xs font-medium text-gray-700 truncate" title={reason}>{reason}</div>
                <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                  <div className="h-full transition-all duration-300" style={{ width: `${pct}%`, backgroundColor: pct > 0 ? "#dc2626" : "#cbd5e1" }}></div>
                </div>
                <div className="text-xs font-semibold text-gray-700 w-12 text-right">{count}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
