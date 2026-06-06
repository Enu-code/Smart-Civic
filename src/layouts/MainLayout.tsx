import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import Sidebar from '../components/ui/Sidebar';
import Topbar from '../components/ui/Topbar';
import MobileCitizenMenu from '../components/ui/MobileCitizenMenu';
import { useApp } from '../context/AppContext';
import { Home, FileWarning, MapPin, Trophy, Wind } from 'lucide-react';
import { ApiService } from '../api';
import { useEffect } from 'react';

const bottomNavLinks = [
  { to: '/dashboard', icon: Home, label: 'Home' },
  { to: '/report', icon: FileWarning, label: 'Report' },
  { to: '/map', icon: MapPin, label: 'Map' },
  { to: '/aqi', icon: Wind, label: 'AQI' },
  { to: '/leaderboard', icon: Trophy, label: 'Rank' },
];

export default function MainLayout() {
  const { state, dispatch } = useApp();
  const location = useLocation();
  const sidebarWidth = state.sidebarCollapsed ? '68px' : '240px';

  useEffect(() => {
    async function loadComplaints() {
      try {
        const liveComplaints = await ApiService.getComplaints();
        dispatch({ type: 'SET_COMPLAINTS', payload: liveComplaints });
      } catch (err) {
        console.error('Failed to load complaints from API:', err);
      }
    }
    loadComplaints();
  }, [dispatch]);

  if (state.role === 'citizen') {
    return (
      <div className="min-h-screen bg-[#02040a] md:py-8 flex justify-center items-center">
        {/* Mobile App Shell (Looks like a phone on Desktop, full screen on Mobile) */}
        <div className="mobile-app-shell w-full h-screen md:h-[850px] md:max-w-[400px] bg-void relative md:rounded-[2rem] md:border-[6px] border-[#161b22] shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col">
          <MobileCitizenMenu />
          
          <main className="flex-1 overflow-y-auto overflow-x-hidden p-5 pb-24 scrollbar-hide">
            <Outlet />
          </main>

          {/* Bottom Navigation Bar */}
          <nav className="absolute bottom-0 w-full h-16 bg-surface/90 backdrop-blur-xl border-t border-border flex items-center justify-around px-2 z-40 pb-safe">
            {bottomNavLinks.map(({ to, icon: Icon, label }) => {
              const isActive = location.pathname === to || (to !== '/' && location.pathname.startsWith(to));
              return (
                <NavLink
                  key={to}
                  to={to}
                  className="relative flex flex-col items-center justify-center w-14 h-full gap-1 transition-colors text-decoration-none"
                  style={{ color: isActive ? 'var(--color-teal)' : 'var(--color-text-dim)' }}
                >
                  <motion.div
                    whileTap={{ scale: 0.8 }}
                    transition={{ type: "spring", stiffness: 400, damping: 17 }}
                    className="flex flex-col items-center justify-center"
                  >
                    <Icon
                      size={20}
                      className={isActive ? 'drop-shadow-[0_0_8px_rgba(0,229,160,0.4)]' : ''}
                      style={{ color: isActive ? 'var(--color-teal)' : 'inherit' }}
                    />
                  </motion.div>
                  <span
                    className="text-[10px] font-medium tracking-wide"
                    style={{ color: isActive ? 'var(--color-teal)' : 'inherit' }}
                  >
                    {label}
                  </span>
                  {isActive && (
                    <motion.span
                      layoutId="activeTabDot"
                      className="absolute bottom-1 w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--color-teal)',
                        boxShadow: '0 0 8px var(--color-teal)'
                      }}
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
      </div>
    );
  }

  // Admin Mode (Desktop Layout)
  return (
    <div className="min-h-screen bg-void">
      <Sidebar />
      <div
        className="admin-main-content"
        style={{ marginLeft: sidebarWidth }}
      >
        <Topbar />
        <main className="p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
