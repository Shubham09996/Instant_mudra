import React from 'react';

export default function EmptyState() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center shadow-xs">
      <div className="text-4xl mb-3">📋</div>
      <h4 className="text-sm font-bold text-slate-800">No Applications Found</h4>
      <p className="text-xs text-slate-400 mt-1">
        Try adjusting your search criteria or status filter.
      </p>
    </div>
  );
}
