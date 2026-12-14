import React from 'react';

export default function Pagination({
  totalItems,
  currentPage = 1,
  pageSize = 10,
  onPageChange,
  onPageSizeChange
}) {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = totalItems > 0 ? (safePage - 1) * pageSize + 1 : 0;
  const endItem = Math.min(safePage * pageSize, totalItems);

  const maxPageButtons = 5;
  let startPage = Math.max(1, safePage - Math.floor(maxPageButtons / 2));
  let endPage = Math.min(totalPages, startPage + maxPageButtons - 1);
  if (endPage - startPage + 1 < maxPageButtons) {
    startPage = Math.max(1, endPage - maxPageButtons + 1);
  }
  const pageNumbers = [];
  for (let p = startPage; p <= endPage; p += 1) {
    pageNumbers.push(p);
  }

  return (
    <div className="flex flex-col md:flex-row items-center justify-between gap-4 mt-5 px-5 py-3.5 bg-white rounded-2xl border border-slate-200/90 shadow-xs">
      {/* Left: Showing info and rows per page */}
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs text-slate-600 font-medium">
        <span>
          Showing <span className="font-black text-slate-900">{startItem}</span> to{' '}
          <span className="font-black text-slate-900">{endItem}</span> of{' '}
          <span className="font-black text-slate-900">{totalItems}</span> leads
        </span>

        <span className="text-slate-300">•</span>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500 font-bold">Rows per page:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange && onPageSizeChange(Number(e.target.value))}
            className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 focus:outline-none focus:border-[#0d9488] cursor-pointer hover:bg-slate-100 transition-colors shadow-2xs"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>

      {/* Right: Pagination Controls */}
      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        <button
          type="button"
          onClick={() => onPageChange && onPageChange(1)}
          disabled={safePage <= 1}
          className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-black text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          title="First Page"
        >
          «
        </button>

        <button
          type="button"
          onClick={() => onPageChange && onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage <= 1}
          className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          ‹ Prev
        </button>

        {pageNumbers.map((pageNum) => (
          <button
            key={pageNum}
            type="button"
            onClick={() => onPageChange && onPageChange(pageNum)}
            style={
              pageNum === safePage
                ? {
                    background: 'linear-gradient(135deg, #0d9488 0%, #0d9488 100%)',
                    color: '#ffffff',
                    boxShadow: '0 2px 8px rgba(13, 148, 136, 0.4)',
                    border: '1px solid rgba(255, 255, 255, 0.25)'
                  }
                : undefined
            }
            className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
              pageNum === safePage
                ? ''
                : 'border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {pageNum}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange && onPageChange(Math.min(totalPages, safePage + 1))}
          disabled={safePage >= totalPages}
          className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          Next ›
        </button>

        <button
          type="button"
          onClick={() => onPageChange && onPageChange(totalPages)}
          disabled={safePage >= totalPages}
          className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-black text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          title="Last Page"
        >
          »
        </button>
      </div>
    </div>
  );
}
