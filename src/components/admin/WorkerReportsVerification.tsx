import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BadgeCheck, Camera, CheckCircle2, Loader2, RotateCcw, Timer, X } from 'lucide-react';
import type { Complaint } from '../../data/mockComplaints';
import { OperationsApi } from '../../api';
import { OpsPriorityBadge, OpsStatusBadge } from './opsShared';
import { formatTimestamp, isOnTime } from './opsUtils';

export default function WorkerReportsVerification() {
  const [reports, setReports] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [reworkTarget, setReworkTarget] = useState<Complaint | null>(null);
  const [reworkNotes, setReworkNotes] = useState('');
  const [reworkBusy, setReworkBusy] = useState(false);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await OperationsApi.workerReports();
      setReports(data);
      setLoadError('');
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Could not load worker submissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => void refresh(), 20000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function approve(report: Complaint) {
    setBusyId(report.id);
    try {
      const result = await OperationsApi.approve(report.dbId || report.id);
      setReports(current => current.filter(item => item.id !== report.id));
      setToast({ message: `Approved & marked Done${result.onTime ? ' (on time — worker earns +1.0 ★)' : ' (late — worker earns +0.25 ★)'}. Citizen notified.` });
    } catch (cause) {
      setToast({ message: cause instanceof Error ? cause.message : 'Approval failed.', error: true });
    } finally {
      setBusyId('');
    }
  }

  async function submitRework() {
    if (!reworkTarget) return;
    setReworkBusy(true);
    try {
      await OperationsApi.rework(reworkTarget.dbId || reworkTarget.id, reworkNotes.trim());
      setReports(current => current.filter(item => item.id !== reworkTarget.id));
      setReworkTarget(null); setReworkNotes('');
      setToast({ message: 'Rework requested — the worker has been notified.' });
    } catch (cause) {
      setToast({ message: cause instanceof Error ? cause.message : 'Rework request failed.', error: true });
    } finally {
      setReworkBusy(false);
    }
  }

  if (loading) return <div className="ops-loading"><Loader2 size={32} className="ops-spin" /> Loading worker submissions…</div>;
  if (loadError) return <section className="ops-card ops-alert" role="alert"><h2>Verification queue unavailable</h2><p>{loadError}</p><button type="button" className="ops-btn ops-btn-primary" onClick={() => { setLoading(true); void refresh(); }}>Retry</button></section>;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="ops-section-title">
        <div>
          <h2><BadgeCheck size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Worker Reports — pending verification</h2>
          <p>Compare the citizen's before photos with the worker's after photo, then approve or request rework.</p>
        </div>
        <span className="ops-chart-tag">{reports.length} awaiting review</span>
      </div>

      {reports.length === 0 && (
        <div className="ops-card ops-empty"><CheckCircle2 size={26} /> Nothing awaiting verification. Worker submissions will appear here.</div>
      )}

      <AnimatePresence initial={false}>
        {reports.map((report, index) => {
          const onTime = isOnTime(report.workerCompletedAt, report.deadlineAt);
          const beforePhotos = report.photos?.length ? report.photos : report.imageUrl ? [report.imageUrl] : [];
          return (
            <motion.article key={report.id} layout className="ops-card ops-verification-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .98 }} transition={{ duration: .4, delay: Math.min(index * 0.05, 0.3), ease: [0.22, 1, 0.36, 1] }}>
              <div className="ops-verification-head">
                <h3>{report.title}</h3>
                <OpsPriorityBadge priority={report.priority} />
                <OpsStatusBadge status={report.status} />
              </div>

              <div className="ops-meta-row">
                <span>Worker: <strong>{report.assignedWorkerName || '—'}{report.assignedWorkerProfession ? ` • ${report.assignedWorkerProfession}` : ''}</strong></span>
                <span>Citizen: <strong>{report.citizenName || '—'}</strong></span>
                <span className="ops-mono">{report.id}</span>
                <span>{report.location.address}</span>
              </div>
              <div className="ops-meta-row">
                <span><Timer size={12} style={{ verticalAlign: '-2px' }} /> Deadline: <strong>{formatTimestamp(report.deadlineAt)}</strong></span>
                <span>Submitted: <strong>{formatTimestamp(report.workerCompletedAt)}</strong></span>
                {onTime !== null && (
                  <span className={`ops-time-flag ${onTime ? 'on-time' : 'late'}`}>
                    {onTime ? <CheckCircle2 size={12} /> : <Timer size={12} />} {onTime ? 'Completed on time' : 'Completed late'}
                  </span>
                )}
                {(report.reworkCount ?? 0) > 0 && <span className="ops-badge review">Rework ×{report.reworkCount}</span>}
              </div>

              <div className="ops-photo-pair">
                <figure className="ops-photo-frame before" style={{ margin: 0 }}>
                  <figcaption>Before · citizen</figcaption>
                  {beforePhotos.length ? <img src={beforePhotos[0]} alt="Before — citizen report" /> : <div className="ops-photo-missing"><Camera size={18} /> No before photo</div>}
                </figure>
                <figure className="ops-photo-frame after" style={{ margin: 0 }}>
                  <figcaption>After · worker</figcaption>
                  {report.afterPhotoUrl ? <img src={report.afterPhotoUrl} alt="After — worker completion" /> : <div className="ops-photo-missing"><Camera size={18} /> No after photo</div>}
                </figure>
              </div>
              {beforePhotos.length > 1 && (
                <div className="worker-before-strip">{beforePhotos.slice(1).map((photo, index) => <img key={index} src={photo} alt={`Additional before photo ${index + 2}`} />)}</div>
              )}
              {report.completionNotes && <p className="ops-form-note" style={{ margin: 0 }}><strong>Worker notes:</strong> {report.completionNotes}</p>}

              <div className="ops-verification-actions">
                <button type="button" className="ops-btn ops-btn-primary" disabled={busyId === report.id} onClick={() => void approve(report)}>
                  {busyId === report.id ? <Loader2 size={15} className="ops-spin" /> : <><CheckCircle2 size={15} /> Approve &amp; Mark Done</>}
                </button>
                <button type="button" className="ops-btn ops-btn-danger" disabled={busyId === report.id} onClick={() => { setReworkTarget(report); setReworkNotes(''); }}>
                  <RotateCcw size={14} /> Request Rework
                </button>
              </div>
            </motion.article>
          );
        })}
      </AnimatePresence>

      <AnimatePresence>
        {reworkTarget && (
          <motion.div className="ops-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setReworkTarget(null)}>
            <motion.div className="ops-modal" style={{ width: 'min(440px, 100%)' }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Request rework">
              <div className="ops-modal-head">
                <div><h3>Request rework</h3><p>{reworkTarget.title} · {reworkTarget.assignedWorkerName}</p></div>
                <button type="button" className="ops-modal-close" onClick={() => setReworkTarget(null)} aria-label="Close"><X size={16} /></button>
              </div>
              <div className="ops-modal-body">
                <label className="ops-field"><span>What needs more work? (sent to the worker)</span><textarea className="ops-textarea" value={reworkNotes} onChange={event => setReworkNotes(event.target.value)} placeholder="e.g. The drain is still partially blocked — please clear the full stretch." /></label>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="ops-btn ops-btn-ghost" onClick={() => setReworkTarget(null)}>Cancel</button>
                  <button type="button" className="ops-btn ops-btn-danger" onClick={() => void submitRework()} disabled={reworkBusy}>{reworkBusy ? <Loader2 size={15} className="ops-spin" /> : 'Send back for rework'}</button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div className={`ops-toast ${toast.error ? 'error' : ''}`} role="status" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}>
            {toast.error ? <X size={15} /> : <CheckCircle2 size={15} />} {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}