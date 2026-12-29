/**
 * Shared global date & time formatters:
 * - All dates: dd/mm/yyyy
 * - All times: hh:mm
 */

export function formatDateDDMMYYYY(value?: string | null): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (!trimmed) return '—';

  // Already dd/mm/yyyy
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
    return trimmed;
  }

  // ISO YYYY-MM-DD (optionally with time)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2})(?::\d{2})?)?$/);
  if (isoMatch) {
    const [, yyyy, mm, dd, hh, min] = isoMatch;
    if (hh && min) {
      return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
    }
    return `${dd}/${mm}/${yyyy}`;
  }

  return trimmed;
}

export function formatTimeHHMM(value?: string | null, emptyFallback = '—'): string {
  if (!value) return emptyFallback;
  const trimmed = value.trim();
  if (!trimmed) return emptyFallback;

  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }

  return trimmed.slice(0, 5);
}

export function formatDateTimeDDMMYYYYHHMM(
  dateStr?: string | null,
  timeStr?: string | null
): string {
  const d = formatDateDDMMYYYY(dateStr);
  const t = formatTimeHHMM(timeStr, '');
  if (d === '—' && !t) return '—';
  return t ? `${d} ${t}` : d;
}

export function downloadBlobFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
