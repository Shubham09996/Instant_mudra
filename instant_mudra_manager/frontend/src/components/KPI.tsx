export function KPI({
  label,
  value,
  sub,
  color: rawColor = "#0f766e",
  icon,
  onClick,
}: {
  label: string;
  value: string;
  sub?: string;
  trend?: string;
  color?: string;
  icon: string;
  onClick?: () => void;
}) {
  const color = rawColor === "#0f766e" ? "#0f766e" : rawColor;
  return (
    <div
      className="kpi"
      onClick={onClick}
      style={{
        cursor: onClick ? "pointer" : "default",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Subtle top accent gradient */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 2.5,
          background: `linear-gradient(90deg, ${color}, transparent)`,
          opacity: 0.9,
        }}
      />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div
          style={{
            fontSize: "0.6875rem",
            fontWeight: 700,
            color: "#64748B",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          {label}
        </div>
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            background: color + "12",
            border: `1px solid ${color}22`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 15,
            flexShrink: 0,
          }}
        >
          {icon}
        </div>
      </div>

      <div
        style={{
          fontSize: "1.4375rem",
          fontWeight: 800,
          color: "#0F172A",
          letterSpacing: "-0.025em",
          fontFamily: "var(--mono)",
          lineHeight: 1.2,
        }}
      >
        {value}
      </div>

      {sub && (
        <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 500 }}>{sub}</span>
        </div>
      )}
    </div>
  );
}
