interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  label?: string;
}

export function Pagination({ currentPage, totalItems, pageSize, onPageChange, label = "records" }: PaginationProps) {
  const totalPages = Math.ceil(totalItems / pageSize);
  if (totalPages <= 1) return null;

  const from = (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, totalItems);

  // Build page number window: always show first, last, current ±2
  const pages: (number | "...")[] = [];
  const addPage = (p: number) => {
    if (p >= 1 && p <= totalPages && !pages.includes(p)) pages.push(p);
  };

  addPage(1);
  for (let i = currentPage - 2; i <= currentPage + 2; i++) addPage(i);
  addPage(totalPages);

  // Fill in ellipses
  const withEllipsis: (number | "...")[] = [];
  let prev: number | null = null;
  for (const p of pages.sort((a, b) => (a as number) - (b as number))) {
    if (prev !== null && (p as number) - prev > 1) withEllipsis.push("...");
    withEllipsis.push(p);
    prev = p as number;
  }

  const btnBase: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 32,
    height: 32,
    padding: "0 8px",
    borderRadius: 6,
    fontSize: "0.78125rem",
    fontWeight: 600,
    cursor: "pointer",
    border: "1px solid #E2E8F0",
    background: "#F8FAFC",
    color: "#475569",
    transition: "all 0.12s ease",
  };

  const btnActive: React.CSSProperties = {
    ...btnBase,
    background: "#2563EB",
    color: "#fff",
    border: "1px solid #2563EB",
    boxShadow: "0 2px 6px rgba(37,99,235,0.25)",
  };

  const btnDisabled: React.CSSProperties = {
    ...btnBase,
    opacity: 0.4,
    cursor: "not-allowed",
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 16px",
        borderTop: "1px solid #F1F5F9",
        flexWrap: "wrap",
        gap: 10,
      }}
    >
      {/* Info */}
      <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 500 }}>
        Showing <strong style={{ color: "#0F172A" }}>{from}</strong>–<strong style={{ color: "#0F172A" }}>{to}</strong> of{" "}
        <strong style={{ color: "#0F172A" }}>{totalItems}</strong> {label}
      </span>

      {/* Page buttons */}
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {/* Prev */}
        <button
          style={currentPage === 1 ? btnDisabled : btnBase}
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          ←
        </button>

        {withEllipsis.map((p, i) =>
          p === "..." ? (
            <span key={`ellipsis-${i}`} style={{ padding: "0 4px", color: "#94A3B8", fontSize: "0.75rem" }}>
              …
            </span>
          ) : (
            <button
              key={p}
              style={p === currentPage ? btnActive : btnBase}
              onClick={() => onPageChange(p as number)}
            >
              {p}
            </button>
          )
        )}

        {/* Next */}
        <button
          style={currentPage === totalPages ? btnDisabled : btnBase}
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
        >
          →
        </button>
      </div>
    </div>
  );
}

export default Pagination;
