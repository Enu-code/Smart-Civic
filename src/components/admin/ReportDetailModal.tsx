import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, CheckCircle2, Clock, Loader2, MapPin, Mic, Navigation, UserPlus, X } from 'lucide-react';
import type { Complaint, ComplaintStatus } from '../../data/mockComplaints';
import { ApiService, resolveMediaUrl } from '../../api';
import { useApp } from '../../context/AppContext';
import { AssignedWorkerChip, OpsPriorityBadge, OpsStatusBadge } from './opsShared';
import { formatTimestamp } from './opsUtils';

const STATUS_OPTIONS: ComplaintStatus[] = ['Submitted', 'Under Review', 'In Progress', 'Pending Verification', 'Resolved', 'Rejected'];
const FINAL_STATUSES: ComplaintStatus[] = ['Resolved', 'Rejected'];
const rowEase = [0.22, 1, 0.36, 1] as const;

interface ReportDetailModalProps {
  complaint: Complaint;
  onClose: () => void;
  onAssign: (complaint: Complaint) => void;
}

export default function ReportDetailModal({ complaint, onClose, onAssign }: ReportDetailModalProps) {
  const { dispatch } = useApp();
  const report = complaint;
  const [zoom, setZoom] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (zoom) setZoom('');
      else if (!statusBusy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom, statusBusy, onClose]);

  const photos = (report.photos?.length ? report.photos : report.image_url || report.image || report.imageUrl ? [report.image_url || report.image || report.imageUrl] : []).map(resolveMediaUrl).filter(Boolean);
  const afterPhoto = resolveMediaUrl(report.afterPhotoUrl);
  const audioUrl = resolveMediaUrl(report.voice_audio || report.voiceAudioUrl);
  const isFinal = FINAL_STATUSES.includes(report.status);
  const hasCoordinates = Number.isFinite(report.location.lat) && Number.isFinite(report.location.lng);

  async function changeStatus(next: ComplaintStatus) {
    if (next === report.status || statusBusy) return;
    const previous = report;
    const optimistic = { ...report, status: next, updatedAt: new Date().toISOString() };
    dispatch({ type: 'UPDATE_COMPLAINT', payload: optimistic });
    setStatusBusy(true); setError('');
    try {
      const saved = await ApiService.updateStatus(report.dbId || report.id, next, 'Updated from the report inspector.');
      dispatch({ type: 'UPDATE_COMPLAINT', payload: saved });
    } catch (cause) {
      dispatch({ type: 'UPDATE_COMPLAINT', payload: previous });
      setError(cause instanceof Error ? cause.message : 'Status update failed.');
    } finally {
      setStatusBusy(false);
    }
  }

  return (
    <motion.div className="ops-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !statusBusy && onClose()}>
      <motion.div
        className="ops-modal ops-detail-modal" role="dialog" aria-modal="true" aria-label={`Report ${report.id} details`}
        initial={{ opacity: 0, y: 20, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: .98 }}
        transition={{ duration: .24, ease: rowEase }}
        onClick={event => event.stopPropagation()}
      >
        <div className="ops-modal-head">
          <div>
            <h3>{report.title || 'Civic report'}</h3>
            <p><span className="ops-mono">{report.id}</span> · {report.category}{report.department ? ` · ${report.department}` : ''}</p>
          </div>
          <button type="button" className="ops-modal-close" onClick={onClose} aria-label="Close report details"><X size={16} /></button>
        </div>

        <div className="ops-modal-body">
          <div className="ops-detail-status-row">
            <OpsStatusBadge status={report.status} />
            <OpsPriorityBadge priority={report.priority} />
            {statusBusy && <Loader2 size={14} className="ops-spin" />}
            <label className="ops-detail-status-select">
              <span className="ops-detail-note">Move to</span>
              <select
                className="ops-select" value={report.status} disabled={statusBusy || isFinal}
                aria-label="Change report status"
                onChange={event => void changeStatus(event.target.value as ComplaintStatus)}
              >
                {STATUS_OPTIONS.map(status => <option key={status} value={status}>{status}</option>)}
              </select>
            </label>
            {report.status === 'Under Review' && (
              <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={statusBusy} onClick={() => void changeStatus('Submitted')}>
                Undo review
              </button>
            )}
            {report.status === 'Submitted' && (
              <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={statusBusy} onClick={() => void changeStatus('Under Review')}>
                Mark Under Review
              </button>
            )}
            {report.assignedWorkerName ? (
              <AssignedWorkerChip
                name={report.assignedWorkerName}
                profession={report.assignedWorkerProfession}
                onReassign={!isFinal ? () => onAssign(report) : undefined}
                busy={statusBusy}
              />
            ) : !isFinal && (
              <button type="button" className="ops-btn ops-btn-gold ops-btn-sm" onClick={() => onAssign(report)}>
                <UserPlus size={12} /> Assign worker
              </button>
            )}
          </div>
          {isFinal && <p className="ops-detail-note">{report.status} is a final status — the audit trail and worker ratings are locked for this report.</p>}
          {error && <p className="ops-form-error" role="alert">{error}</p>}

          <div className="ops-detail-grid">
            <div className="ops-detail-item"><span>Citizen</span><strong>{report.citizenName || 'Unknown'}{report.citizenPhone ? ` · ${report.citizenPhone}` : ''}</strong></div>
            <div className="ops-detail-item"><span>Submitted</span><strong>{formatTimestamp(report.createdAt)}</strong></div>
            <div className="ops-detail-item"><span>Location</span><strong><Navigation size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />{report.location.address || 'No address'}</strong></div>
            <div className="ops-detail-item"><span>Coordinates</span><strong className="ops-mono">{hasCoordinates ? `${report.location.lat.toFixed(5)}, ${report.location.lng.toFixed(5)}` : 'Not set'}</strong></div>
            {report.assignedWorkerName && (
              <div className="ops-detail-item"><span>Assigned worker</span><strong>{report.assignedWorkerName}{report.assignedWorkerProfession ? ` · ${report.assignedWorkerProfession}` : ''}</strong></div>
            )}
            {report.deadlineAt && (
              <div className="ops-detail-item"><span>Deadline</span><strong><Clock size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />{formatTimestamp(report.deadlineAt)}</strong></div>
            )}
            {report.updatedAt && report.updatedAt !== report.createdAt && (
              <div className="ops-detail-item"><span>Last update</span><strong>{formatTimestamp(report.updatedAt)}</strong></div>
            )}
            {(report.reworkCount ?? 0) > 0 && (
              <div className="ops-detail-item"><span>Rework</span><strong>×{report.reworkCount}</strong></div>
            )}
          </div>

          {report.description && (
            <div className="ops-detail-section">
              <h4>Description</h4>
              <p className="ops-detail-description">{report.description}</p>
            </div>
          )}

          <div className="ops-detail-section">
            <h4><Camera size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />Photos · {photos.length} attached</h4>
            {photos.length > 0 ? (
              <div className="ops-gallery">
                {photos.map((photo, index) => (
                  <button key={photo} type="button" onClick={() => setZoom(photo)} aria-label={`Zoom photo ${index + 1}`}>
                    <img src={photo} alt={`Report photo ${index + 1}`} loading="lazy" onError={() => console.error('[CivicSense media] report photo failed to load:', photo)} />
                    <span className="ops-gallery-tag">Photo {index + 1} · tap to zoom</span>
                  </button>
                ))}
              </div>
            ) : <p className="ops-detail-note">No photos were attached to this report.</p>}
            {afterPhoto && (
              <div className="ops-gallery ops-gallery-after">
                <button type="button" onClick={() => setZoom(afterPhoto)} aria-label="Zoom worker after photo">
                  <img src={afterPhoto} alt="Worker completion photo" loading="lazy" onError={() => console.error('[CivicSense media] completion photo failed to load:', afterPhoto)} />
                  <span className="ops-gallery-tag after">After · worker{report.completedOnTime === true ? ' · on time' : report.completedOnTime === false ? ' · late' : ''}</span>
                </button>
              </div>
            )}
            {report.completionNotes && <p className="ops-detail-note"><strong>Worker notes:</strong> {report.completionNotes}</p>}
          </div>

          <div className="ops-detail-section">
            <h4><Mic size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />Voice recording{report.voiceLanguage ? ` · ${report.voiceLanguage}` : ''}</h4>
            {audioUrl ? (
              <div className="ops-audio-row">
                <audio controls preload="metadata" src={audioUrl} aria-label="Voice report audio" onError={() => console.error('[CivicSense media] voice recording failed to load:', audioUrl)} />
              </div>
            ) : <p className="ops-detail-note">No voice recording was attached to this report.</p>}
            {report.voiceTranscript && <p className="ops-detail-description"><strong>Transcript:</strong> {report.voiceTranscript}</p>}
          </div>

          {report.timeline.length > 0 && (
            <div className="ops-detail-section">
              <h4><CheckCircle2 size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />Audit trail</h4>
              <div className="ops-timeline">
                {report.timeline.slice(0, 8).map((entry, index) => (
                  <div key={`${entry.date}-${index}`} className="ops-timeline-item">
                    <MapPin size={11} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span><strong>{entry.status || 'Update'}</strong> · {formatTimestamp(entry.date)}{entry.note ? ` — ${entry.note}` : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {zoom && (
          <motion.div className="ops-zoom-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .18 }} onClick={() => setZoom('')} role="dialog" aria-label="Photo zoom">
            <motion.img src={zoom} alt="Zoomed report photo" initial={{ scale: .94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: .96, opacity: 0 }} transition={{ duration: .22, ease: rowEase }} />
            <button type="button" className="ops-zoom-close" aria-label="Close zoom"><X size={18} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
