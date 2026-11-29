import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserCircle, Shield } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNavigate } from 'react-router-dom';
import '../../styles/MobileCitizenMenu.css';
import { logoutFromBackend } from '../../api';

export default function MobileCitizenMenu() {
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const { state, dispatch } = useApp();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try { await logoutFromBackend(); } catch { /* Local token is cleared by the API client. */ }
    dispatch({ type: 'CLEAR_AUTH' });
    navigate('/', { replace: true });
    setShowProfileDropdown(false);
  };

  return (
    <>
      {/* Mobile Header */}
      <header className="mobile-topbar">
        {/* Left Spacer to mathematically balance user icon on the right */}
        <div className="topbar-left-spacer" />

        {/* Center Title */}
        <div className="topbar-center">
          <h1 className="topbar-title">CivicSense</h1>
          <p className="topbar-subtitle">Citizen</p>
        </div>

        {/* Profile Icon */}
        <button
          onClick={() => setShowProfileDropdown(prev => !prev)}
          className="topbar-icon-btn"
          aria-label="Profile Menu"
          style={{ color: showProfileDropdown ? 'var(--color-teal)' : 'var(--color-text-dim)' }}
        >
          <UserCircle size={24} />
        </button>
      </header>

      {/* Profile Dropdown Menu */}
      <AnimatePresence>
        {showProfileDropdown && (
          <>
            {/* Fullscreen transparent backdrop for click-away */}
            <div
              className="profile-dropdown-backdrop"
              onClick={() => setShowProfileDropdown(false)}
            />
            
            {/* Floating Dropdown Card */}
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.95 }}
              transition={{ type: 'spring', damping: 20, stiffness: 300 }}
              className="profile-dropdown-card"
            >
              <div className="profile-user-summary">
                <div className="profile-user-avatar">
                  <UserCircle size={32} style={{ color: 'var(--color-teal)' }} />
                </div>
                <div className="profile-user-details">
                  <p className="profile-user-name">{state.currentUser?.name.split(' ')[0]}</p>
                  <p className="profile-user-points">{state.currentUser?.role === 'citizen' ? 'Citizen account' : 'Admin account'}</p>
                </div>
              </div>

              <div className="profile-dropdown-divider" />

              <button onClick={handleSignOut} className="profile-action-btn">
                <Shield size={14} style={{ marginRight: '6px' }} />
                Sign out
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
