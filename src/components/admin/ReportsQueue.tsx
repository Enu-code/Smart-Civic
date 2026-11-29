import { memo, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ClipboardList, Eye, Loader2, Search, UserPlus } from 'lucide-react';
import type { Complaint, ComplaintStatus } from '../../data/mockComplaints';
import { ApiService } from '../../api';
import { useApp } from '../../context/AppContext';
import { AssignedWorkerChip, OpsPriorityBadge, OpsStatusBadge } from './opsShared';
import { deadlineInfo, formatTimestamp } from './opsUtils';
import AssignWorkerModal from './AssignWorkerModal';
import ReportDetailModal from './ReportDetailModal';

const STATUS_FILTERS: Array<ComplaintStatus | 'All'> = ['All', 'Submitted', 'Under Review', 'In Progress', 'Pending Verification', 'Resolved', 'Rejected'];
const rowEase = [0.22, 1, 0.36, 1] as const;

interface ReportsQueueProps {
  complaints: Complaint[];
  onRefresh: () => Promise<void>;
}

function ReportsQueue({ complaints, onRefresh }: ReportsQueueProps) {
  const { state, dispatch } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | 'All'>('All');
  const [assignTarget, setAssignTarget] = useState<Complaint | null>(null);
  const [inspectTarget, setInspectTarget] = useState<Complaint | null>(null);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [highlightId, setHighlightId] = useState('');

  const inspecting = useMemo(() => {
    if (!inspectTarget) return null;
    return state.complaints.find(report => report.id === inspectTarget.id || (report.dbId && report.dbId === inspectTarget.dbId)) || inspectTarget;
  }, [inspectTarget, state.complaints]);

  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(''), 1700);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return complaints
      .filter(report => statusFilter === 'All' || report.status === statusFilter)
      .filter(report => !term
        || report.title.toLowerCase().includes(term)
        || report.id.toLowerCase().includes(term)
        || report.location.address.toLowerCase().includes(term)
        || report.citizenName.toLowerCase().includes(term)
        || (report.assignedWorkerName || '').toLowerCase().includes(term))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [complaints, search, statusFilter]);

  async function setStatus(report: Complaint, next: ComplaintStatus) {
    const previous = report;
    dispatch({ type: 'UPDATE_COMPLAINT', payload: { ...report, status: next, updatedAt: new Date().toISOString() } });
    setBusyId(report.id); setActionError('');
    try {
      const saved = await ApiService.updateStatus(report.dbId || report.id, next, 'Updated in the operations console.');
      dispatch({ type: 'UPDATE_COMPLAINT', payload: saved });
      setHighlightId(report.id);
      void onRefresh();
    } catch (cause) {
      dispatch({ type: 'UPDATE_COMPLAINT', payload: previous });
      setActionError(cause instanceof Error ? cause.message : 'Status update failed.');
    } finally {
      setBusyId('');
    }
  }

  function rowActions(report: Complaint) {
    const canAssign = ['Submitted', 'Under Review', 'In Progress'].includes(report.status);
    return (
      <>
        <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" onClick={event => { event.stopPropagation(); setInspectTarget(report); }}>
          <Eye size={12} /> Inspect
        </button>
        {report.status === 'Submitted' && (
          <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={busyId === report.id} onClick={event => { event.stopPropagation(); void setStatus(report, 'Under Review'); }}>
            {busyId === report.id ? <Loader2 size={12} className="ops-spin" /> : 'Review'}
          </button>
        )}
        {report.status === 'Under Review' && (
          <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={busyId === report.id} onClick={event => { event.stopPropagation(); void setStatus(report, 'Submitted'); }}>
            Undo review
          </button>
        )}
        {report.assignedWorkerName ? (
          <AssignedWorkerChip
            name={report.assignedWorkerName}
            profession={report.assignedWorkerProfession}
            onReassign={canAssign ? () => setAssignTarget(report) : undefined}
            busy={busyId === report.id}
          />
        ) : canAssign && (
          <button type="button" className="ops-btn ops-btn-gold ops-btn-sm" onClick={event => { event.stopPropagation(); setAssignTarget(report); }}>
            <UserPlus size={12} /> Assign
          </button>
        )}
        {report.status === 'Pending Verification' && <span className="ops-badge verification">Awaiting verification</span>}
      </>
    );
  }

  return (
    <div>
      <div className="ops-toolbar">
        <div className="ops-search">
          <Search size={15} />
          <input className="ops-input" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search reports, IDs, locations, citizens, workers…" />
        </div>
        <div className="ops-pill-row">
          {STATUS_FILTERS.map(status => (
            <button key={status} type="button" className={`ops-pill ${statusFilter === status ? 'active' : ''}`} onClick={() => setStatusFilter(status)}>
              {status}
            </button>
          ))}
        </div>
      </div>
      {actionError && <p className="ops-form-error" role="alert">{actionError}</p>}

      <div className="ops-table-wrap">
        <table className="ops-table">
          <thead>
            <tr><th>ID</th><th>Report</th><th>Citizen</th><th>Priority</th><th>Status</th><th>Worker</th><th>Deadline</th><th>Created</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {visible.map((report, index) => {
              const deadline = deadlineInfo(report.deadlineAt);
              return (
                <motion.tr
                  key={report.id}
                  className={highlightId === report.id ? 'ops-row-flash' : undefined}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: .35, delay: Math.min(index * 0.025, 0.3), ease: rowEase }}
                  onClick={() => setInspectTarget(report)}
                >
                  <td className="ops-mono">{report.id}</td>
                  <td><div className="ops-cell-title">{report.title}</div><div className="ops-cell-sub">{report.category} · {report.location.address}</div></td>
                  <td>{report.citizenName || '—'}</td>
                  <td><OpsPriorityBadge priority={report.priority} /></td>
                  <td><OpsStatusBadge status={report.status} /></td>
                  <td>{report.assignedWorkerName ? <><div>{report.assignedWorkerName}</div><div className="ops-cell-sub">{report.assignedWorkerProfession}</div></> : <span className="ops-cell-sub">Unassigned</span>}</td>
                  <td className="ops-cell-sub">{deadline.tone === 'none' ? '—' : deadline.label}</td>
                  <td className="ops-cell-sub">{formatTimestamp(report.createdAt)}</td>
                  <td><div style={{ display: 'flex', gap: 5 }}>{rowActions(report)}</div></td>
                </motion.tr>
              );
            })}
            {visible.length === 0 && <tr><td colSpan={9}><div className="ops-empty"><ClipboardList size={22} /> No reports match this filter.</div></td></tr>}
          </tbody>
        </table>
      </div>

      <div className="ops-cards">
        {visible.map((report, index) => {
          const deadline = deadlineInfo(report.deadlineAt);
          return (
            <motion.article
              key={report.id}
              className={`ops-mobile-card ${highlightId === report.id ? 'ops-card-flash' : ''}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: .38, delay: Math.min(index * 0.035, 0.32), ease: rowEase }}
              onClick={() => setInspectTarget(report)}
            >
              <div className="ops-mobile-card-head">
                <div><h3>{report.title}</h3><p className="ops-mono">{report.id} · {report.category}</p></div>
                <OpsStatusBadge status={report.status} />
              </div>
              <div className="ops-mobile-card-meta">
                <OpsPriorityBadge priority={report.priority} />
                <span>{report.citizenName || 'Unknown citizen'}</span>
                <span>{formatTimestamp(report.createdAt)}</span>
              </div>
              <div className="ops-mobile-card-meta">
                <span>{report.location.address}</span>
              </div>
              {report.assignedWorkerName && deadline.tone !== 'none' && (
                <div className="ops-mobile-card-meta">
                  <span className={`ops-time-flag ${deadline.tone === 'overdue' ? 'late' : 'on-time'}`}>{deadline.label}</span>
                </div>
              )}
              <div className="ops-mobile-card-actions">{rowActions(report)}</div>
            </motion.article>
          );
        })}
        {visible.length === 0 && <div className="ops-empty"><ClipboardList size={22} /> No reports match this filter.</div>}
      </div>

      <AnimatePresence>
        {assignTarget && (
          <AssignWorkerModal
            complaint={assignTarget}
            onClose={() => setAssignTarget(null)}
            onAssigned={updated => { setAssignTarget(null); setHighlightId(updated.id); void onRefresh(); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {inspecting && (
          <ReportDetailModal
            complaint={inspecting}
            onClose={() => setInspectTarget(null)}
            onAssign={report => { setInspectTarget(null); setAssignTarget(report); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default memo(ReportsQueue);