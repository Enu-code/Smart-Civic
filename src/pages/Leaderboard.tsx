import { motion } from 'framer-motion';
import { Trophy, Award, Lock, TrendingUp, Info } from 'lucide-react';
import { mockUsers, allBadges } from '../data/mockUsers';
import { useApp } from '../context/AppContext';
import { calculateUserPoints } from '../utils/helpers';
import AnimatedCounter from '../components/ui/AnimatedCounter';
import '../styles/Leaderboard.css';

const podiumColors = ['#f5a623', '#8b949e', '#cd7f32']; // Gold, Silver, Bronze
const podiumLabels = ['🥇', '🥈', '🥉'];

export default function Leaderboard() {
  const { state } = useApp();
  
  const citizens = mockUsers
    .filter(u => u.role === 'citizen')
    .map(u => ({
      ...u,
      rewardPoints: calculateUserPoints(u.id, state.complaints, u.rewardPoints)
    }))
    .sort((a, b) => b.rewardPoints - a.rewardPoints);
    
  const top3 = citizens.slice(0, 3);
  const currentUserData = citizens.find(u => u.id === state.currentUser.id);

  return (
    <div className="lb-container">
      {/* Header */}
      <div className="lb-header">
        <motion.h1
          className="lb-title"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          Civic Champions
        </motion.h1>
        <p className="lb-subtitle">Top contributors building a better city</p>
      </div>

      {/* Podium */}
      <motion.div
        className="lb-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="podium-container">
          {/* 2nd place */}
          <motion.div
            className="podium-item"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <div className="podium-avatar second">
              {top3[1]?.avatar}
            </div>
            <p className="podium-name">{top3[1]?.name.split(' ')[0]}</p>
            <p className="podium-pts">
              <AnimatedCounter end={top3[1]?.rewardPoints || 0} /> pts
            </p>
            <div
              className="podium-base"
              style={{ height: '80px', background: `${podiumColors[1]}20`, borderTopColor: podiumColors[1] }}
            >
              {podiumLabels[1]}
            </div>
          </motion.div>

          {/* 1st place */}
          <motion.div
            className="podium-item podium-first"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <Trophy size={24} color="#f5a623" style={{ marginBottom: '8px' }} />
            </motion.div>
            <div className="podium-avatar first">
              {top3[0]?.avatar}
            </div>
            <p className="podium-name">{top3[0]?.name.split(' ')[0]}</p>
            <p className="podium-pts">
              <AnimatedCounter end={top3[0]?.rewardPoints || 0} /> pts
            </p>
            <div
              className="podium-base"
              style={{ height: '110px', background: `${podiumColors[0]}15`, borderTopColor: podiumColors[0] }}
            >
              {podiumLabels[0]}
            </div>
          </motion.div>

          {/* 3rd place */}
          <motion.div
            className="podium-item"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
          >
            <div className="podium-avatar third">
              {top3[2]?.avatar}
            </div>
            <p className="podium-name">{top3[2]?.name.split(' ')[0]}</p>
            <p className="podium-pts">
              <AnimatedCounter end={top3[2]?.rewardPoints || 0} /> pts
            </p>
            <div
              className="podium-base"
              style={{ height: '60px', background: `${podiumColors[2]}15`, borderTopColor: podiumColors[2] }}
            >
              {podiumLabels[2]}
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* Full Leaderboard */}
      <motion.div
        className="lb-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <h3 className="section-title">
          <TrendingUp size={16} color="#00e5a0" />
          Full Rankings
        </h3>
        
        <div className="rankings-list">
          {citizens.map((user, i) => {
            const isCurrentUser = user.id === state.currentUser.id;
            return (
              <div key={user.id} className={`ranking-item ${isCurrentUser ? 'current-user' : ''}`}>
                <div className={`ranking-pos ${i < 3 ? 'top-3' : ''}`}>
                  {i + 1}
                </div>
                <div className="ranking-info">
                  <span className="ranking-avatar">{user.avatar}</span>
                  <div>
                    <p className="ranking-name">
                      {user.name} {isCurrentUser && <span style={{ fontSize: '10px', color: 'var(--color-teal)' }}>(You)</span>}
                    </p>
                    <p className="ranking-zone">{user.zone}</p>
                  </div>
                </div>
                <div className="ranking-stats">
                  <span className="ranking-pts">{user.rewardPoints.toLocaleString()}</span>
                  <span className="ranking-reports">{user.resolvedComplaints} resolved</span>
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* Badges */}
      <motion.div
        className="lb-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <h3 className="section-title">
          <Award size={16} color="#f5a623" />
          Achievement Badges
        </h3>
        <div className="badges-grid">
          {allBadges.map((badge, index) => (
            <div
              key={badge.id}
              className={`badge-item ${badge.unlocked ? 'unlocked' : 'locked'}`}
            >
              {/* Info button for locked badges */}
              {!badge.unlocked && (
                <div className="badge-info-btn" aria-label={`How to earn: ${badge.name}`}>
                  <Info size={10} />
                  <div className={`badge-tooltip ${index < 3 ? 'tooltip-down' : ''}`}>
                    <p className="badge-tooltip-title">How to earn</p>
                    <p className="badge-tooltip-desc">{badge.description}</p>
                    <div className="badge-tooltip-criteria">
                      🎯 {badge.criteria}
                    </div>
                  </div>
                </div>
              )}
              <div className="badge-icon-wrapper">
                {badge.icon}
                {!badge.unlocked && (
                  <Lock size={12} className="badge-lock" />
                )}
              </div>
              <p className="badge-name">{badge.name}</p>
              {badge.unlocked && badge.unlockedDate && (
                <p className="badge-unlocked-date">✅ {badge.unlockedDate}</p>
              )}
            </div>
          ))}
        </div>

        {/* Progress */}
        {currentUserData && (
          <div className="progress-section">
            <p className="progress-title">Your Progress</p>
            <div className="progress-item">
              <div className="progress-header">
                <span className="progress-label">Next: Clean City Champion</span>
                <span className="progress-val">{currentUserData.resolvedComplaints}/20</span>
              </div>
              <div className="progress-track">
                <motion.div
                  className="progress-fill"
                  style={{ backgroundColor: 'var(--color-amber)' }}
                  initial={{ width: 0 }}
                  animate={{ width: `${(currentUserData.resolvedComplaints / 20) * 100}%` }}
                  transition={{ duration: 1 }}
                />
              </div>
            </div>
            <div className="progress-item">
              <div className="progress-header">
                <span className="progress-label">Green Citizen Award</span>
                <span className="progress-val">{currentUserData.rewardPoints}/1000</span>
              </div>
              <div className="progress-track">
                <motion.div
                  className="progress-fill"
                  style={{ backgroundColor: 'var(--color-teal)' }}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min((currentUserData.rewardPoints / 1000) * 100, 100)}%` }}
                  transition={{ duration: 1 }}
                />
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
