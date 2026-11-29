import React, { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react';
import { type Complaint } from '../data/mockComplaints';
import { type User } from '../data/mockUsers';
import { clearAuthTokens, getCurrentUser, type AuthUser } from '../api';
import { supabase } from '../lib/supabase';

interface AppState {
  role: 'citizen' | 'admin' | 'worker';
  currentUser: User | null;
  authenticated: boolean;
  authReady: boolean;
  complaints: Complaint[];
  notifications: Notification[];
  sidebarCollapsed: boolean;
}
interface Notification { id: string; message: string; time: string; read: boolean; type: 'info' | 'success' | 'warning' }
type AppAction =
  | { type: 'SET_AUTH'; payload: AuthUser }
  | { type: 'AUTH_READY' }
  | { type: 'CLEAR_AUTH' }
  | { type: 'ADD_COMPLAINT'; payload: Complaint }
  | { type: 'UPDATE_COMPLAINT'; payload: Complaint }
  | { type: 'REMOVE_COMPLAINT'; payload: string }
  | { type: 'SET_COMPLAINTS'; payload: Complaint[] }
  | { type: 'TOGGLE_SIDEBAR' }
  | { type: 'MARK_NOTIFICATION_READ'; payload: string }
  | { type: 'CLEAR_NOTIFICATIONS' };

const initialState: AppState = {
  role: 'citizen', currentUser: null, authenticated: false, authReady: false,
  complaints: [], notifications: [], sidebarCollapsed: false,
};

function toAppUser(user: AuthUser): User {
  const role = user.role === 'CITIZEN' ? 'citizen' : user.role === 'WORKER' ? 'worker' : 'admin';
  return {
    id: user.id,
    name: user.full_name || `${user.first_name} ${user.last_name}`.trim(),
    email: user.email,
    role,
    avatar: role === 'worker' ? '🛠️' : role === 'admin' ? '🛡️' : '👤',
    joinedDate: user.created_at,
    totalComplaints: 0,
    resolvedComplaints: 0,
    zone: '',
    phone: user.phone,
    profession: user.worker_profile?.profession,
    ratingScore: user.worker_profile?.rating_score,
    onTimeCompletions: user.worker_profile?.on_time_completions,
    totalCompleted: user.worker_profile?.total_completed,
    activeJobsCount: user.worker_profile?.active_jobs_count,
  };
}

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_AUTH': {
      const currentUser = toAppUser(action.payload);
      return { ...state, currentUser, role: currentUser.role, authenticated: true, authReady: true };
    }
    case 'AUTH_READY': return { ...state, authReady: true };
    case 'CLEAR_AUTH': return { ...state, role: 'citizen', currentUser: null, authenticated: false, authReady: true, complaints: [], notifications: [] };
    case 'SET_COMPLAINTS': return { ...state, complaints: action.payload };
    case 'ADD_COMPLAINT': {
      if (state.complaints.some(item => item.dbId === action.payload.dbId || item.id === action.payload.id)) return state;
      return { ...state, complaints: [action.payload, ...state.complaints] };
    }
    case 'UPDATE_COMPLAINT': {
      const matches = (item: Complaint) => (action.payload.dbId && item.dbId === action.payload.dbId) || item.id === action.payload.id;
      if (!state.complaints.some(matches)) return { ...state, complaints: [action.payload, ...state.complaints] };
      return { ...state, complaints: state.complaints.map(item => matches(item) ? action.payload : item) };
    }
    case 'REMOVE_COMPLAINT': return { ...state, complaints: state.complaints.filter(item => item.id !== action.payload && item.dbId !== action.payload) };
    case 'TOGGLE_SIDEBAR': return { ...state, sidebarCollapsed: !state.sidebarCollapsed };
    case 'MARK_NOTIFICATION_READ': return { ...state, notifications: state.notifications.map(item => item.id === action.payload ? { ...item, read: true } : item) };
    case 'CLEAR_NOTIFICATIONS': return { ...state, notifications: state.notifications.map(item => ({ ...item, read: true })) };
    default: return state;
  }
}

const AppContext = createContext<{ state: AppState; dispatch: React.Dispatch<AppAction> } | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) { dispatch({ type: 'AUTH_READY' }); return; }
      void getCurrentUser().then(user => dispatch({ type: 'SET_AUTH', payload: user })).catch(() => {
        clearAuthTokens(); dispatch({ type: 'CLEAR_AUTH' });
      });
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => { if (!session) dispatch({ type: 'CLEAR_AUTH' }); });
    return () => listener.subscription.unsubscribe();
  }, []);
  return <AppContext.Provider value={{ state, dispatch }}>{children}</AppContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
}
