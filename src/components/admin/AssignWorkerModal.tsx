import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Clock, Loader2, Search, Users, X } from 'lucide-react';
import type { Complaint } from '../../data/mockComplaints';
import { OperationsApi, type EligibleWorkersResult, type WorkerRecord } from '../../api';
import { useApp } from '../../context/AppContext';
import { RatingStars } from './opsShared';
import { initials } from './opsUtils';

const HOUR_OPTIONS = [2, 4, 8, 24, 48];

interface AssignWorkerModalProps {
  complaint: Complaint;
  onClose: () => void;
  onAssigned: (updated: Complaint) => void;
}

export default function AssignWorkerModal({ complaint, onClose, onAssigned }: AssignWorkerModalProps) {
  const { dispatch } = useApp();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<EligibleWorkersResult | null>(null);
  const [loadingPool, setLoadingPool] = useState(true);
  const [selected, setSelected] = useState<WorkerRecord | null>(null);
  const [hours, setHours] = useState<number | 'custom'>(4);
  const [customDeadline, setCustomDeadline] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoadingPool(true);
      try {
        const data = await OperationsApi.eligibleWorkers(query.trim());
        if (!cancelled) {
          setResult(data);
          setSelected(current => current && data.workers.some(w => w.id === current.id) ? current : null);
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load workers.');
      } finally {
        if (!cancelled) setLoadingPool(false);
      }
    };
    const timer = window.setTimeout(() => void load(), query ? 250 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query]);

  async function submit() {
    if (!selected) return setError('Select a worker for this job.');
    if (hours === 'custom' && !customDeadline) return setError('Pick a target date and time.');
    setError(''); setSubmitting(true);
    const timing = hours === 'custom'
      ? { deadlineAt: new Date(customDeadline).toISOString() }
      : { estimatedHours: hours };
    const previous = complaint;
    const optimistic: Complaint = {
      ...complaint,
      status: 'In Progress',
      assignedWorkerId: selected.id,
      assignedWorkerName: selected.full_name,
      assignedWorkerProfession: selected.profession,
      deadlineAt: timing.deadlineAt || new Date(Date.now() + (timing.estimatedHours || 4) * 3600000).toISOString(),
      updatedAt: new Date().toISOString(),
    };
    dispatch({ type: 'UPDATE_COMPLAINT', payload: optimistic });
    onAssigned(optimistic);
    try {
      const updated = await OperationsApi.assignWorker(complaint.dbId || complaint.id, selected.id, timing);
      dispatch({ type: 'UPDATE_COMPLAINT', payload: updated });
    } catch (cause) {
      dispatch({ type: 'UPDATE_COMPLAINT', payload: previous });
      alert(cause instanceof Error ? cause.message : 'Assignment failed.');
    }
  }

  const workers = result?.workers ?? [];
  const threshold = result?.threshold ?? 3;

  return (
    <motion.div className="ops-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="ops-modal" role="dialog" aria-modal="true" aria-label="Assign worker"
        initial={{ opacity: 0, y: 24, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: .98 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        onClick={event => event.stopPropagation()}
      >
        <div className="ops-modal-head">
          <div>
            <h3>Assign a worker</h3>
            <p>{complaint.id} · {complaint.title}</p>
          </div>
          <button type="button" className="ops-modal-close" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="ops-modal-body">
          <label className="ops-field">
            <span>Filter by profession or name</span>
            <div className="ops-search">
              <Search size={15} />
              <input
                className="ops-input" value={query} onChange={event => setQuery(event.target.value)}
                placeholder="Type e → Electrician, Engineer · p → Plumber · r → Rajmistri"
                autoFocus
              />
            </div>
          </label>

          <div className="ops-threshold-note">
            <Users size={14} />
            <span>Load tier: showing workers with <strong>&lt; {threshold} active jobs</strong>. Tier raises +3 once everyone in this pool is at capacity. Highest rating first.</span>
          </div>

          <div style={{ display: 'grid', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
            {loadingPool && <div className="ops-empty"><Loader2 size={20} className="ops-spin" /> Loading workers…</div>}
            {!loadingPool && workers.length === 0 && <div className="ops-empty">No available workers match this filter.</div>}
            <AnimatePresence initial={false}>
              {!loadingPool && workers.map(worker => (
                <motion.button
                  key={worker.id} type="button" layout
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className={`ops-worker-option ${selected?.id === worker.id ? 'selected' : ''}`}
                  onClick={() => setSelected(worker)}
                >
                  <span className="ops-worker-avatar">{initials(worker.full_name)}</span>
                  <span className="ops-worker-meta">
                    <strong>{worker.full_name}</strong>
                    <span>{worker.profession} · {worker.on_time_completions}/{worker.total_completed} on time</span>
                  </span>
                  <span className="ops-worker-stats">
                    <RatingStars score={worker.rating_score} />
                    <span className={`ops-load ${worker.active_jobs_count >= threshold - 1 ? 'busy' : ''}`}>{worker.active_jobs_count} jobs</span>
                  </span>
                </motion.button>
              ))}
            </AnimatePresence>
          </div>

          <label className="ops-field">
            <span><Clock size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />Deadline / target time</span>
            <select className="ops-select" value={String(hours)} onChange={event => setHours(event.target.value === 'custom' ? 'custom' : Number(event.target.value))}>
              {HOUR_OPTIONS.map(option => <option key={option} value={option}>Within {option} hours</option>)}
              <option value="custom">Custom date &amp; time…</option>
            </select>
          </label>
          {hours === 'custom' && (
            <label className="ops-field">
              <span>Target date &amp; time</span>
              <input className="ops-input" type="datetime-local" value={customDeadline} onChange={event => setCustomDeadline(event.target.value)} />
            </label>
          )}

          {error && <p className="ops-form-error" role="alert">{error}</p>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="ops-btn ops-btn-ghost" onClick={onClose}>Cancel</button>
            <button type="button" className="ops-btn ops-btn-primary" onClick={submit} disabled={submitting || !selected}>
              {submitting ? <Loader2 size={15} className="ops-spin" /> : 'Assign worker'}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}