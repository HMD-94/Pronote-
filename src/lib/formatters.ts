import type { GradeValue } from '../types/pronote';

export function formatTime(iso?: string | null): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatLongDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatRelativeDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function safeIsoString(d: Date, fallback = new Date()): string {
  return Number.isNaN(d.getTime()) ? fallback.toISOString() : d.toISOString();
}

export function formatGradeValue(val?: GradeValue | null): string {
  if (!val || typeof val !== 'object') return '—';
  switch (val.kind) {
    case 0: {
      const rawPoints: unknown = val.points;
      if (rawPoints === null || rawPoints === undefined) return '—';
      const pts =
        typeof rawPoints === 'number'
          ? rawPoints
          : typeof rawPoints === 'string' && rawPoints.trim() !== ''
          ? Number(rawPoints.replace(',', '.'))
          : Number.NaN;
      if (!Number.isFinite(pts)) return '—';
      return Number.isInteger(pts) ? String(pts) : pts.toFixed(2).replace('.', ',');
    }
    case 1:
      return 'Abs';
    case 2:
      return 'Disp';
    case 3:
      return 'N.Not';
    case 4:
      return 'Inapt';
    case 5:
      return 'N.Rdu';
    case 6:
      return 'Abs (0)';
    case 7:
      return 'N.Rdu (0)';
    case 8:
      return 'Félic.';
    default:
      return '—';
  }
}

export function stripHtml(html?: string | null): string {
  if (typeof html !== 'string' || !html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').trim();
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function isSameDay(a: Date, b: Date): boolean {
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
