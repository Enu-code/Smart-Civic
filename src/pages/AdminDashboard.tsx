import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import {
  BarChart3, CheckCircle, Clock, AlertTriangle, Timer, Shield, Loader2
} from 'lucide-react';
import {
  AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import StatsCard from '../components/ui/StatsCard';
import { StatusBadge, PriorityBadge } from '../components/ui/StatusBadge';
import { timeAgo } from '../utils/helpers';
import type { ComplaintStatus } from '../data/mockComplaints';
import { ApiService, mapDjangoCategoryToReact } from '../api';
import '../styles/AdminDashboard.css';

const CHART_COLORS = ['#00e5a0', '#3b82f6', '#f5a623', '#ff4757', '#a78bfa', '#06b6d4', '#84cc16', '#f97316'];

export default function AdminDashboard() {
  const { state, dispatch } = useApp();
  const [selectedQueue, setSelectedQueue] = useState<ComplaintStatus | 'All'>('All');
  const [loading, setLoading] = useState(true);
  const [analyticsData, setAnalyticsData] = useState<any>(null);

  useEffect(() => {
    async function loadDashboardData() {
      try {
        setLoading(true);
        const liveComplaints = await ApiService.getComplaints();
        dispatch({ type: 'SET_COMPLAINTS', payload: liveComplaints });

        const analytics = await ApiService.getAnalyticsOverview();
        setAnalyticsData(analytics);
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadDashboardData();
  }, [dispatch]);

  const handleUpdateStatus = async (dbId: string, nextStatus: string) => {
    try {
      await ApiService.updateStatus(dbId, nextStatus, `Status updated via Admin Dashboard.`);
      // Refresh list and analytics
      const liveComplaints = await ApiService.getComplaints();
      dispatch({ type: 'SET_COMPLAINTS', payload: liveComplaints });

      const analytics = await ApiService.getAnalyticsOverview();
      setAnalyticsData(analytics);
    } catch (err) {
      console.error('Failed to update complaint status:', err);
      alert(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const complaints = state.complaints;
  const totalComplaints = analyticsData?.summary?.total_complaints ?? complaints.length;
  const resolved = analyticsData?.summary?.resolved ?? complaints.filter(c => c.status === 'Resolved').length;
  const active = complaints.filter(c => c.status === 'In Progress').length;
  const pending = complaints.filter(c => c.status === 'Submitted' || c.status === 'Under Review').length;
  const critical = complaints.filter(c => c.priority === 'Critical').length;
  const avgResolutionHours = analyticsData?.summary?.avg_resolution_hours ?? 52;

  // Category data for pie chart
  const categoryData = analyticsData?.by_category
    ? analyticsData.by_category.map((item: any) => ({
        name: mapDjangoCategoryToReact(item.category),
        value: item.count
      }))
    : Object.entries(
        complaints.reduce<Record<string, number>>((acc, c) => {
          acc[c.category] = (acc[c.category] || 0) + 1;
          return acc;
        }, {})
      ).map(([name, value]) => ({ name, value }));

  // Trend data
  const trendData = analyticsData?.daily_trend && analyticsData.daily_trend.length > 0
    ? analyticsData.daily_trend.map((item: any) => {
        const dateStr = item.date;
        const formattedDate = dateStr ? dateStr.substring(5) : '';
        return {
          week: formattedDate,
          submitted: item.count,
          resolved: item.resolved
        };
      })
    : [
        { week: 'W1', submitted: 32, resolved: 28 },
        { week: 'W2', submitted: 45, resolved: 38 },
        { week: 'W3', submitted: 38, resolved: 42 },
        { week: 'W4', submitted: 52, resolved: 35 },
        { week: 'W5', submitted: 41, resolved: 44 },
        { week: 'W6', submitted: 48, resolved: 40 },
      ];

  // Priority data
  const priorityData = [
    { name: 'Critical', count: complaints.filter(c => c.priority === 'Critical').length, color: '#ff4757' },
    { name: 'High', count: complaints.filter(c => c.priority === 'High').length, color: '#f5a623' },
    { name: 'Medium', count: complaints.filter(c => c.priority === 'Medium').length, color: '#3b82f6' },
    { name: 'Low', count: complaints.filter(c => c.priority === 'Low').length, color: '#00e5a0' },
  ];

  // Department performance
  const departments = Object.entries(
    complaints.reduce<Record<string, { total: number; resolved: number }>>((acc, c) => {
      const dept = c.department || 'General Dept.';
      if (!acc[dept]) acc[dept] = { total: 0, resolved: 0 };
      acc[dept].total++;
      if (c.status === 'Resolved') acc[dept].resolved++;
      return acc;
    }, {})
  ).map(([name, data]) => ({
    name: name.replace(' Dept.', ''),
    total: data.total,
    resolved: data.resolved,
    rate: Math.round((data.resolved / data.total) * 100) || 0,
  }));

  // Queue
  const queueComplaints = complaints
    .filter(c => selectedQueue === 'All' || c.status === selectedQueue)
    .sort((a, b) => {
      const po = { Critical: 0, High: 1, Medium: 2, Low: 3 };
      return po[a.priority] - po[b.priority];
    })
    .slice(0, 10);

  const customTooltipStyle = {
    backgroundColor: '#161b22',
    border: '1px solid #30363d',
    borderRadius: '6px',
    color: '#e6edf3',
    fontSize: '12px',
    fontFamily: 'Manrope, sans-serif',
  };

  if (loading) {
    return (
      <div className="admin-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '1rem' }}>
        <Loader2 className="spinner" size={48} style={{ color: 'var(--color-teal)' }} />
        <span style={{ color: 'var(--color-text-dim)', fontSize: '0.875rem', fontWeight: 500 }}>Syncing with command center...</span>
      </div>
    );
  }

  return (
    <div className="admin-container">
      {/* Header */}
      <div className="admin-header">
        <motion.h1
          className="admin-title"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          Admin Command Center
        </motion.h1>
        <p className="admin-subtitle">City-wide complaint analytics and management</p>
      </div>

      {/* KPI Row */}
      <div className="admin-kpi-row">
        <StatsCard title="Total Complaints" value={totalComplaints} icon={BarChart3} color="#3b82f6" delay={0} />
        <StatsCard title="Active Cases" value={active} icon={Clock} color="#f5a623" delay={0.05} trend={{ value: 5, positive: false }} />
        <StatsCard title="Resolved" value={resolved} icon={CheckCircle} color="#00e5a0" delay={0.1} trend={{ value: 18, positive: true }} />
        <StatsCard title="Critical Alerts" value={critical} icon={AlertTriangle} color="#ff4757" delay={0.15} />
        <StatsCard title="Avg. Resolution" value={avgResolutionHours} suffix="h" icon={Timer} color="#a78bfa" delay={0.2} trend={{ value: 7, positive: true }} />
      </div>

      {/* Charts Row */}
      <div className="admin-charts-grid grid-2-1">
        {/* Trend Chart */}
        <motion.div
          className="chart-panel"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="chart-panel-header">
            <h3 className="chart-panel-title">Resolution Trends</h3>
            <span className="chart-panel-tag">Last 30 Days</span>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={trendData}>
              <defs>
                <linearGradient id="gradSubmitted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradResolved" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00e5a0" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#00e5a0" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#30363d" />
              <XAxis dataKey="week" tick={{ fill: '#8b949e', fontSize: 11 }} axisLine={{ stroke: '#30363d' }} />
              <YAxis tick={{ fill: '#8b949e', fontSize: 11 }} axisLine={{ stroke: '#30363d' }} />
              <Tooltip contentStyle={customTooltipStyle} />
              <Area type="monotone" dataKey="submitted" stroke="#3b82f6" fill="url(#gradSubmitted)" strokeWidth={2} name="Submitted" />
              <Area type="monotone" dataKey="resolved" stroke="#00e5a0" fill="url(#gradResolved)" strokeWidth={2} name="Resolved" />
              <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', color: '#8b949e' }} />
            </AreaChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Category Donut */}
        <motion.div
          className="chart-panel"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <h3 className="chart-panel-title" style={{ marginBottom: '1.25rem' }}>By Category</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={categoryData}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={80}
                paddingAngle={3}
                dataKey="value"
              >
                {categoryData.map((entry: any, i: number) => (
                  <Cell key={entry.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={customTooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-2 gap-1 mt-2">
            {categoryData.slice(0, 6).map((entry: any, i: number) => (
              <div key={entry.name} className="flex items-center gap-1.5" style={{ margin: '0.125rem 0' }}>
                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                <span className="text-[10px] text-text-muted truncate">{entry.name}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Second Row */}
      <div className="admin-charts-grid grid-1-2">
        {/* Priority Distribution */}
        <motion.div
          className="chart-panel"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
        >
          <h3 className="chart-panel-title" style={{ marginBottom: '1.25rem' }}>Priority Distribution</h3>
          <div className="priority-list-container">
            {priorityData.map((p) => (
              <div key={p.name} className="priority-item-row">
                <div className="priority-item-meta">
                  <span className="priority-item-name" style={{ color: p.color }}>{p.name}</span>
                  <span className="priority-item-count">{p.count}</span>
                </div>
                <div className="priority-track">
                  <motion.div
                    className="priority-fill"
                    style={{ background: p.color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${totalComplaints > 0 ? (p.count / totalComplaints) * 100 : 0}%` }}
                    transition={{ duration: 1, delay: 0.5 }}
                  />
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Department Performance */}
        <motion.div
          className="chart-panel"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <h3 className="chart-panel-title" style={{ marginBottom: '1.25rem' }}>Department Performance</h3>
          <div className="perf-table-wrapper">
            <table className="perf-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th style={{ textAlign: 'center' }}>Total</th>
                  <th style={{ textAlign: 'center' }}>Resolved</th>
                  <th>Efficiency</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((dept) => (
                  <tr key={dept.name}>
                    <td className="perf-table-dept">{dept.name}</td>
                    <td className="perf-table-mono" style={{ textAlign: 'center' }}>{dept.total}</td>
                    <td className="perf-table-mono" style={{ textAlign: 'center', color: 'var(--color-teal)' }}>{dept.resolved}</td>
                    <td>
                      <div className="perf-rate-container">
                        <div className="perf-rate-track">
                          <div
                            className="perf-rate-fill"
                            style={{
                              width: `${dept.rate}%`,
                              background: dept.rate > 70 ? '#00e5a0' : dept.rate > 40 ? '#f5a623' : '#ff4757',
                            }}
                          />
                        </div>
                        <span className="perf-table-mono" style={{ color: 'var(--color-text-dim)' }}>{dept.rate}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      </div>

      {/* Complaint Queue */}
      <motion.div
        className="queue-panel"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45 }}
      >
        <div className="queue-header">
          <h3 className="queue-title">Complaint Queue</h3>
          <select
            value={selectedQueue}
            onChange={(e) => setSelectedQueue(e.target.value as ComplaintStatus | 'All')}
            className="queue-select"
          >
            <option value="All">All Status</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="In Progress">In Progress</option>
          </select>
        </div>

        <div className="queue-list">
          {queueComplaints.map((c) => (
            <div key={c.id} className="queue-row">
              <div className="queue-info">
                <div className="queue-meta-top">
                  <span className="queue-id">{c.id}</span>
                  <PriorityBadge priority={c.priority} />
                </div>
                <p className="queue-complaint-title">{c.title}</p>
                <p className="queue-complaint-meta">{c.department} · {timeAgo(c.createdAt)}</p>
              </div>
              <StatusBadge status={c.status} />
              <div className="queue-actions">
                {c.status === 'Submitted' && (
                  <button
                    onClick={() => handleUpdateStatus(c.dbId || c.id, 'Under Review')}
                    className="action-pill-btn review-btn"
                  >
                    Review
                  </button>
                )}
                {c.status === 'Under Review' && (
                  <button
                    onClick={() => handleUpdateStatus(c.dbId || c.id, 'In Progress')}
                    className="action-pill-btn assign-btn"
                  >
                    Assign
                  </button>
                )}
                {c.status === 'In Progress' && (
                  <button
                    onClick={() => handleUpdateStatus(c.dbId || c.id, 'Resolved')}
                    className="action-pill-btn resolve-btn"
                  >
                    Resolve
                  </button>
                )}
              </div>
            </div>
          ))}
          {queueComplaints.length === 0 && (
            <div className="empty-state">
              No complaints in queue.
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
