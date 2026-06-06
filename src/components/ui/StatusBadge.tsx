import type { ComplaintStatus, Priority } from '../../data/mockComplaints';
import { getStatusColor, getPriorityColor } from '../../utils/helpers';

interface StatusBadgeProps {
  status: ComplaintStatus;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const color = getStatusColor(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-md ${
        size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-sm px-3 py-1'
      }`}
      style={{ color, background: `${color}18` }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full animate-pulse"
        style={{ background: color, animationDuration: status === 'In Progress' ? '1.5s' : '0s', opacity: status === 'Resolved' || status === 'Rejected' ? 0 : 1 }}
      />
      {status}
    </span>
  );
}

interface PriorityBadgeProps {
  priority: Priority;
  size?: 'sm' | 'md';
}

export function PriorityBadge({ priority, size = 'sm' }: PriorityBadgeProps) {
  const color = getPriorityColor(priority);
  return (
    <span
      className={`inline-flex items-center font-mono font-semibold uppercase tracking-wider rounded-md ${
        size === 'sm' ? 'text-[10px] px-2 py-0.5' : 'text-xs px-3 py-1'
      }`}
      style={{ color, background: `${color}18`, border: `1px solid ${color}30` }}
    >
      {priority}
    </span>
  );
}
