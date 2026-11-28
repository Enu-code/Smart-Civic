import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { calculateUserPoints } from '../utils/helpers';
import type { ComplaintStatus } from '../data/mockComplaints';
import ParticleBackground from '../components/ui/ParticleBackground';
import '../styles/CitizenDashboard.css';

export default function CitizenDashboard() {
  const { state } = useApp();
  const navigate = useNavigate();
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
  const rewardPoints = calculateUserPoints(state.currentUser.id, state.complaints, state.currentUser.rewardPoints);
  const currentLevel = Math.floor(rewardPoints / 1000) + 1;
  const prevLevelPoints = 1000 * (currentLevel - 1);
  const levelProgressPoints = rewardPoints - prevLevelPoints;
  const pointsNeeded = 1000 - levelProgressPoints;
  const progressPercent = (levelProgressPoints / 1000) * 100;

  return (
    <>
      <ParticleBackground />
      <div className="tw-dash">
        {/* Welcome Header */}
        <section className="tw-header">
          <h2 className="tw-header-title">Welcome back, {state.currentUser.name.split(' ')[0]} 👋</h2>
          <p className="tw-header-subtitle">Here's your civic activity overview</p>
        </section>

        {/* Stats Grid */}
        <section className="tw-stats-grid">
          {/* Total Complaints */}
          <div className="tw-glass-card tw-stat-card">
            <div className="tw-stat-icon-wrapper" style={{ backgroundColor: 'rgba(215, 255, 243, 0.1)' }}>
              <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>description</span>
            </div>
            <div>
              <span className="tw-stat-value">{myComplaints.length}</span>
              <p className="tw-stat-label">TOTAL COMPLAINTS</p>
            </div>
          </div>

          {/* Resolved */}
          <div className="tw-glass-card tw-stat-card">
            <div className="tw-stat-top">
              <div className="tw-stat-icon-wrapper" style={{ backgroundColor: 'rgba(0, 223, 193, 0.1)' }}>
                <span className="material-symbols-outlined" style={{ color: 'var(--color-primary-fixed-dim)' }}>check_circle</span>
              </div>
              <div className="tw-stat-trend" style={{ backgroundColor: 'rgba(0, 223, 193, 0.1)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '12px', color: 'var(--color-primary-fixed-dim)' }}>north_east</span>
                <span style={{ color: 'var(--color-primary-fixed-dim)' }}>12%</span>
              </div>
            </div>
            <div>
              <span className="tw-stat-value">{resolved}</span>
              <p className="tw-stat-label">RESOLVED</p>
            </div>
          </div>

          {/* Pending */}
          <div className="tw-glass-card tw-stat-card">
            <div className="tw-stat-icon-wrapper" style={{ backgroundColor: 'rgba(143, 79, 0, 0.1)' }}>
              <span className="material-symbols-outlined" style={{ color: 'var(--color-on-tertiary-container)' }}>schedule</span>
            </div>
            <div>
              <span className="tw-stat-value">{pending}</span>
              <p className="tw-stat-label">PENDING</p>
            </div>
          </div>

          {/* Reward Points */}
          <div className="tw-glass-card tw-stat-card">
            <div className="tw-stat-top">
              <div className="tw-stat-icon-wrapper" style={{ backgroundColor: 'rgba(224, 182, 255, 0.1)' }}>
                <span className="material-symbols-outlined" style={{ color: 'var(--color-secondary)' }}>stars</span>
              </div>
              <div className="tw-stat-trend" style={{ backgroundColor: 'rgba(224, 182, 255, 0.1)' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '12px', color: 'var(--color-secondary)' }}>north_east</span>
                <span style={{ color: 'var(--color-secondary)' }}>8%</span>
              </div>
            </div>
            <div>
              <span className="tw-stat-value">{rewardPoints}</span>
              <p className="tw-stat-label">REWARD POINTS</p>
            </div>
          </div>
        </section>

        {/* Complaints List */}
        <section className="tw-glass-card tw-complaints-section">
          <div className="tw-complaints-header">
            <h3 className="tw-complaints-title">My Complaints</h3>
            <div className="tw-filter-group">
              <button 
                className="tw-filter-btn"
                onClick={() => setStatusFilter(s => s === 'All' ? 'Resolved' : 'All')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>filter_list</span>
                <span>{statusFilter === 'All' ? 'All Status' : statusFilter}</span>
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>expand_more</span>
              </button>
              <button 
                className="tw-filter-btn"
                onClick={() => setSortBy(s => s === 'newest' ? 'priority' : 'newest')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>swap_vert</span>
                <span>{sortBy === 'newest' ? 'Newest' : 'Priority'}</span>
              </button>
            </div>
          </div>

          <div>
            {sortedComplaints.length > 0 ? (
              sortedComplaints.slice(0, 3).map(complaint => (
                <div key={complaint.id} className="tw-complaint-row" onClick={() => navigate('/report')}>
                  <div>
                    <p className="title">{complaint.title}</p>
                    <p className="id">{complaint.id}</p>
                  </div>
                  <div className="status" style={{ color: complaint.status === 'Resolved' ? 'var(--color-primary-fixed-dim)' : 'var(--color-on-bg)' }}>
                    {complaint.status}
                  </div>
                </div>
              ))
            ) : (
              <div className="tw-empty-state">
                <span className="material-symbols-outlined" style={{ fontSize: '36px', marginBottom: '8px' }}>search_off</span>
                <p style={{ fontSize: '14px' }}>No complaints found matching your filter.</p>
              </div>
            )}
          </div>
        </section>

        {/* Civic Rank Card */}
        <section className="tw-glass-card tw-radial-accent tw-rank-card">
          <div className="tw-rank-header">
            <div>
              <p className="tw-rank-label">CIVIC RANK</p>
              <h3 className="tw-rank-title">Level {currentLevel}: Civic Guardian</h3>
            </div>
            <div className="tw-rank-badge">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>military_tech</span>
              <span>{rewardPoints} PTS</span>
            </div>
          </div>
          
          <div>
            <div className="tw-progress-bg">
              <div className="tw-progress-fill" style={{ width: `${progressPercent}%` }}></div>
            </div>
            <div className="tw-progress-footer">
              <span style={{ color: 'var(--color-primary-fixed-dim)' }}>{levelProgressPoints} / 1000 PTS</span>
              <span style={{ color: 'var(--color-on-surface-variant)' }}>{pointsNeeded} PTS TO LEVEL {currentLevel + 1}</span>
            </div>
          </div>
        </section>

        {/* Quick Actions */}
        <section className="tw-quick-actions-section">
          <h3 className="tw-quick-actions-header">QUICK ACTIONS</h3>
          <div className="tw-actions-grid">
            <button className="tw-glass-card tw-action-card report" onClick={() => navigate('/report')}>
              <div className="tw-action-icon" style={{ backgroundColor: 'rgba(215, 255, 243, 0.1)' }}>
                <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)', fontSize: '28px' }}>add_circle</span>
              </div>
              <div>
                <span className="tw-action-title">REPORT ISSUE</span>
                <span className="tw-action-desc">File ticket</span>
              </div>
            </button>
            <button className="tw-glass-card tw-action-card aqi" onClick={() => navigate('/aqi')}>
              <div className="tw-action-icon" style={{ backgroundColor: 'rgba(143, 79, 0, 0.1)' }}>
                <span className="material-symbols-outlined" style={{ color: 'var(--color-on-tertiary-container)', fontSize: '28px' }}>air</span>
              </div>
              <div>
                <span className="tw-action-title">CHECK AQI</span>
                <span className="tw-action-desc">Local air</span>
              </div>
            </button>
            <button className="tw-glass-card tw-action-card map" onClick={() => navigate('/map')}>
              <div className="tw-action-icon" style={{ backgroundColor: 'rgba(224, 182, 255, 0.1)' }}>
                <span className="material-symbols-outlined" style={{ color: 'var(--color-secondary)', fontSize: '28px' }}>map</span>
              </div>
              <div>
                <span className="tw-action-title">EXPLORE MAP</span>
                <span className="tw-action-desc">Incidents</span>
              </div>
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
