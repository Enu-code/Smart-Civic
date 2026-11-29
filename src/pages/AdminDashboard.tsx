import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle, BadgeCheck, BarChart3, CheckCircle, ClipboardList, Clock, Eye, Loader2, Timer, UserPlus,
} from 'lucide-react';
import {
  Area, AreaChart, CartesianGrid, Legend,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { ApiService, mapDjangoCategoryToReact, type AnalyticsOverview } from '../api';
import type { Complaint, ComplaintStatus } from '../data/mockComplaints';
import { timeAgo } from '../utils/helpers';
import { AssignedWorkerChip, OpsPriorityBadge, OpsStatusBadge } from '../components/admin/opsShared';
import AssignWorkerModal from '../components/admin/AssignWorkerModal';
import ReportDetailModal from '../components/admin/ReportDetailModal';
import ReportsQueue from '../components/admin/ReportsQueue';
import WorkersManager from '../components/admin/WorkersManager';
import WorkerReportsVerification from '../components/admin/WorkerReportsVerification';
import '../styles/Operations.css';

export type AdminTab = 'overview' | 'reports' | 'workers' | 'verification';

const CHART_COLORS = ['#0c3b2e', '#6d9773', '#b46617', '#ffba00', '#2878d0', '#8a6400', '#4b7f63', '#d98e32'];
const PRIORITY_COLORS = { Critical: '#b34332', High: '#b46617', Medium: '#2878d0', Low: '#6d9773' } as const;

const tooltipStyle = {
  backgroundColor: 'var(--cs-card)',
  border: '1px solid var(--cs-border)',
  borderRadius: '10px',
  color: 'var(--cs-text)',
  fontSize: '12px',
  fontFamily: 'Hanken Grotesk, sans-serif',
};

export default function AdminDashboard({ tab = 'overview' }: { tab?: AdminTab }) {
  const { state, dispatch } = useApp();
  const [loading, setLoading] = useState(tab === 'overview' || tab === 'reports');
  const [loadError, setLoadError] = useState('');
  const [analyticsData, setAnalyticsData] = useState<AnalyticsOverview | null>(null);
  const [assignTarget, setAssignTarget] = useState<Complaint | null>(null);
  const [inspectTarget, setInspectTarget] = useState<Complaint | null>(null);
  const [busyId, setBusyId] = useState('');
  const [highlightId, setHighlightId] = useState('');

  const inspecting = inspectTarget
    ? state.complaints.find(report => report.id === inspectTarget.id || (report.dbId && report.dbId === inspectTarget.dbId)) || inspectTarget
    : null;

  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(''), 1700);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  const refresh = useCallback(async () => {
    const [liveComplaints, analytics] = await Promise.all([
      ApiService.getComplaints(),
      ApiService.getAnalyticsOverview(),
    ]);
    dispatch({ type: 'SET_COMPLAINTS', payload: liveComplaints });
    setAnalyticsData(analytics);
  }, [dispatch]);

  useEffect(() => {
    if (tab !== 'overview' && tab !== 'reports') return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        await refresh();
        if (!cancelled) setLoadError('');
      } catch (cause) {
        if (!cancelled) setLoadError(cause instanceof Error ? cause.message : 'Could not load administrative data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timer = window.setTimeout(() => void load(), 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [tab, refresh]);

  async function quickStatus(report: Complaint, nextStatus: ComplaintStatus) {
    const previous = report;
    dispatch({ type: 'UPDATE_COMPLAINT', payload: { ...report, status: nextStatus, updatedAt: new Date().toISOString() } });
    setBusyId(report.id);
    try {
      const saved = await ApiService.updateStatus(report.dbId || report.id, nextStatus, 'Updated through the operations console.');
      dispatch({ type: 'UPDATE_COMPLAINT', payload: saved });
      setHighlightId(report.id);
      void refresh();
    } catch (cause) {
      dispatch({ type: 'UPDATE_COMPLAINT', payload: previous });
      alert(cause instanceof Error ? cause.message : 'Failed to update status');
    } finally {
      setBusyId('');
    }
  }

  // Dashboard charts and queues are derived only when their underlying API data changes.
  const dashboardData = useMemo(() => {
    const complaints = state.complaints;
    const totalComplaints = analyticsData?.summary?.total_complaints ?? complaints.length;
    const resolved = analyticsData?.summary?.resolved ?? complaints.filter(c => c.status === 'Resolved').length;
    const active = complaints.filter(c => c.status === 'In Progress' || c.status === 'Pending Verification').length;
    const critical = complaints.filter(c => c.priority === 'Critical').length;
    const categoryData = analyticsData?.by_category ? analyticsData.by_category.map(item => ({ name: mapDjangoCategoryToReact(item.category), value: item.count })) : Object.entries(complaints.reduce<Record<string, number>>((acc, c) => { acc[c.category] = (acc[c.category] || 0) + 1; return acc; }, {})).map(([name, value]) => ({ name, value }));
    const trendData = (analyticsData?.daily_trend ?? []).map(item => ({ week: item.date ? item.date.substring(5) : '', submitted: item.count, resolved: item.resolved }));
    const priorityData = (['Critical', 'High', 'Medium', 'Low'] as const).map(name => ({ name, count: complaints.filter(c => c.priority === name).length, color: PRIORITY_COLORS[name] }));
    const departments = Object.entries(complaints.reduce<Record<string, { total: number; resolved: number }>>((acc, c) => { const dept = c.department || 'General Dept.'; if (!acc[dept]) acc[dept] = { total: 0, resolved: 0 }; acc[dept].total++; if (c.status === 'Resolved') acc[dept].resolved++; return acc; }, {})).map(([name, data]) => ({ name: name.replace(' Dept.', ''), total: data.total, resolved: data.resolved, rate: Math.round((data.resolved / data.total) * 100) || 0 }));
    return { complaints, totalComplaints, resolved, active, critical, avgResolutionHours: analyticsData?.summary?.avg_resolution_hours ?? 0, categoryData, trendData, priorityData, departments, queueComplaints: [...complaints].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 12) };
  }, [analyticsData, state.complaints]);

  if (tab === 'workers') return <WorkersManager />;
  if (tab === 'verification') return <WorkerReportsVerification />;
  if (tab === 'reports') {
    if (loading) return <div className="ops-loading"><Loader2 size={32} className="ops-spin" /> Syncing reports…</div>;
    if (loadError) return <ErrorPanel message={loadError} onRetry={() => { setLoading(true); refresh().then(() => setLoadError('')).catch(cause => setLoadError(cause instanceof Error ? cause.message : 'Retry failed.')).finally(() => setLoading(false)); }} />;
    return <ReportsQueue complaints={state.complaints} onRefresh={refresh} />;
  }

  if (loading) return <div className="ops-loading"><Loader2 size={32} className="ops-spin" /> Syncing with command center…</div>;
  if (loadError) return <ErrorPanel message={loadError} onRetry={() => { setLoading(true); refresh().then(() => setLoadError('')).catch(cause => setLoadError(cause instanceof Error ? cause.message : 'Retry failed.')).finally(() => setLoading(false)); }} />;

  const { complaints, totalComplaints, resolved, active, critical, avgResolutionHours, categoryData, trendData, priorityData, departments, queueComplaints } = dashboardData;

  const hasReports = totalComplaints > 0 || complaints.length > 0;
  const hasTrend = trendData.some(item => item.submitted > 0 || item.resolved > 0);
  const categoryTotal = categoryData.reduce((sum, item) => sum + item.value, 0);
  const settle = { duration: .3, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div>
      <div className="ops-kpi-grid">
        <Kpi icon={<BarChart3 size={16} />} label="Total Complaints" value={totalComplaints} delay={0} />
        <Kpi icon={<Clock size={16} />} label="Active Cases" value={active} delay={0.05} />
        <Kpi icon={<CheckCircle size={16} />} label="Resolved" value={resolved} delay={0.1} />
        <Kpi icon={<AlertTriangle size={16} />} label="Critical Alerts" value={critical} delay={0.15} />
        <Kpi icon={<Timer size={16} />} label="Avg. Resolution" value={avgResolutionHours} suffix="h" delay={0.2} />
      </div>

      {!hasReports ? (
        <motion.section className="ops-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={settle}>
          <div className="ops-section-title" style={{ padding: '14px 16px 0' }}>
            <div><h2>Operations briefing</h2><p>No reports yet — the console is live and ready for citizen submissions.</p></div>
          </div>
          <div className="ops-briefing">
            <div className="ops-briefing-row">
              <span className="ops-briefing-icon"><ClipboardList size={16} /></span>
              <div className="ops-briefing-copy"><strong>Report queue is clear</strong><span>New citizen reports land here for triage, worker assignment, and status tracking.</span></div>
              <Link className="ops-btn ops-btn-ghost ops-btn-sm" to="/admin/reports">Open Reports</Link>
            </div>
            <div className="ops-briefing-row">
              <span className="ops-briefing-icon"><UserPlus size={16} /></span>
              <div className="ops-briefing-copy"><strong>Build your worker roster</strong><span>Create worker IDs to assign field jobs. The roster starts empty — no demo accounts.</span></div>
              <Link className="ops-btn ops-btn-gold ops-btn-sm" to="/admin/workers">Create Worker ID</Link>
            </div>
            <div className="ops-briefing-row">
              <span className="ops-briefing-icon"><BadgeCheck size={16} /></span>
              <div className="ops-briefing-copy"><strong>Verification queue empty</strong><span>Worker before/after completions will appear here for approval.</span></div>
              <Link className="ops-btn ops-btn-ghost ops-btn-sm" to="/admin/verification">View queue</Link>
            </div>
          </div>
        </motion.section>
      ) : (
      <>
      <div className="ops-grid-2">
        <motion.section className="ops-card ops-chart-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={settle}>
          <div className="ops-section-title"><h2>Resolution Trends</h2><span className="ops-chart-tag">Last 30 Days</span></div>
          {hasTrend ? (
            <ResponsiveContainer width="100%" height={230}>
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="opsGradSubmitted" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6d9773" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#6d9773" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="opsGradResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffba00" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#ffba00" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--cs-border)" />
                <XAxis dataKey="week" tick={{ fill: 'var(--cs-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--cs-border)' }} />
                <YAxis tick={{ fill: 'var(--cs-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--cs-border)' }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="submitted" stroke="#6d9773" fill="url(#opsGradSubmitted)" strokeWidth={2} name="Submitted" />
                <Area type="monotone" dataKey="resolved" stroke="#ffba00" fill="url(#opsGradResolved)" strokeWidth={2} name="Resolved" />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', color: 'var(--cs-muted)' }} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="ops-briefing" style={{ padding: '4px 0' }}>
              <div className="ops-briefing-row">
                <span className="ops-briefing-icon"><Clock size={16} /></span>
                <div className="ops-briefing-copy"><strong>No activity in the last 30 days</strong><span>{totalComplaints} total reports · {resolved} resolved · {active} active right now.</span></div>
              </div>
            </div>
          )}
        </motion.section>

        <motion.section className="ops-card ops-chart-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...settle, delay: .06 }}>
          <div className="ops-section-title"><h2>By Category</h2><span className="ops-chart-tag">{categoryTotal} reports</span></div>
          {categoryData.slice(0, 6).map((entry, index) => {
            const share = categoryTotal > 0 ? entry.value / categoryTotal : 0;
            return (
              <div key={entry.name} className="ops-perf-row">
                <div className="ops-perf-meta"><span><i className="ops-cat-dot" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />{entry.name}</span><span>{entry.value} · {Math.round(share * 100)}%</span></div>
                <div className="ops-perf-track">
                  <motion.div className="ops-perf-fill" style={{ background: CHART_COLORS[index % CHART_COLORS.length], width: `${share * 100}%`, transformOrigin: 'left' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: .7, delay: .15, ease: [0.22, 1, 0.36, 1] }} />
                </div>
              </div>
            );
          })}
          {categoryData.length === 0 && <p className="ops-form-note">No category data yet.</p>}
        </motion.section>
      </div>

      <div className="ops-grid-even">
        <motion.section className="ops-card ops-chart-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...settle, delay: .08 }}>
          <h3>Priority Distribution</h3>
          {priorityData.map(item => (
            <div key={item.name} className="ops-perf-row">
              <div className="ops-perf-meta"><span style={{ color: item.color }}>{item.name}</span><span>{item.count}</span></div>
              <div className="ops-perf-track">
                <motion.div className="ops-perf-fill" style={{ background: item.color, width: `${totalComplaints > 0 ? (item.count / totalComplaints) * 100 : 0}%`, transformOrigin: 'left' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: .7, delay: .2, ease: [0.22, 1, 0.36, 1] }} />
              </div>
            </div>
          ))}
        </motion.section>

        <motion.section className="ops-card ops-chart-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...settle, delay: .1 }}>
          <h3>Department Performance</h3>
          {departments.length === 0 && <p className="ops-form-note">No department data yet.</p>}
          {departments.map(dept => (
            <div key={dept.name} className="ops-perf-row">
              <div className="ops-perf-meta"><span>{dept.name}</span><span>{dept.resolved}/{dept.total} resolved · {dept.rate}%</span></div>
              <div className="ops-perf-track">
                <div className="ops-perf-fill" style={{ width: `${dept.rate}%`, background: dept.rate > 70 ? '#6d9773' : dept.rate > 40 ? '#ffba00' : '#b34332' }} />
              </div>
            </div>
          ))}
        </motion.section>
      </div>
      </>
      )}

      <motion.section className="ops-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...settle, delay: .12 }}>
        <div className="ops-section-title" style={{ padding: '14px 16px 0' }}>
          <div><h2>Latest Reports</h2><p>Quick triage — open the Reports tab for the full queue and worker assignment.</p></div>
        </div>
        <div>
          {queueComplaints.map((report, index) => (
            <motion.div
              key={report.id}
              className={`ops-queue-row ${highlightId === report.id ? 'ops-row-flash' : ''}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: .35, delay: .2 + Math.min(index * 0.03, 0.3), ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setInspectTarget(report)}
            >
              <div className="ops-queue-info">
                <h4>{report.title}</h4>
                <p><span className="ops-mono">{report.id}</span> · {report.category} · {timeAgo(report.createdAt)}</p>
              </div>
              <OpsPriorityBadge priority={report.priority} />
              <OpsStatusBadge status={report.status} />
              <div className="ops-queue-actions">
                <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" onClick={event => { event.stopPropagation(); setInspectTarget(report); }}><Eye size={12} /> Inspect</button>
                {report.status === 'Submitted' && (
                  <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={busyId === report.id} onClick={event => { event.stopPropagation(); void quickStatus(report, 'Under Review'); }}>Review</button>
                )}
                {report.status === 'Under Review' && (
                  <button type="button" className="ops-btn ops-btn-ghost ops-btn-sm" disabled={busyId === report.id} onClick={event => { event.stopPropagation(); void quickStatus(report, 'Submitted'); }}>Undo review</button>
                )}
                {report.assignedWorkerName ? (
                  <AssignedWorkerChip
                    name={report.assignedWorkerName}
                    profession={report.assignedWorkerProfession}
                    onReassign={['Submitted', 'Under Review', 'In Progress'].includes(report.status) ? () => setAssignTarget(report) : undefined}
                    busy={busyId === report.id}
                  />
                ) : ['Submitted', 'Under Review', 'In Progress'].includes(report.status) && (
                  <button type="button" className="ops-btn ops-btn-gold ops-btn-sm" onClick={event => { event.stopPropagation(); setAssignTarget(report); }}><UserPlus size={12} /> Assign</button>
                )}
                {report.status === 'Pending Verification' && <span className="ops-badge verification">Verify in Worker Reports</span>}
              </div>
            </motion.div>
          ))}
          {queueComplaints.length === 0 && <div className="ops-empty">No complaints yet.</div>}
        </div>
      </motion.section>

      {assignTarget && (
        <AssignWorkerModal
          complaint={assignTarget}
          onClose={() => setAssignTarget(null)}
          onAssigned={updated => { setAssignTarget(null); setHighlightId(updated.id); void refresh(); }}
        />
      )}

      {inspecting && (
        <ReportDetailModal
          complaint={inspecting}
          onClose={() => setInspectTarget(null)}
          onAssign={report => { setInspectTarget(null); setAssignTarget(report); }}
        />
      )}
    </div>
  );
}

const Kpi = memo(function Kpi({ icon, label, value, suffix = '', delay = 0 }: { icon: React.ReactNode; label: string; value: number; suffix?: string; delay?: number }) {
  return (
    <motion.div className="ops-kpi" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4, delay, ease: [0.22, 1, 0.36, 1] }}>
      <span className="ops-kpi-icon">{icon}</span>
      <strong>{value}{suffix}</strong>
      <span>{label}</span>
    </motion.div>
  );
});

function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section role="alert" className="ops-card ops-alert">
      <AlertTriangle size={26} color="var(--cs-ochre)" />
      <h2>Dashboard data unavailable</h2>
      <p>{message}</p>
      <button type="button" className="ops-btn ops-btn-primary" onClick={onRetry}>Retry</button>
    </section>
  );
}
