import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BadgeCheck, BarChart3, ChevronsLeft, ChevronsRight, ClipboardList, ClipboardPenLine, LayoutDashboard, LogOut, MapPin, Moon, Shield, Sun, Users,
} from 'lucide-react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate, useOutlet } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { getAdminReports, subscribeToAdminReports } from '../services/adminComplaintBackend';
import { hasAuthToken, logoutFromBackend } from '../api';
import { safeSetItem } from '../utils/storage';
import { CitizenNotificationBell } from '../components/citizen/CitizenNotifications';
import '../styles/CitizenPortal.css';
import '../styles/CitizenMobile.css';
import '../styles/Operations.css';

const citizenLinks = [
  { to: '/dashboard', icon: ClipboardPenLine, label: 'Report' },
  { to: '/overview', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/map', icon: MapPin, label: 'Map' },
];

const adminLinks = [
  { to: '/admin', icon: BarChart3, label: 'Overview', shortLabel: 'Overview', exact: true },
  { to: '/admin/reports', icon: ClipboardList, label: 'Reports', shortLabel: 'Reports', exact: false },
  { to: '/admin/workers', icon: Users, label: 'Workers', shortLabel: 'Workers', exact: false },
  { to: '/admin/verification', icon: BadgeCheck, label: 'Worker Reports', shortLabel: 'Verify', exact: false },
  { to: '/map', icon: MapPin, label: 'City Map', shortLabel: 'Map', exact: false },
];

const adminTitles: Record<string, { kicker: string; title: string }> = {
  '/admin': { kicker: 'CivicSense Operations', title: 'Admin Command Center' },
  '/admin/reports': { kicker: 'CivicSense Operations', title: 'Citizen Reports' },
  '/admin/workers': { kicker: 'CivicSense Operations', title: 'Workers / Create Worker IDs' },
  '/admin/verification': { kicker: 'CivicSense Operations', title: 'Worker Reports — Verification' },
  '/map': { kicker: 'CivicSense Operations', title: 'City Map' },
};

export default function MainLayout() {
  const { state, dispatch } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const outlet = useOutlet();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => localStorage.getItem('civicsense_theme') === 'dark' ? 'dark' : 'light');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('civicsense_ops_sidebar') === 'collapsed');
  const [iconPulse, setIconPulse] = useState({ to: '', n: 0 });
  const lastReportsSignature = useRef('');

  useEffect(() => {
    safeSetItem('civicsense_ops_sidebar', sidebarCollapsed ? 'collapsed' : 'expanded');
  }, [sidebarCollapsed]);

  useEffect(() => {
    safeSetItem('civicsense_theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.dataset.civicsenseTheme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.body.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (!hasAuthToken() || state.role === 'worker') return;
    const signatureOf = (reports: { id: string; status: string; updatedAt: string; assignedWorkerId?: string }[]) =>
      reports.map(report => `${report.id}:${report.status}:${report.updatedAt}:${report.assignedWorkerId || ''}`).join('|');
    void getAdminReports()
      .then(reports => { lastReportsSignature.current = signatureOf(reports); dispatch({ type: 'SET_COMPLAINTS', payload: reports }); })
      .catch(error => console.error('Could not load reports from the CivicSense API:', error));
    return subscribeToAdminReports(reports => {
      const signature = signatureOf(reports);
      if (signature === lastReportsSignature.current) return;
      lastReportsSignature.current = signature;
      dispatch({ type: 'SET_COMPLAINTS', payload: reports });
    });
  }, [dispatch, state.role]);

  async function logout() {
    try { await logoutFromBackend(); } catch { /* Token is cleared even if the server is unreachable. */ }
    dispatch({ type: 'CLEAR_AUTH' });
    navigate('/', { replace: true });
  }

  if (!state.authReady) return null;
  if (!state.authenticated) return <Navigate to="/" replace />;
  if (location.pathname.startsWith('/admin') && state.role !== 'admin') {
    return <Navigate to={state.role === 'worker' ? '/worker' : '/dashboard'} replace />;
  }
  if (location.pathname === '/worker' && state.role !== 'worker') {
    return <Navigate to={state.role === 'admin' ? '/admin' : '/dashboard'} replace />;
  }

  /* ── Citizen shell (unchanged features + notification bell) ── */
  if (state.role === 'citizen') return <div className={`citizen-portal-shell theme-${theme}`}>
    <div className="citizen-ambient citizen-ambient-one" /><div className="citizen-ambient citizen-ambient-two" />
    <div className="citizen-app-frame">
      <header className="citizen-topbar"><div><p>CIVICSENSE AI</p><h1>{location.pathname === '/map' ? 'Live map' : location.pathname === '/overview' ? 'My dashboard' : 'Report an issue'}</h1></div><div className="citizen-topbar-actions"><CitizenNotificationBell enabled={state.authenticated} /><button type="button" className="theme-toggle" onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button><button type="button" className="logout-icon" onClick={logout} aria-label="Log out"><LogOut size={18} /></button></div></header>
      <main className={`citizen-portal-content ${location.pathname === '/map' ? 'citizen-map-content' : ''}`}><AnimatePresence mode="wait" initial={false}><motion.div className={location.pathname === '/map' ? 'citizen-map-route' : undefined} key={location.pathname} initial={{ opacity: 0, x: 24, scale: .98 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -18, scale: .98 }} transition={{ duration: .36, ease: [0.22, 1, 0.36, 1] }}>{outlet}</motion.div></AnimatePresence></main>
      <nav className="citizen-bottom-nav" aria-label="Citizen navigation"><motion.span className="citizen-nav-indicator" animate={{ x: `${Math.max(0, citizenLinks.findIndex(link => link.to === location.pathname)) * 100}%` }} transition={{ type: 'spring', stiffness: 360, damping: 30 }} />{citizenLinks.map(({ to, icon: Icon, label }) => <NavLink key={to} to={to} className={({ isActive }) => `citizen-nav-link ${isActive ? 'active' : ''}`}><Icon size={20} strokeWidth={2} /><span>{label}</span></NavLink>)}</nav>
    </div>
  </div>;

  /* ── Worker shell: name • profession header ── */
  if (state.role === 'worker') return <div className={`worker-shell theme-${theme}`}>
    <header className="worker-topbar">
      <div>
        <p>CIVICSENSE OPERATIONS</p>
        <h1>{state.currentUser?.name} {state.currentUser?.profession ? <>• <em>{state.currentUser.profession}</em></> : null}</h1>
      </div>
      <div className="worker-topbar-actions">
        <button type="button" className="ops-icon-btn" onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button>
        <button type="button" className="ops-icon-btn" onClick={logout} aria-label="Log out"><LogOut size={17} /></button>
      </div>
    </header>
    <main className="worker-content"><Outlet /></main>
  </div>;

  /* ── Admin ops shell: desktop sidebar / mobile bottom nav ── */
  const pendingVerification = state.complaints.filter(report => report.status === 'Pending Verification').length;
  const pageMeta = adminTitles[location.pathname] ?? adminTitles['/admin'];

  return <div className={`ops-shell theme-${theme} ${sidebarCollapsed ? 'ops-collapsed' : ''}`}>
    <aside className="ops-sidebar">
      <div className="ops-brand">
        <span className="ops-brand-mark"><Shield size={18} /></span>
        <div className="ops-brand-text"><h1>CivicSense</h1><p>Operations</p></div>
        <button
          type="button"
          className="ops-collapse-btn"
          onClick={() => setSidebarCollapsed(value => !value)}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Minimize sidebar'}
          aria-pressed={sidebarCollapsed}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Minimize sidebar'}
        >
          {sidebarCollapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
        </button>
      </div>
      <nav className="ops-nav" aria-label="Admin navigation">
        {adminLinks.map(({ to, icon: Icon, label, exact }) => (
          <NavLink
            key={to}
            to={to}
            end={exact}
            title={label}
            className={({ isActive }) => `ops-nav-link ${isActive ? 'active' : ''}`}
            onClick={() => setIconPulse(pulse => ({ to, n: pulse.n + 1 }))}
          >
            <span key={iconPulse.to === to ? iconPulse.n : 'idle'} className={`ops-nav-icon ${iconPulse.to === to ? 'ops-nav-icon-pop' : ''}`}><Icon size={17} /></span>
            <span className="ops-nav-label">{label}</span>
            {to === '/admin/verification' && pendingVerification > 0 && <span className="ops-nav-count">{pendingVerification}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="ops-sidebar-footer">
        <button type="button" title={theme === 'light' ? 'Dark mode' : 'Light mode'} onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />} <span className="ops-nav-label">{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
        </button>
        <button type="button" title="Sign out" onClick={logout}><LogOut size={16} /> <span className="ops-nav-label">Sign out</span></button>
      </div>
    </aside>

    <div className="ops-main">
      <header className="ops-topbar">
        <div className="ops-topbar-title"><p>{pageMeta.kicker}</p><h1>{pageMeta.title}</h1></div>
        <div className="ops-topbar-actions">
          <span className="ops-user-chip">{state.currentUser?.name} <span>Admin</span></span>
          <button type="button" className="ops-icon-btn" onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button>
          <button type="button" className="ops-icon-btn danger" onClick={logout} aria-label="Log out"><LogOut size={17} /></button>
        </div>
      </header>
      <main className="ops-content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>
      <nav className="ops-bottom-nav" aria-label="Admin navigation">
        {adminLinks.map(({ to, icon: Icon, label, shortLabel, exact }) => (
          <NavLink key={to} to={to} end={exact} title={label} aria-label={label} className={({ isActive }) => `ops-bottom-link ${isActive ? 'active' : ''}`}>
            <Icon size={19} strokeWidth={2.1} /> <span>{shortLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  </div>;
}