export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || '?';
}

export type DeadlineTone = 'ok' | 'soon' | 'overdue' | 'none';

export function deadlineInfo(deadlineAt?: string): { tone: DeadlineTone; label: string } {
  if (!deadlineAt) return { tone: 'none', label: 'No deadline set' };
  const deadline = new Date(deadlineAt);
  const remainingMs = deadline.getTime() - Date.now();
  const formatted = deadline.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  if (remainingMs <= 0) return { tone: 'overdue', label: `Overdue · was due ${formatted}` };
  const hours = remainingMs / 3_600_000;
  if (hours < 2) return { tone: 'soon', label: `${Math.max(1, Math.round(remainingMs / 60_000))} min left · due ${formatted}` };
  if (hours < 24) return { tone: 'soon', label: `${Math.round(hours)} h left · due ${formatted}` };
  return { tone: 'ok', label: `Due ${formatted}` };
}

export function isOnTime(workerCompletedAt?: string, deadlineAt?: string): boolean | null {
  if (!workerCompletedAt || !deadlineAt) return null;
  return new Date(workerCompletedAt).getTime() <= new Date(deadlineAt).getTime();
}

export function formatTimestamp(value?: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}