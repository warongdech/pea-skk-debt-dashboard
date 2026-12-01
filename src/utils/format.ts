export function formatTHB(value: number, decimals = 2): string {
  const num = Number.isFinite(value) ? value : 0;
  return num.toLocaleString('th-TH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCompactTHB(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ลบ.`;
  }
  if (abs >= 1_000) {
    return `${(value / 1_000).toLocaleString('th-TH', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} พัน`;
  }
  return formatTHB(value, 0);
}

export function formatInt(value: number): string {
  return Math.round(value || 0).toLocaleString('th-TH');
}

export function formatPct(part: number, total: number, decimals = 1): string {
  if (!total || total === 0) return '0.0%';
  return `${((part / total) * 100).toFixed(decimals)}%`;
}
