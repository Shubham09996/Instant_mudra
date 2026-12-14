/**
 * Formats a MySQL/ISO timestamp into clean Indian Standard Time (IST) date & time parts.
 */
export function formatSanctionDateTimeParts(value) {
  if (!value) return null;
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return null;

  const date = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(dt);

  const time = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(dt).toUpperCase();

  return {
    date,
    time,
    full: `${date}, ${time}`
  };
}

export function formatSanctionDateTime(value, fallback = '—') {
  const parts = formatSanctionDateTimeParts(value);
  return parts ? parts.full : fallback;
}
