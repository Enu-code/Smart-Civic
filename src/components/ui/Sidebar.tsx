import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import {
  MapPin, FileWarning, Wind, Trophy, Shield, BarChart3, ChevronLeft
} from 'lucide-react';
import '../../styles/Sidebar.css';

const adminLinks = [
  { to: '/admin', icon: BarChart3, label: 'Admin Dashboard' },
  { to: '/map', icon: MapPin, label: 'City Map' },
  { to: '/aqi', icon: Wind, label: 'Air Quality' },
  { to: '/leaderboard', icon: Trophy, label: 'Leaderboard' },
];

export default function Sidebar() {
  const { state, dispatch } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const collapsed = state.sidebarCollapsed;

  return (
    <aside className={`sidebar-aside ${collapsed ? 'collapsed' : 'expanded'}`}>
      {/* Logo */}
      <div className="sidebar-logo">
        <div className="logo-icon-wrapper">
          <Shield size={18} style={{ color: 'var(--color-teal)' }} />
        </div>
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className="logo-text-group"
              style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}
            >
              <h1 className="logo-title">CivicSense</h1>
              <p className="logo-subtitle">AI Platform</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Navigation Links */}
      <nav className="sidebar-nav">
        {adminLinks.map(({ to, icon: Icon, label }) => {
          const isActive = location.pathname === to || (to !== '/' && location.pathname.startsWith(to));
          return (
            <NavLink
              key={to}
              to={to}
              className="sidebar-link"
              style={({ isActive }) => ({
                color: isActive ? 'var(--color-teal)' : 'var(--color-text-muted)'
              })}
              title={collapsed ? label : undefined}
            >
              {isActive && (
                <motion.div
                  layoutId="sidebarActiveIndicator"
                  className="sidebar-active-indicator"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                />
              )}
              <Icon size={18} className="sidebar-link-icon" />
              <AnimatePresence initial={false}>
                {!collapsed && (
                  <motion.span
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: 'auto' }}
                    exit={{ opacity: 0, width: 0 }}
                    transition={{ duration: 0.25, ease: "easeInOut" }}
                    style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}
                  >
                    {label}
                  </motion.span>
                )}
              </AnimatePresence>
            </NavLink>
          );
        })}
      </nav>

      {/* Role Switcher */}
      <div className="sidebar-role-switcher-container">
        <button
          onClick={() => {
            dispatch({ type: 'TOGGLE_ROLE' });
            navigate(state.role === 'admin' ? '/dashboard' : '/admin');
          }}
          className={`sidebar-role-switcher-btn ${state.role === 'admin' ? 'admin-mode' : 'citizen-mode'}`}
          title={collapsed ? (state.role === 'admin' ? 'Admin Mode' : 'Citizen Mode') : undefined}
        >
          {state.role === 'admin' ? '🔧' : '👤'}
          <AnimatePresence initial={false}>
            {!collapsed && (
              <motion.span
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}
              >
                {state.role === 'admin' ? 'Admin Mode' : 'Citizen Mode'}
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </div>

      {/* Border-floating Collapse Pull-Tab Button */}
      <button
        onClick={() => dispatch({ type: 'TOGGLE_SIDEBAR' })}
        className="sidebar-collapse-btn"
        aria-label="Toggle Sidebar"
      >
        <ChevronLeft size={14} className="collapse-chevron" />
      </button>
    </aside>
  );
}
