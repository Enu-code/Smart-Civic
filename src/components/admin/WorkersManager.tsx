import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, KeyRound, Loader2, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { OperationsApi, type WorkerRecord } from '../../api';
import { RatingStars } from './opsShared';
import { initials } from './opsUtils';

const countryCodes = ['+91', '+1', '+44', '+971'];
const rowEase = [0.22, 1, 0.36, 1] as const;

export default function WorkersManager() {
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [professions, setProfessions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [highlightId, setHighlightId] = useState('');
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [profession, setProfession] = useState('');
  const [customProfession, setCustomProfession] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [formNote, setFormNote] = useState('');

  const [resetTarget, setResetTarget] = useState<WorkerRecord | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<WorkerRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [busyId, setBusyId] = useState('');

  const refresh = useCallback(async (term = '') => {
    try {
      const data = await OperationsApi.listWorkers(term);
      setWorkers(data);
      setLoadError('');
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Could not load workers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void refresh();
      OperationsApi.professions().then(setProfessions).catch(() => setProfessions([]));
    }, 0);
    return () => window.clearTimeout(initial);
  }, [refresh]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(search.trim()), search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [search, refresh]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(''), 1700);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  async function createWorker(event: FormEvent) {
    event.preventDefault();
    const digits = phone.replace(/\D/g, '');
    const chosenProfession = profession === '__custom' ? customProfession.trim() : profession;
    if (fullName.trim().length < 2) return setFormError('Enter the worker\'s full name.');
    if (digits.length < 8) return setFormError('Enter a valid phone number.');
    if (password.length < 8) return setFormError('Password must be at least 8 characters.');
    if (!chosenProfession) return setFormError('Choose a profession / role.');
    setFormError(''); setFormNote(''); setCreating(true);
    try {
      const created = await OperationsApi.createWorker({ fullName: fullName.trim(), phone: `${countryCode}${digits}`, password, profession: chosenProfession });
      setFormNote(`Worker ID created. Share ${countryCode}${digits} and the password with ${fullName.trim()}.`);
      setFullName(''); setPhone(''); setPassword(''); setProfession(''); setCustomProfession('');
      await refresh(search.trim());
      setHighlightId(created.id);
      OperationsApi.professions().then(setProfessions).catch(() => undefined);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not create the worker ID.');
    } finally {
      setCreating(false);
    }
  }

  async function toggleActive(worker: WorkerRecord) {
    setBusyId(worker.id);
    try {
      await OperationsApi.updateWorker(worker.id, { is_active: !worker.is_active });
      await refresh(search.trim());
      setHighlightId(worker.id);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Update failed.');
    } finally {
      setBusyId('');
    }
  }

  async function toggleAvailable(worker: WorkerRecord) {
    setBusyId(worker.id);
    try {
      await OperationsApi.updateWorker(worker.id, { is_available: !worker.is_available });
      await refresh(search.trim());
      setHighlightId(worker.id);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Update failed.');
    } finally {
      setBusyId('');
    }
  }

  async function submitReset() {
    if (!resetTarget) return;
    if (resetPassword.length < 8) return setResetError('Password must be at least 8 characters.');
    setResetError(''); setResetBusy(true);
    try {
      await OperationsApi.updateWorker(resetTarget.id, { new_password: resetPassword });
      const target = resetTarget;
      setResetTarget(null); setResetPassword('');
      await refresh(search.trim());
      setHighlightId(target.id);
      setToast({ message: `Password reset for ${target.full_name}.` });
    } catch (cause) {
      setResetError(cause instanceof Error ? cause.message : 'Password reset failed.');
    } finally {
      setResetBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(''); setDeleteBusy(true);
    try {
      await OperationsApi.deleteWorker(deleteTarget.id);
      const target = deleteTarget;
      setDeleteTarget(null);
      await refresh(search.trim());
      setToast({ message: `${target.full_name}'s worker ID was deleted.` });
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : 'Delete failed.');
    } finally {
      setDeleteBusy(false);
    }
  }

  function openDelete(worker: WorkerRecord) {
    setDeleteTarget(worker); setDeleteError('');
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <motion.section className="ops-card ops-card-pad" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4, ease: rowEase }}>
        <div className="ops-section-title">
          <div>
            <h2><UserPlus size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />Create Worker ID</h2>
            <p>Register staff accounts — credentials are shared with the worker for the Staff &amp; Operations login.</p>
          </div>
        </div>
        <form onSubmit={createWorker} className="ops-form-grid" noValidate>
          <label className="ops-field"><span>Full name</span><input className="ops-input" value={fullName} onChange={event => setFullName(event.target.value)} placeholder="Worker's full name" /></label>
          <label className="ops-field"><span>Profession / role</span>
            <select className="ops-select" value={profession} onChange={event => setProfession(event.target.value)}>
              <option value="">Select profession…</option>
              {professions.map(item => <option key={item} value={item}>{item}</option>)}
              <option value="__custom">Custom role…</option>
            </select>
          </label>
          {profession === '__custom' && (
            <label className="ops-field"><span>Custom profession</span><input className="ops-input" value={customProfession} onChange={event => setCustomProfession(event.target.value)} placeholder="e.g. Bridge Welder" /></label>
          )}
          <label className="ops-field"><span>Phone number (unique)</span>
            <div className="ops-phone-row">
              <select className="ops-select" value={countryCode} onChange={event => setCountryCode(event.target.value)} aria-label="Country code">{countryCodes.map(code => <option key={code}>{code}</option>)}</select>
              <input className="ops-input" inputMode="numeric" value={phone} onChange={event => setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="98765 43210" />
            </div>
          </label>
          <label className="ops-field"><span>Password (min 8 characters)</span><input className="ops-input" type="text" value={password} onChange={event => setPassword(event.target.value)} placeholder="Set a secure password" autoComplete="new-password" /></label>
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button className="ops-btn ops-btn-primary" type="submit" disabled={creating} style={{ width: '100%' }}>
              {creating ? <Loader2 size={15} className="ops-spin" /> : <><ShieldCheck size={15} /> Create Worker ID</>}
            </button>
          </div>
        </form>
        {formError && <p className="ops-form-error" role="alert">{formError}</p>}
        {formNote && <p className="ops-form-note" role="status">{formNote}</p>}
      </motion.section>

      <section>
        <div className="ops-toolbar">
          <div className="ops-section-title" style={{ margin: 0, flex: 1 }}>
            <div><h2>Worker roster</h2><p>{workers.length} account{workers.length === 1 ? '' : 's'} · sorted by rating</p></div>
          </div>
          <div className="ops-search" style={{ maxWidth: 300 }}>
            <Search size={15} />
            <input className="ops-input" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, phone, profession…" />
          </div>
        </div>

        {loadError && <p className="ops-form-error" role="alert">{loadError}</p>}
        {loading ? (
          <div className="ops-loading"><Loader2 size={30} className="ops-spin" /> Loading workers…</div>
        ) : (
          <>
            <div className="ops-table-wrap">
              <table className="ops-table">
                <thead>
                  <tr><th>Worker</th><th>Profession</th><th>Phone</th><th style={{ textAlign: 'center' }}>Active jobs</th><th>Rating</th><th>On time</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {workers.map((worker, index) => (
                    <motion.tr
                      key={worker.id}
                      className={highlightId === worker.id ? 'ops-row-flash' : undefined}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: .35, delay: Math.min(index * 0.03, 0.3), ease: rowEase }}
                    >
                      <td><div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><span className="ops-worker-avatar" style={{ width: 30, height: 30, fontSize: .66 }}>{initials(worker.full_name)}</span><strong>{worker.full_name}</strong></div></td>
                      <td>{worker.profession}</td>
                      <td className="ops-mono">{worker.phone}</td>
                      <td style={{ textAlign: 'center' }}><span className={`ops-load ${worker.active_jobs_count >= 3 ? 'busy' : ''}`}>{worker.active_jobs_count}</span></td>
                      <td><RatingStars score={worker.rating_score} /></td>
                      <td className="ops-mono">{worker.on_time_completions}/{worker.total_completed}</td>
                      <td>
                        <span className={`ops-badge ${worker.is_active ? 'resolved' : 'rejected'}`}>{worker.is_active ? 'Active' : 'Disabled'}</span>
                        {!worker.is_available && worker.is_active && <span className="ops-badge review" style={{ marginLeft: 5 }}>Unavailable</span>}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={busyId === worker.id} onClick={() => void toggleAvailable(worker)}>{worker.is_available ? 'Mark busy' : 'Mark free'}</button>
                          <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={busyId === worker.id} onClick={() => { setResetTarget(worker); setResetPassword(''); setResetError(''); }}><KeyRound size={12} /> Reset</button>
                          <button type="button" className={`ops-btn ops-btn-sm ${worker.is_active ? 'ops-btn-danger' : 'ops-btn-gold'}`} disabled={busyId === worker.id} onClick={() => void toggleActive(worker)}>{worker.is_active ? 'Disable' : 'Enable'}</button>
                          <button type="button" className="ops-btn ops-btn-danger ops-btn-sm" disabled={busyId === worker.id} onClick={() => openDelete(worker)} aria-label={`Delete ${worker.full_name}`}><Trash2 size={12} /> Delete</button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                  {workers.length === 0 && <tr><td colSpan={8}><div className="ops-empty">No worker accounts yet. Create the first Worker ID above.</div></td></tr>}
                </tbody>
              </table>
            </div>

            <div className="ops-cards">
              {workers.map((worker, index) => (
                <motion.article
                  key={worker.id}
                  className={`ops-mobile-card ${highlightId === worker.id ? 'ops-card-flash' : ''}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: .38, delay: Math.min(index * 0.04, 0.32), ease: rowEase }}
                >
                  <div className="ops-mobile-card-head">
                    <div style={{ display: 'flex', gap: 9, alignItems: 'center' }}>
                      <span className="ops-worker-avatar">{initials(worker.full_name)}</span>
                      <div><h3>{worker.full_name}</h3><p>{worker.profession} · <span className="ops-mono">{worker.phone}</span></p></div>
                    </div>
                    <span className={`ops-badge ${worker.is_active ? 'resolved' : 'rejected'}`}>{worker.is_active ? 'Active' : 'Disabled'}</span>
                  </div>
                  <div className="ops-mobile-card-meta">
                    <RatingStars score={worker.rating_score} />
                    <span>{worker.on_time_completions}/{worker.total_completed} on time</span>
                    <span className={`ops-load ${worker.active_jobs_count >= 3 ? 'busy' : ''}`}>{worker.active_jobs_count} active jobs</span>
                    {!worker.is_available && <span className="ops-badge review">Unavailable</span>}
                  </div>
                  <div className="ops-mobile-card-actions">
                    <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={busyId === worker.id} onClick={() => void toggleAvailable(worker)}>{worker.is_available ? 'Mark busy' : 'Mark free'}</button>
                    <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={busyId === worker.id} onClick={() => { setResetTarget(worker); setResetPassword(''); setResetError(''); }}><KeyRound size={12} /> Reset</button>
                    <button type="button" className={`ops-btn ops-btn-sm ${worker.is_active ? 'ops-btn-danger' : 'ops-btn-gold'}`} disabled={busyId === worker.id} onClick={() => void toggleActive(worker)}>{worker.is_active ? 'Disable' : 'Enable'}</button>
                    <button type="button" className="ops-btn ops-btn-danger ops-btn-sm" disabled={busyId === worker.id} onClick={() => openDelete(worker)}><Trash2 size={12} /> Delete</button>
                  </div>
                </motion.article>
              ))}
              {workers.length === 0 && <div className="ops-empty">No worker accounts yet. Create the first Worker ID above.</div>}
            </div>
          </>
        )}
      </section>

      <AnimatePresence>
        {resetTarget && (
          <motion.div className="ops-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setResetTarget(null)}>
            <motion.div className="ops-modal" style={{ width: 'min(420px, 100%)' }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: .3, ease: rowEase }} onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Reset worker password">
              <div className="ops-modal-head">
                <div><h3>Reset password</h3><p>{resetTarget.full_name} · {resetTarget.phone}</p></div>
                <button type="button" className="ops-modal-close" onClick={() => setResetTarget(null)} aria-label="Close"><X size={16} /></button>
              </div>
              <div className="ops-modal-body">
                <label className="ops-field"><span>New password (min 8 characters)</span><input className="ops-input" type="text" value={resetPassword} onChange={event => setResetPassword(event.target.value)} autoComplete="new-password" /></label>
                {resetError && <p className="ops-form-error" role="alert">{resetError}</p>}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="ops-btn ops-btn-ghost" onClick={() => setResetTarget(null)}>Cancel</button>
                  <button type="button" className="ops-btn ops-btn-primary" onClick={() => void submitReset()} disabled={resetBusy}>{resetBusy ? <Loader2 size={15} className="ops-spin" /> : 'Set password'}</button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleteTarget && (
          <motion.div className="ops-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDeleteTarget(null)}>
            <motion.div className="ops-modal" style={{ width: 'min(440px, 100%)' }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: .3, ease: rowEase }} onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Delete worker">
              <div className="ops-modal-head">
                <div><h3>Delete worker ID?</h3><p>{deleteTarget.full_name} · {deleteTarget.profession} · {deleteTarget.phone}</p></div>
                <button type="button" className="ops-modal-close" onClick={() => setDeleteTarget(null)} aria-label="Close"><X size={16} /></button>
              </div>
              <div className="ops-modal-body">
                <p className="ops-form-note" style={{ margin: 0 }}>
                  This permanently removes the account and its login. Completed report history is kept.
                  {deleteTarget.active_jobs_count > 0 && <> This worker currently has <strong>{deleteTarget.active_jobs_count} active job(s)</strong> — reassign or complete them first.</>}
                </p>
                {deleteError && <p className="ops-form-error" role="alert">{deleteError}</p>}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="ops-btn ops-btn-ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
                  <button type="button" className="ops-btn ops-btn-danger" onClick={() => void confirmDelete()} disabled={deleteBusy}>
                    {deleteBusy ? <Loader2 size={15} className="ops-spin" /> : <><Trash2 size={14} /> Delete worker</>}
                  </button>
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