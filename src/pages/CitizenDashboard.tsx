import { useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { CheckCircle2, Clock3, MapPinned, Plus, ScanLine, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Complaint } from '../data/mockComplaints';
import '../styles/CitizenDashboard.css';

const isResolved = (report: Complaint) => report.status === 'Resolved';

export default function CitizenDashboard() {
  const { state } = useApp();
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Resolved'>('All');
  const [expanded, setExpanded] = useState<string | null>(null);
  const user = state.currentUser;
  const userId = user?.id;
  const reports = useMemo(() => state.complaints.filter(report => report.citizenId === userId), [state.complaints, userId]);
  const visibleReports = useMemo(() => reports.filter(report => filter === 'All' || (filter === 'Resolved' ? isResolved(report) : !isResolved(report))), [filter, reports]);
  const resolvedCount = useMemo(() => reports.filter(isResolved).length, [reports]);
  const damageCount = useMemo(() => reports.filter(report => report.damageDetection?.detected).length, [reports]);
  const pending = reports.length - resolvedCount;
  const activeArea = reports[0]?.location.address.split(',')[0] || 'Not set';
  if (!state.authenticated || !user || user.role !== 'citizen') return <Navigate to="/" replace />;
  return <div className="mobile-dashboard">
    <section className="dashboard-hero"><p>HELLO, {user.name.split(' ')[0].toUpperCase()}</p><h2>Your civic activity</h2><span>Every report helps shape a better neighborhood.</span></section>
    <section className="kpi-grid"><article><Send size={18} /><strong>{reports.length}</strong><span>Total reports</span></article><article><CheckCircle2 size={18} /><strong>{resolvedCount}</strong><span>Resolved</span></article><article><Clock3 size={18} /><strong>{pending}</strong><span>Pending</span></article><article><MapPinned size={18} /><strong className="area-name">{activeArea}</strong><span>Active area</span></article></section>
    {damageCount > 0 && <div className="damage-summary" role="status"><ScanLine size={15} /> <strong>{damageCount}</strong>&nbsp;of {reports.length} {reports.length === 1 ? 'report' : 'reports'} flagged road damage by the AI scan</div>}
    <section className="reports-feed"><div className="section-heading"><div><p>MY REPORTS</p><h2>Track your submissions</h2></div><span>{reports.length}</span></div><div className="report-filter-pills">{(['All', 'Pending', 'Resolved'] as const).map(item => <button key={item} type="button" className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div>{visibleReports.length ? <div className="report-list">{visibleReports.map(report => { const firstPhoto = report.photos?.[0] || report.imageUrl; return <article key={report.id} className={`report-feed-card ${expanded === report.id ? 'expanded' : ''}`} onClick={() => setExpanded(value => value === report.id ? null : report.id)}><div className="report-feed-main">{firstPhoto ? <img src={firstPhoto} alt="Submitted issue" /> : <div className="report-photo-placeholder"><Plus size={17} /></div>}<div><div className="report-card-meta"><span className={isResolved(report) ? 'resolved' : ''}>{isResolved(report) ? 'Resolved' : 'Pending'}</span>{report.damageDetection && <span className={`damage-badge ${report.damageDetection.detected ? 'hit' : 'clear'}`}>{report.damageDetection.detected ? `${report.damageDetection.primary_label} Detected • ${Math.round((report.damageDetection.detections.find(d => d.label === report.damageDetection?.primary_label)?.confidence ?? report.damageDetection.detections[0]?.confidence ?? 0) * 100)}%` : 'No Road Damage'}</span>}<time>{new Date(report.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time></div><h3>{report.title}</h3><p><MapPinned size={13} /> {report.location.address}</p>{report.damageDetection?.detected && <p className="damage-detail"><ScanLine size={12} /> {report.damageDetection.detections.length} {report.damageDetection.detections.length === 1 ? 'detection' : 'detections'}: {report.damageDetection.detections.map(d => `${d.label} ${Math.round(d.confidence * 100)}%`).join(' · ')}</p>}</div></div>{report.voiceAudioUrl && <audio className="report-voice-audio" controls preload="metadata" src={report.voiceAudioUrl} aria-label="Voice report audio" onClick={event => event.stopPropagation()} />}{expanded === report.id && <div className="report-expand">{report.photos && report.photos.length > 1 && <div className="dashboard-photo-strip">{report.photos.map((photo, index) => <img key={index} src={photo} alt={`Report photo ${index + 1}`} />)}</div>}<p>{report.description}</p>{report.voiceTranscript && <p><strong>Voice transcript:</strong> {report.voiceTranscript}</p>}<small>{report.id} · {report.category} · {report.priority} priority · GPS {report.location.lat.toFixed(5)}, {report.location.lng.toFixed(5)}</small></div>}</article>;})}</div> : <div className="dashboard-empty"><Send size={24} /><p>No reports in this filter yet.</p></div>}</section>
  </div>;
}
