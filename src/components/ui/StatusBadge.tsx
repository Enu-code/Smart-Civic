import type { ComplaintStatus, Priority } from '../../data/mockComplaints';
import { getStatusColor, getPriorityColor } from '../../utils/helpers';

interface StatusBadgeProps {
  status: ComplaintStatus;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const color = getStatusColor(status);
  const isResolved = status === 'Resolved';
  const isRejected = status === 'Rejected';
  const isInProgress = status === 'In Progress';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold tracking-wide rounded-full border backdrop-blur-md transition-all duration-300 ${
        size === 'sm' ? 'text-[10px] px-2.5 py-1' : 'text-xs px-3.5 py-1.5'
      }`}
      style={{
        color,
        background: `linear-gradient(135deg, ${color}15 0%, ${color}05 100%)`,
        borderColor: `${color}30`,
        boxShadow: `0 2px 8px ${color}10, inset 0 1px 0 ${color}10`,
      }}
    >
      {!isResolved && !isRejected && (
        <span
          className={`w-1.5 h-1.5 rounded-full ${isInProgress ? 'animate-pulse' : ''}`}
          style={{ 
            background: color,
            boxShadow: `0 0 6px ${color}80`
          }}
        />
      )}
      {isResolved && (
        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} style={{ filter: `drop-shadow(0 0 2px ${color}80)` }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      )}
      {isRejected && (
        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} style={{ filter: `drop-shadow(0 0 2px ${color}80)` }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      )}
      <span style={{ textShadow: `0 0 10px ${color}30` }}>{status}</span>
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
      className={`inline-flex items-center font-mono font-bold uppercase tracking-widest rounded-full transition-all ${
        size === 'sm' ? 'text-[9px] px-2.5 py-1' : 'text-[11px] px-3.5 py-1.5'
      }`}
      style={{ 
        color, 
        background: `linear-gradient(180deg, ${color}18 0%, ${color}08 100%)`,
        border: `1px solid ${color}40`,
        boxShadow: `0 2px 10px ${color}15, inset 0 1px 1px ${color}20`,
        textShadow: `0 0 8px ${color}40`
      }}
    >
      {priority}
    </span>
  );
}
