import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { FileWarning, CheckCircle, Clock, Star, X, ChevronRight, Filter, ArrowUpDown, PlusCircle, Wind, Map, Award } from 'lucide-react';
import StatsCard from '../components/ui/StatsCard';
import { StatusBadge, PriorityBadge } from '../components/ui/StatusBadge';
import { formatDate, timeAgo } from '../utils/helpers';
import type { Complaint, ComplaintStatus } from '../data/mockComplaints';
import '../styles/CitizenDashboard.css';

export default function CitizenDashboard() {
  const { state } = useApp();
  const navigate = useNavigate();
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | 'All'>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'priority'>('newest');

  const myComplaints = state.complaints.filter(c => c.citizenId === state.currentUser.id);
  const filteredComplaints = myComplaints.filter(c => statusFilter === 'All' || c.status === statusFilter);
  const sortedComplaints = [...filteredComplaints].sort((a, b) => {
    if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    const priorityOrder = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    return priorityOrder[a.priority] - priorityOrder[b.priority];
  });

  const resolved = myComplaints.filter(c => c.status === 'Resolved').length;
  const pending = myComplaints.filter(c => c.status !== 'Resolved' && c.status !== 'Rejected').length;

  // Level & rewards calculations
  const rewardPoints = state.currentUser.rewardPoints || 0;
  const currentLevel = Math.floor(rewardPoints / 1000) + 1;
  const prevLevelPoints = 1000 * (currentLevel - 1);
  const levelProgressPoints = rewardPoints - prevLevelPoints;
  const pointsNeeded = 1000 - levelProgressPoints;
  const progressPercent = (levelProgressPoints / 1000) * 100;

  return (
    <div className="dashboard-container">
      {/* Header */}
      <div className="welcome-banner">
        <motion.h1
          className="welcome-title"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          Welcome back, {state.currentUser.name.split(' ')[0]} 👋
        </motion.h1>
        <p className="welcome-subtitle">Here's your civic activity overview</p>
      </div>

      {/* Stats Grid */}
      <div className="stats-grid">
        <StatsCard title="Total Complaints" value={myComplaints.length} icon={FileWarning} color="#3b82f6" delay={0} />
        <StatsCard title="Resolved" value={resolved} icon={CheckCircle} color="#00e5a0" delay={0.1} trend={{ value: 12, positive: true }} />
        <StatsCard title="Pending" value={pending} icon={Clock} color="#f5a623" delay={0.2} />
        <StatsCard title="Reward Points" value={rewardPoints} icon={Star} color="#a78bfa" delay={0.3} trend={{ value: 8, positive: true }} />
      </div>

      {/* 2-Column Grid Layout for Desktop, Stacks on Mobile */}
      <div className="dashboard-grid-layout">
        <div className="dashboard-main-col">
          {/* Complaints Panel */}
          <motion.div
            className="complaints-panel"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            {/* Panel Header */}
            <div className="complaints-header">
              <h2 className="complaints-title">My Complaints</h2>
              <div className="controls-group">
                {/* Filter */}
                <div className="filter-wrapper">
                  <Filter size={12} style={{ color: 'var(--color-text-dim)' }} />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as ComplaintStatus | 'All')}
                    className="filter-select"
                  >
                    <option value="All">All Status</option>
                    <option value="Submitted">Submitted</option>
                    <option value="Under Review">Under Review</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>
                {/* Sort */}
                <button
                  onClick={() => setSortBy(s => s === 'newest' ? 'priority' : 'newest')}
                  className="sort-btn"
                >
                  <ArrowUpDown size={12} />
                  {sortBy === 'newest' ? 'Newest' : 'Priority'}
                </button>
              </div>
            </div>

            {/* Panel List */}
            <div className="complaints-list">
              {sortedComplaints.map((complaint) => (
                <div
                  key={complaint.id}
                  onClick={() => setSelectedComplaint(complaint)}
                  className={`complaint-card-row priority-${complaint.priority}`}
                >
                  <div className="complaint-info-area">
                    <div className="complaint-meta-top">
                      <span className="complaint-id-tag">{complaint.id}</span>
                      <PriorityBadge priority={complaint.priority} />
                    </div>
                    <p className="complaint-card-title">{complaint.title}</p>
                    <p className="complaint-card-loc">{complaint.location.address}</p>
                  </div>
                  <div className="complaint-status-area">
                    <StatusBadge status={complaint.status} />
                    <span className="complaint-card-time">{timeAgo(complaint.createdAt)}</span>
                    <ChevronRight size={14} className="chevron-arrow" />
                  </div>
                </div>
              ))}
              {sortedComplaints.length === 0 && (
                <div className="empty-state">
                  No complaints found matching your filter.
                </div>
              )}
            </div>
          </motion.div>
        </div>

        <div className="dashboard-side-col">
          {/* Civic Rank Progress Tracker */}
          <motion.div
            className="progress-card"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
          >
            <div className="progress-header">
              <div className="progress-title-area">
                <span className="progress-badge">Civic Rank</span>
                <span className="progress-tier">Level {currentLevel}: Civic Guardian</span>
              </div>
              <span className="progress-points-badge">
                <Award size={14} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} />
                {rewardPoints.toLocaleString()} PTS
              </span>
            </div>
            <div className="progress-bar-container">
              <motion.div
                className="progress-bar-fill"
                initial={{ width: 0 }}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 1, delay: 0.3 }}
              />
            </div>
            <div className="progress-footer">
              <span>{levelProgressPoints} / 1000 PTS</span>
              <span className="progress-next">{pointsNeeded} PTS to Level {currentLevel + 1}</span>
            </div>
          </motion.div>

          {/* Quick Actions Panel */}
          <div className="quick-actions-section">
            <span className="section-label">Quick Actions</span>
            <div className="actions-grid">
              <div className="action-card" onClick={() => navigate('/report')}>
                <div className="action-icon-wrapper" style={{ background: 'rgba(0, 229, 160, 0.1)', color: 'var(--color-teal)' }}>
                  <PlusCircle size={18} />
                </div>
                <span className="action-title">Report Issue</span>
                <span className="action-desc">File ticket</span>
              </div>
              <div className="action-card" onClick={() => navigate('/aqi')}>
                <div className="action-icon-wrapper" style={{ background: 'rgba(245, 166, 35, 0.1)', color: 'var(--color-amber)' }}>
                  <Wind size={18} />
                </div>
                <span className="action-title">Check AQI</span>
                <span className="action-desc">Local air</span>
              </div>
              <div className="action-card" onClick={() => navigate('/map')}>
                <div className="action-icon-wrapper" style={{ background: 'rgba(59, 130, 246, 0.1)', color: 'var(--color-info)' }}>
                  <Map size={18} />
                </div>
                <span className="action-title">Explore Map</span>
                <span className="action-desc">Incidents</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedComplaint && (
          <div className="modal-overlay">
            <div className="modal-backdrop" onClick={() => setSelectedComplaint(null)} />
            <motion.div
              className="modal-content-panel"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
            >
              {/* Modal header */}
              <div className="modal-header-bar">
                <div>
                  <span className="modal-header-id">{selectedComplaint.id}</span>
                  <h3 className="modal-header-title">{selectedComplaint.title}</h3>
                </div>
                <button onClick={() => setSelectedComplaint(null)} className="modal-close-btn">
                  <X size={18} />
                </button>
              </div>

              <div className="modal-body-area">
                {/* Meta */}
                <div className="modal-meta-pills">
                  <StatusBadge status={selectedComplaint.status} size="md" />
                  <PriorityBadge priority={selectedComplaint.priority} size="md" />
                </div>

                {/* Description */}
                <div>
                  <h4 className="modal-section-title">Description</h4>
                  <p className="modal-desc-text">{selectedComplaint.description}</p>
                </div>

                {/* Details grid */}
                <div className="modal-details-grid">
                  <div className="modal-detail-box">
                    <p className="modal-detail-label">Department</p>
                    <p className="modal-detail-value">{selectedComplaint.department}</p>
                  </div>
                  <div className="modal-detail-box">
                    <p className="modal-detail-label">Category</p>
                    <p className="modal-detail-value">{selectedComplaint.category}</p>
                  </div>
                  <div className="modal-detail-box">
                    <p className="modal-detail-label">Submitted</p>
                    <p className="modal-detail-value">{formatDate(selectedComplaint.createdAt)}</p>
                  </div>
                  <div className="modal-detail-box">
                    <p className="modal-detail-label">Upvotes</p>
                    <p className="modal-detail-value">👍 {selectedComplaint.upvotes}</p>
                  </div>
                </div>

                {/* Location */}
                <div className="modal-detail-box">
                  <p className="modal-detail-label">📍 Location</p>
                  <p className="modal-detail-value">{selectedComplaint.location.address}</p>
                </div>

                {/* Timeline */}
                <div>
                  <h4 className="modal-section-title">Timeline</h4>
                  <div className="modal-timeline-list">
                    {selectedComplaint.timeline.map((event, i) => (
                      <div key={i} className="timeline-event-row">
                        <div className="timeline-event-indicator">
                          <div className="timeline-dot-node" />
                          {i < selectedComplaint.timeline.length - 1 && (
                            <div className="timeline-line-connector" />
                          )}
                        </div>
                        <div className="timeline-event-content">
                          <p className="timeline-event-status">{event.status}</p>
                          <p className="timeline-event-note">{event.note}</p>
                          <p className="timeline-event-time">{formatDate(event.date)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
