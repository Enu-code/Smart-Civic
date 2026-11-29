import { RefreshCw, Star, Wrench } from 'lucide-react';
import type { ComplaintStatus, Priority } from '../../data/mockComplaints';

const STATUS_CLASS: Record<ComplaintStatus, string> = {
  Pending: 'submitted',
  Submitted: 'submitted',
  'Under Review': 'review',
  'In Progress': 'progress',
  'Pending Verification': 'verification',
  Resolved: 'resolved',
  Rejected: 'rejected',
};

export function OpsStatusBadge({ status }: { status: ComplaintStatus }) {
  return <span className={`ops-badge ${STATUS_CLASS[status] || 'submitted'}`}>{status}</span>;
}

export function OpsPriorityBadge({ priority }: { priority: Priority }) {
  return <span className={`ops-badge priority-${priority.toLowerCase()}`}>{priority}</span>;
}

export function RatingStars({ score }: { score: number }) {
  return <span className="ops-rating" title={`${score.toFixed(2)} rating points`}><Star size={12} fill="currentColor" /> {score.toFixed(1)}</span>;
}

/** Shows who a report is assigned to; replaces the raw "Assign" CTA once a worker exists. */
export function AssignedWorkerChip({ name, profession, onReassign, busy = false }: { name: string; profession?: string; onReassign?: () => void; busy?: boolean }) {
  return (
    <span className="ops-assigned-chip" title={`Assigned to ${name}${profession ? ` · ${profession}` : ''}`}>
      <Wrench size={12} className="ops-assigned-icon" />
      <span className="ops-assigned-name">{name}</span>
      {profession && <span className="ops-assigned-prof">{profession}</span>}
      {onReassign && (
        <button
          type="button" className="ops-assigned-reassign" disabled={busy}
          title="Reassign to another worker"
          onClick={event => { event.stopPropagation(); onReassign(); }}
        >
          <RefreshCw size={10} /> Reassign
        </button>
      )}
    </span>
  );
}