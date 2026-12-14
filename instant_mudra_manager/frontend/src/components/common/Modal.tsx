import React, { useEffect } from "react";

export function Modal({
  title,
  onClose,
  children,
  w = "600px",
  maxWidth,
  isOpen = true,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  w?: string;
  maxWidth?: number | string;
  isOpen?: boolean;
}) {
  if (!isOpen) return null;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="modal"
        style={{
          width: maxWidth ? (typeof maxWidth === "number" ? `${maxWidth}px` : maxWidth) : w,
          maxWidth: maxWidth ? (typeof maxWidth === "number" ? `min(96vw, ${maxWidth}px)` : `min(96vw, ${maxWidth})`) : "min(96vw, 1000px)",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          borderRadius: 14,
          boxShadow: "0 24px 64px -12px rgba(15, 23, 42, 0.25), 0 0 0 1px rgba(226, 232, 240, 0.8)",
          overflow: "hidden",
          background: "#FFFFFF",
          boxSizing: "border-box",
        }}
        onClick={e => e.stopPropagation()}
      >
        <div
          style={{
            padding: "14px clamp(14px, 2vw, 20px)",
            background: "#FFFFFF",
            borderBottom: "1px solid #E2E8F0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "#0f766e",
                boxShadow: "0 0 6px rgba(13, 148, 136, 0.4)",
                flexShrink: 0,
              }}
            />
            <span
              style={{
                fontWeight: 700,
                fontSize: "clamp(0.875rem, 1.2vw, 0.9375rem)",
                color: "#0F172A",
                letterSpacing: "-0.01em",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {title}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "4px 10px",
                borderRadius: 6,
                fontSize: "0.75rem",
                fontWeight: 600,
                color: "#334155",
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                cursor: "pointer",
                transition: "all 0.14s ease",
              }}
              title="Back / Close (Esc)"
            >
              <span style={{ fontSize: "0.85rem", lineHeight: 1 }}>←</span>
              <span>Back</span>
            </button>
            <button
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{
                width: 28,
                height: 28,
                padding: 0,
                borderRadius: "50%",
                fontSize: "0.75rem",
                color: "#64748B",
                background: "transparent",
                border: "none",
                flexShrink: 0,
              }}
              title="Close (Esc)"
            >
              ✕
            </button>
          </div>
        </div>
        <div
          style={{
            padding: "clamp(14px, 2.5vw, 22px)",
            overflowY: "auto",
            flex: 1,
            WebkitOverflowScrolling: "touch",
            boxSizing: "border-box",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
