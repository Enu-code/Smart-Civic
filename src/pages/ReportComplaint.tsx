import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, CheckCircle2, ChevronDown, ChevronUp, Crosshair, Loader2, MapPin, Mic, Navigation, ScanLine, Send, X } from 'lucide-react';
import type { ComplaintCategory, DamageDetection, Priority } from '../data/mockComplaints';
import { categoryDepartments } from '../data/mockComplaints';
import { useApp } from '../context/AppContext';
import { submitComplaintReport } from '../services/adminComplaintBackend';
import { detectRoadDamage } from '../services/damageDetection';
import VoiceProblemRecorder from '../components/ui/VoiceProblemRecorder';
import '../styles/ReportComplaint.css';

const categories: ComplaintCategory[] = ['Garbage', 'Potholes', 'Water Leakage', 'Streetlights', 'Sewage', 'Public Safety', 'Other / Unknown'];
type FormState = { site: string; lat: number | null; lng: number | null; category: ComplaintCategory | ''; description: string; priority: Priority };
const sheetEase = [0.22, 1, 0.36, 1] as const;
const ReportLocationMap = lazy(() => import('../components/ReportLocationMap'));

async function addressFor(lat: number, lng: number) {
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`);
    if (!response.ok) throw new Error('Reverse geocoding failed');
    const data = await response.json() as { display_name?: string };
    return data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } catch { return `${lat.toFixed(5)}, ${lng.toFixed(5)}`; }
}

export default function ReportComplaint() {
  const { state, dispatch } = useApp();
  const [form, setForm] = useState<FormState>({ site: '', lat: null, lng: null, category: '', description: '', priority: 'Medium' });
  const [showMap, setShowMap] = useState(false); const [isLocating, setIsLocating] = useState(false); const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [success, setSuccess] = useState(''); const [cameraOpen, setCameraOpen] = useState(false); const [cameraStream, setCameraStream] = useState<MediaStream | null>(null); const [cameraStatus, setCameraStatus] = useState('Starting camera…'); const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState(''); const [cameraError, setCameraError] = useState(''); const [flash, setFlash] = useState(false);
  const [voiceAudio, setVoiceAudio] = useState<Blob | null>(null);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState('en-IN');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceRecorderKey, setVoiceRecorderKey] = useState(0);
  const [damageDetection, setDamageDetection] = useState<DamageDetection | null>(null);
  const [scanningDamage, setScanningDamage] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null); const streamRef = useRef<MediaStream | null>(null);
  const voiceTranscriptRef = useRef('');
  useEffect(() => {
    if (!cameraOpen || !cameraStream) return;
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = cameraStream;
    const onReady = () => setCameraStatus(video.videoWidth > 0 ? 'Camera ready' : 'Waiting for camera video…');
    const onEnded = () => setCameraStatus('Camera stream ended. Retry to reconnect.');
    cameraStream.getVideoTracks().forEach(track => track.addEventListener('ended', onEnded));
    video.addEventListener('loadedmetadata', onReady);
    void video.play().then(onReady).catch(() => setCameraStatus('Camera is open. Tap Retry if the preview stays blank.'));
    if (video.videoWidth > 0) onReady();
    return () => {
      video.removeEventListener('loadedmetadata', onReady);
      cameraStream.getVideoTracks().forEach(track => track.removeEventListener('ended', onEnded));
      if (video.srcObject === cameraStream) video.srcObject = null;
    };
  }, [cameraOpen, cameraStream]);
  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), []);
  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !isSubmitting) setConfirmOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmOpen, isSubmitting]);
  const locate = useCallback(() => {
    if (!navigator.geolocation) { setError('Location is not supported by this browser.'); return; }
    setIsLocating(true); setError('');
    navigator.geolocation.getCurrentPosition(position => {
      const { latitude: lat, longitude: lng } = position.coords;
      setForm(previous => ({ ...previous, lat, lng, site: `${lat.toFixed(5)}, ${lng.toFixed(5)}` }));
      setIsLocating(false);
      void addressFor(lat, lng).then(address => setForm(previous => previous.lat === lat && previous.lng === lng ? { ...previous, site: address } : previous));
    }, () => { setIsLocating(false); setError('Allow location access, then tap Refresh live location.'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(locate, 0);
    return () => window.clearTimeout(timer);
  }, [locate]);
  async function openCamera() {
    setCameraError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Live camera is unavailable. Open this app over HTTPS on a device with a camera.');
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      setCameraStream(null);
      let stream: MediaStream;
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
      catch { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); }
      streamRef.current = stream; setCameraStream(stream); setCameraStatus('Starting camera…'); setCameraOpen(true);
    } catch (cause) { setCameraError(cause instanceof Error ? cause.message : 'Could not open the live camera. Check camera permission.'); }
  }
  function closeCamera() { streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null; setCameraStream(null); setCameraOpen(false); }
  function capturePhoto() {
    const video = videoRef.current; if (!video || photos.length >= 2) return;
    if (!video.videoWidth || !video.videoHeight || streamRef.current?.getVideoTracks().every(track => track.readyState === 'ended')) { setCameraStatus('No live video available. Retry the camera before capturing.'); return; }
    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d'); if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height); const stamp = new Date().toLocaleString();
    const barHeight = Math.max(26, Math.round(canvas.height * .06));
    context.fillStyle = 'rgba(7,30,24,.72)'; context.fillRect(0, canvas.height - barHeight, canvas.width, barHeight);
    context.fillStyle = '#fff'; context.font = `${Math.max(12, Math.round(canvas.width / 42))}px sans-serif`; context.fillText(stamp, 12, canvas.height - Math.round(barHeight / 3));
    const dataUrl = canvas.toDataURL('image/jpeg', .72);
    setPhotos(current => [...current, dataUrl]); setFlash(true); window.setTimeout(() => setFlash(false), 180); closeCamera();
    void runDamageDetection(dataUrl);
  }
  async function runDamageDetection(photo: string) {
    setScanningDamage(true);
    const result = await detectRoadDamage(photo);
    setScanningDamage(false);
    setDamageDetection(result);
    if (result?.detected) setForm(previous => previous.category ? previous : { ...previous, category: 'Potholes' });
  }
  function updateVoiceTranscript(chunk: string) {
    if (!chunk) {
      const previous = voiceTranscriptRef.current;
      voiceTranscriptRef.current = '';
      setVoiceTranscript('');
      if (previous) setForm(current => ({ ...current, description: current.description.endsWith(previous) ? current.description.slice(0, -previous.length).trimEnd() : current.description }));
      return;
    }
    voiceTranscriptRef.current = [voiceTranscriptRef.current, chunk].filter(Boolean).join(' ').trim();
    setVoiceTranscript(voiceTranscriptRef.current);
    setForm(current => ({ ...current, description: [current.description, chunk].filter(Boolean).join(' ').trim() }));
  }
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (!form.category) return setError('Choose an issue category.');
    if (voiceRecording) return setError('Stop the voice recording and wait for it to finish saving before submitting.');
    if (!form.description.trim()) return setError('Describe the issue before submitting.');
    if (form.lat === null || form.lng === null || !form.site.trim()) return setError('Add a location using live GPS or the map.');
    const citizen = state.currentUser;
    if (!citizen || citizen.role !== 'citizen') return setError('Sign in with a citizen account before submitting a report.');
    setConfirmOpen(true);
  }
  function closeConfirm() { if (!isSubmitting) setConfirmOpen(false); }
  async function confirmSubmit() {
    const citizen = state.currentUser;
    const category = form.category;
    if (!citizen || citizen.role !== 'citizen' || form.lat === null || form.lng === null || !category) { setConfirmOpen(false); return setError('Sign in with a citizen account and add a location before submitting.'); }
    setIsSubmitting(true);
    const snapshot = {
      title: `${category} issue`, description: form.description.trim(), category, priority: form.priority,
      location: { lat: form.lat, lng: form.lng, address: form.site },
      photos: [...photos], voiceAudio, voiceLanguage: voiceAudio ? voiceLanguage : '', voiceTranscript, damageDetection,
    };
    const session = { name: citizen.name, phone: citizen.phone || '', role: 'user' as const, loggedInAt: '' };
    const tempId = `LOCAL-${Date.now()}`;
    const now = new Date().toISOString();
    const optimisticAudio = snapshot.voiceAudio ? URL.createObjectURL(snapshot.voiceAudio) : '';
    dispatch({ type: 'ADD_COMPLAINT', payload: {
      id: tempId, title: snapshot.title, description: snapshot.description, category, status: 'Submitted', priority: snapshot.priority,
      location: snapshot.location, imageUrl: snapshot.photos[0] || '', photos: snapshot.photos,
      voiceAudioUrl: optimisticAudio, voiceLanguage: snapshot.voiceLanguage, voiceTranscript: snapshot.voiceTranscript,
      damageDetection: snapshot.damageDetection,
      citizenId: citizen.id, citizenName: citizen.name, citizenPhone: citizen.phone || undefined,
      department: categoryDepartments[category], createdAt: now, updatedAt: now, estimatedResolution: '', upvotes: 0, timeline: [],
    } });
    setConfirmOpen(false); setError('');
    setSuccess('Report submitted — syncing with the civic server…');
    setForm({ site: '', lat: null, lng: null, category: '', description: '', priority: 'Medium' }); setPhotos([]);
    setVoiceAudio(null); setVoiceTranscript(''); voiceTranscriptRef.current = ''; setVoiceLanguage('en-IN'); setVoiceRecorderKey(value => value + 1); setDamageDetection(null); setScanningDamage(false);
    try {
      const report = await submitComplaintReport({ ...snapshot, imageUrl: snapshot.photos[0] || '' }, session);
      dispatch({ type: 'REMOVE_COMPLAINT', payload: tempId });
      dispatch({ type: 'ADD_COMPLAINT', payload: report });
      setSuccess(`Report ${report.id} sent successfully.`);
    } catch (cause) {
      dispatch({ type: 'REMOVE_COMPLAINT', payload: tempId });
      setSuccess('');
      setError(cause instanceof Error ? cause.message : 'The report could not be saved. Please try again.');
    } finally {
      if (optimisticAudio) URL.revokeObjectURL(optimisticAudio);
      window.setTimeout(() => setSuccess(''), 3200);
    }
  }
  const point: [number, number] = [form.lat ?? 0, form.lng ?? 0];
  const gpsLocked = form.lat !== null && form.lng !== null;
  return <div className="report-container">
    <header className="report-header"><div className="report-logo-wrapper"><MapPin size={22} /></div><p className="report-kicker">CIVIC REPORT</p><h2 className="report-title">What needs attention?</h2><p className="report-intro">Share a local issue with your civic response team.</p></header>
    {success && <div className="report-success" role="status"><CheckCircle2 size={21} /> {success}</div>}
    <form onSubmit={handleSubmit} className="report-form" noValidate>
      <section className="report-section">
        <div className="report-section-heading"><span>Live location</span><button type="button" className="report-inline-action" onClick={locate} disabled={isLocating}>{isLocating ? <Loader2 size={14} className="spinner" /> : <Crosshair size={14} />} {form.lat === null ? 'Allow location' : 'Refresh location'}</button></div>
        <label className="form-input-container"><Navigation size={18} /><input className="form-input" value={form.site} onChange={event => setForm(previous => ({ ...previous, site: event.target.value }))} placeholder="GPS address or street / landmark" /></label>
        <div className="report-location-status">
          <span className={`report-gps-dot ${gpsLocked ? 'locked' : ''}`} aria-hidden="true" />
          <span className="report-gps-text">{isLocating ? 'Detecting your location…' : gpsLocked ? (form.site.split(',')[0] || 'Location detected') : 'GPS not set yet'}</span>
          <button type="button" className="report-map-toggle" onClick={() => setShowMap(value => !value)} aria-expanded={showMap}>
            <MapPin size={14} /> {showMap ? 'Hide Map' : 'Show Map'} {showMap ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {showMap && (
            <motion.div className="report-map-collapse" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .35, ease: sheetEase }}>
              {gpsLocked ? (
                <Suspense fallback={<div className="report-map-empty">Loading map…</div>}><ReportLocationMap point={point} onPick={(lat, lng) => { setForm(previous => ({ ...previous, lat, lng, site: `${lat.toFixed(5)}, ${lng.toFixed(5)}` })); void addressFor(lat, lng).then(address => setForm(previous => previous.lat === lat && previous.lng === lng ? { ...previous, site: address } : previous)); }} /></Suspense>
              ) : (
                <div className="report-map-empty"><MapPin size={18} /><p>Allow location access or refresh GPS to drop a pin, then adjust it on the map.</p></div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
      <section className="report-section"><div className="report-section-heading"><span>Issue category</span></div><div className="report-category-options always-open">{categories.map(category => <button key={category} type="button" className={form.category === category ? 'selected' : ''} onClick={() => setForm(previous => ({ ...previous, category }))}>{category}{form.category === category && <CheckCircle2 size={14} />}</button>)}</div></section>
      <section className="report-section"><div className="report-section-heading"><span>Describe the issue</span></div><VoiceProblemRecorder key={voiceRecorderKey} onAudioChange={setVoiceAudio} onTranscript={updateVoiceTranscript} onLanguageChange={setVoiceLanguage} onRecordingChange={setVoiceRecording} /><textarea className="form-textarea" value={form.description} onChange={event => setForm(previous => ({ ...previous, description: event.target.value }))} placeholder="What happened? Add details that will help the response team." rows={4} />{voiceTranscript && <small className="voice-transcript-note">Voice transcript added to your description.</small>}</section>
      <section className="report-section"><div className="report-section-heading"><span>Priority</span></div><div className="priority-container">{(['Low', 'Medium', 'High', 'Critical'] as Priority[]).map(priority => <button key={priority} type="button" className={`priority-btn ${form.priority === priority ? 'active' : ''}`} onClick={() => setForm(previous => ({ ...previous, priority }))}>{priority}</button>)}</div></section>
      <section className="report-section"><div className="report-section-heading"><span>Live camera photos</span><span>{photos.length} / 2 taken</span></div>{cameraOpen ? <div className={`camera-capture ${flash ? 'shutter-flash' : ''}`}><video ref={videoRef} autoPlay playsInline muted /><p className="camera-status" role="status">{cameraStatus}</p><div><button type="button" onClick={openCamera}>Retry</button><button type="button" onClick={closeCamera}><X size={16} /> Cancel</button><button type="button" onClick={capturePhoto} disabled={photos.length >= 2}><Camera size={16} /> Capture photo</button></div></div> : <button type="button" className="camera-open" onClick={openCamera} disabled={photos.length >= 2}><Camera size={19} /> {photos.length >= 2 ? 'Max 2 live photos reached' : 'Open live camera'}</button>}{cameraError && <p className="report-error" role="alert">{cameraError}</p>}<div className="camera-photos">{photos.map((photo, index) => <div className="camera-preview" key={photo}><img src={photo} alt={`Live report attachment ${index + 1}`} /><button type="button" onClick={() => setPhotos(current => current.filter((_, photoIndex) => photoIndex !== index))} aria-label={`Remove photo ${index + 1}`}><X size={15} /></button></div>)}</div>{scanningDamage && <p className="damage-scanning" role="status"><Loader2 size={13} className="spinner" /> Scanning road surface…</p>}{!scanningDamage && damageDetection && <p className={`damage-result ${damageDetection.detected ? 'hit' : 'clear'}`} role="status"><ScanLine size={13} /> {damageDetection.summary}</p>}</section>
      {error && !confirmOpen && <p className="report-error" role="alert">{error}</p>}
      <button type="submit" className="submit-btn" disabled={isSubmitting}>{isSubmitting ? <Loader2 size={19} className="spinner" /> : <Send size={18} />} {isSubmitting ? 'Sending report…' : 'Send civic report'}</button>
    </form>

    <AnimatePresence>
      {confirmOpen && (
        <motion.div className="report-confirm-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .22 }} onClick={closeConfirm}>
          <motion.div
            className="report-confirm-sheet" role="dialog" aria-modal="true" aria-label="Confirm report submission"
            initial={{ opacity: 0, y: 36, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: .98 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            onClick={event => event.stopPropagation()}
          >
            <header className="report-confirm-head">
              <div><p>CONFIRM SUBMISSION</p><h3>Send this civic report?</h3></div>
              <button type="button" className="report-confirm-close" onClick={closeConfirm} disabled={isSubmitting} aria-label="Cancel and keep editing"><X size={16} /></button>
            </header>
            <div className="report-confirm-body">
              <div className="report-confirm-badges">
                <span className="report-confirm-category">{form.category}</span>
                <span className={`report-confirm-priority ${form.priority.toLowerCase()}`}>{form.priority} priority</span>
              </div>
              <p className="report-confirm-description">{form.description}</p>
              {voiceAudio && <div className="report-confirm-voice"><Mic size={14} /> Voice note attached · {voiceLanguage}{voiceTranscript ? ' · transcript included' : ''}</div>}
              {photos.length > 0 && (
                <div className="report-confirm-photos">
                  {photos.map((photo, index) => <img key={photo} src={photo} alt={`Report photo ${index + 1}`} />)}
                </div>
              )}
              <div className="report-confirm-location">
                <MapPin size={16} />
                <div><strong>{form.site}</strong><span>GPS {form.lat?.toFixed(5)}, {form.lng?.toFixed(5)}</span></div>
              </div>
              {error && <p className="report-error" role="alert">{error}</p>}
            </div>
            <footer className="report-confirm-actions">
              <button type="button" className="report-confirm-cancel" onClick={closeConfirm} disabled={isSubmitting}>Cancel</button>
              <button type="button" className="report-confirm-send" onClick={() => void confirmSubmit()} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 size={17} className="spinner" /> : <Send size={16} />} {isSubmitting ? 'Sending…' : 'Confirm Report'}
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  </div>;
}
