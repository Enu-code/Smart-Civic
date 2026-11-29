import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera, CheckCircle2, ClipboardList, Clock3, Loader2, MapPinned, Send, Star, Timer, Upload, X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCurrentUser, OperationsApi } from '../api';
import type { Complaint } from '../data/mockComplaints';
import { OpsPriorityBadge, OpsStatusBadge } from '../components/admin/opsShared';
import { deadlineInfo, formatTimestamp } from '../components/admin/opsUtils';
import '../styles/Operations.css';

type WorkerTab = 'active' | 'pending' | 'completed';
const TABS: Array<{ id: WorkerTab; label: string }> = [
  { id: 'active', label: 'Assigned to me' },
  { id: 'pending', label: 'Awaiting verification' },
  { id: 'completed', label: 'Completed' },
];

export default function WorkerPortal() {
  const { state, dispatch } = useApp();
  const user = state.currentUser;
  const [tab, setTab] = useState<WorkerTab>('active');
  const [tasks, setTasks] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [openForm, setOpenForm] = useState<string | null>(null);
  const [afterPhoto, setAfterPhoto] = useState<File | null>(null);
  const [afterPreview, setAfterPreview] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await OperationsApi.myWorkerTasks(tab);
      setTasks(data);
      setLoadError('');
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Could not load your tasks.');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      setLoading(true);
      void refresh();
      void getCurrentUser().then(fresh => dispatch({ type: 'SET_AUTH', payload: fresh })).catch(() => undefined);
    }, 0);
    const timer = window.setInterval(() => void refresh(), 20000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [refresh, dispatch]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => () => { if (afterPreview) URL.revokeObjectURL(afterPreview); }, [afterPreview]);

  function selectPhoto(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setFormError('Please choose an image file.'); return; }
    setFormError('');
    setAfterPhoto(file);
    setAfterPreview(URL.createObjectURL(file));
  }

  function closeForm() {
    setOpenForm(null); setAfterPhoto(null); setAfterPreview(''); setNotes(''); setFormError('');
  }

  async function submitCompletion(task: Complaint) {
    if (!afterPhoto) return setFormError('An after-work photo is required to mark this job done.');
    setFormError(''); setSubmitting(true);
    try {
      await OperationsApi.completeWorkerTask(task.dbId || task.id, afterPhoto, notes.trim());
      closeForm();
      setToast({ message: 'Work submitted! An administrator will verify your before/after photos.' });
      await refresh();
      void getCurrentUser().then(fresh => dispatch({ type: 'SET_AUTH', payload: fresh })).catch(() => undefined);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) return null;
  const rating = user.ratingScore ?? 0;
  const onTime = user.onTimeCompletions ?? 0;
  const totalCompleted = user.totalCompleted ?? 0;

  return (
    <div>
      <div className="worker-stats">
        <motion.div className="worker-stat" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <strong><Star size={17} fill="var(--cs-gold)" color="var(--cs-gold)" /> {rating.toFixed(1)}</strong>
          <span>Rating points · on-time +1.0 / late +0.25</span>
        </motion.div>
        <motion.div className="worker-stat" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .05 }}>
          <strong><CheckCircle2 size={17} color="var(--cs-sage)" /> {onTime}/{totalCompleted}</strong>
          <span>Completed on time</span>
        </motion.div>
        <motion.div className="worker-stat" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .1 }}>
          <strong><ClipboardList size={17} color="var(--cs-ochre)" /> {tasks.length}</strong>
          <span>{TABS.find(item => item.id === tab)?.label}</span>
        </motion.div>
      </div>

      <div className="ops-pill-row" style={{ marginBottom: 14 }}>
        {TABS.map(item => (
          <button key={item.id} type="button" className={`ops-pill ${tab === item.id ? 'active' : ''}`} onClick={() => { setTab(item.id); closeForm(); }}>
            {item.label}
          </button>
        ))}
      </div>

      {loading && <div className="ops-loading"><Loader2 size={30} className="ops-spin" /> Loading your tasks…</div>}
      {!loading && loadError && (
        <section className="ops-card ops-alert" role="alert">
          <h2>Tasks unavailable</h2><p>{loadError}</p>
          <button type="button" className="ops-btn ops-btn-primary" onClick={() => { setLoading(true); void refresh(); }}>Retry</button>
        </section>
      )}
      {!loading && !loadError && tasks.length === 0 && (
        <div className="ops-card ops-empty"><ClipboardList size={26} /> No tasks in this list right now.</div>
      )}

      <div className="worker-task-grid">
        <AnimatePresence initial={false}>
          {!loading && tasks.map((task, index) => {
            const deadline = deadlineInfo(task.deadlineAt);
            const beforePhotos = task.photos?.length ? task.photos : task.imageUrl ? [task.imageUrl] : [];
            const isFormOpen = openForm === task.id;
            return (
              <motion.article key={task.id} layout className="ops-card worker-task-card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .98 }} transition={{ duration: .4, delay: Math.min(index * 0.05, 0.3), ease: [0.22, 1, 0.36, 1] }}>
                <div className="worker-task-head">
                  <div>
                    <h3>{task.title}</h3>
                    <p className="ops-mono">{task.id} · {task.category} · reported {formatTimestamp(task.createdAt)}</p>
                  </div>
                  <OpsStatusBadge status={task.status} />
                </div>

                <div className="ops-meta-row">
                  <OpsPriorityBadge priority={task.priority} />
                  <span><MapPinned size={12} style={{ verticalAlign: '-2px' }} /> {task.location.address}</span>
                  <span>Citizen: <strong>{task.citizenName || '—'}</strong></span>
                </div>

                {task.description && <p className="ops-form-note" style={{ margin: 0 }}>{task.description}</p>}

                {beforePhotos.length > 0 && (
                  <div>
                    <span className="ops-field" style={{ fontSize: .62, fontWeight: 850, color: 'var(--cs-muted)', textTransform: 'uppercase', letterSpacing: .05 }}>Before photos (citizen)</span>
                    <div className="worker-before-strip" style={{ marginTop: 5 }}>
                      {beforePhotos.map((photo, index) => <img key={index} src={photo} alt={`Before photo ${index + 1}`} />)}
                    </div>
                  </div>
                )}

                {task.deadlineAt && (
                  <div className={`worker-deadline ${deadline.tone === 'overdue' ? 'overdue' : deadline.tone === 'soon' ? 'soon' : ''}`}>
                    <Timer size={14} /> {deadline.label}
                  </div>
                )}
                {(task.reworkCount ?? 0) > 0 && <span className="ops-badge review">Rework requested ×{task.reworkCount} — check admin notes</span>}
                {task.status === 'Pending Verification' && task.afterPhotoUrl && (
                  <div className="ops-photo-frame after">
                    <figcaption>Your after photo</figcaption>
                    <img src={task.afterPhotoUrl} alt="Submitted after photo" />
                  </div>
                )}
                {task.status === 'Resolved' && (
                  <div className={`ops-time-flag ${task.completedOnTime ? 'on-time' : 'late'}`}>
                    {task.completedOnTime ? <CheckCircle2 size={13} /> : <Clock3 size={13} />}
                    {task.completedOnTime ? 'Verified on time · +1.0 ★' : 'Verified late · +0.25 ★'}
                  </div>
                )}

                {tab === 'active' && !isFormOpen && (
                  <button type="button" className="ops-btn ops-btn-primary" onClick={() => { setOpenForm(task.id); setAfterPhoto(null); setAfterPreview(''); setNotes(''); setFormError(''); }}>
                    <Camera size={15} /> Mark done with after photo
                  </button>
                )}

                {tab === 'active' && isFormOpen && (
                  <div className="worker-complete-form">
                    <label className="worker-upload">
                      {afterPreview
                        ? <img src={afterPreview} alt="After work preview" />
                        : <><Upload size={20} /> Capture or upload the <strong>after-work photo</strong> (required)</>}
                      <input
                        ref={fileInputRef} type="file" accept="image/*" capture="environment"
                        onChange={event => selectPhoto(event.target.files?.[0] ?? null)}
                      />
                    </label>
                    {afterPreview && (
                      <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" onClick={() => { setAfterPhoto(null); setAfterPreview(''); if (fileInputRef.current) fileInputRef.current.value = ''; }}>
                        <X size={12} /> Retake photo
                      </button>
                    )}
                    <label className="ops-field"><span>Completion notes (optional)</span><textarea className="ops-textarea" value={notes} onChange={event => setNotes(event.target.value)} placeholder="e.g. Replaced the valve and cleaned the area." /></label>
                    {formError && <p className="ops-form-error" role="alert">{formError}</p>}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="ops-btn ops-btn-ghost" onClick={closeForm} disabled={submitting}>Cancel</button>
                      <button type="button" className="ops-btn ops-btn-gold" style={{ flex: 1 }} onClick={() => void submitCompletion(task)} disabled={submitting || !afterPhoto}>
                        {submitting ? <Loader2 size={15} className="ops-spin" /> : <><Send size={14} /> Submit for verification</>}
                      </button>
                    </div>
                  </div>
                )}
              </motion.article>
            );
          })}
        </AnimatePresence>
      </div>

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