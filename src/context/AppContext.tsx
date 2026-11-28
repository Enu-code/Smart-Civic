import React, { createContext, useContext, useReducer, type ReactNode } from 'react';
import { mockComplaints, type Complaint, type ComplaintCategory, type ComplaintStatus, type Priority, categoryDepartments } from '../data/mockComplaints';
import { currentCitizen, currentAdmin, type User } from '../data/mockUsers';

interface AppState {
  role: 'citizen' | 'admin';
  currentUser: User;
  complaints: Complaint[];
  notifications: Notification[];
  sidebarCollapsed: boolean;
}

interface Notification {
  id: string;
  message: string;
  time: string;
  read: boolean;
  type: 'info' | 'success' | 'warning';
}

type AppAction =
  | { type: 'TOGGLE_ROLE' }
  | { type: 'ADD_COMPLAINT'; payload: Omit<Complaint, 'id' | 'timeline' | 'upvotes' | 'estimatedResolution' | 'department'> }
  | { type: 'SET_COMPLAINTS'; payload: Complaint[] }
  | { type: 'UPDATE_STATUS'; payload: { id: string; status: ComplaintStatus; note: string } }
  | { type: 'ASSIGN_DEPARTMENT'; payload: { id: string; department: string } }
  | { type: 'TOGGLE_SIDEBAR' }
  | { type: 'MARK_NOTIFICATION_READ'; payload: string }
  | { type: 'CLEAR_NOTIFICATIONS' };

const initialNotifications: Notification[] = [];

const initialState: AppState = {
  role: 'citizen',
  currentUser: currentCitizen,
  complaints: mockComplaints,
  notifications: initialNotifications,
  sidebarCollapsed: false,
};

function generateComplaintId(): string {
  const num = Math.floor(Math.random() * 9000) + 1000;
  return `CIV-2026-${num}`;
}

function estimateResolution(priority: Priority): string {
  const days = priority === 'Critical' ? 2 : priority === 'High' ? 4 : priority === 'Medium' ? 7 : 14;
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'TOGGLE_ROLE':
      return {
        ...state,
        role: state.role === 'citizen' ? 'admin' : 'citizen',
        currentUser: state.role === 'citizen' ? currentAdmin : currentCitizen,
      };

    case 'SET_COMPLAINTS':
      return {
        ...state,
        complaints: action.payload,
      };

    case 'ADD_COMPLAINT': {
      const exists = state.complaints.some(c => 
        (action.payload.id && (c.id === action.payload.id || c.dbId === action.payload.id)) ||
        (c.title === action.payload.title && c.description === action.payload.description)
      );

      const newComplaint: Complaint = {
        ...action.payload,
        id: action.payload.id || generateComplaintId(),
        department: action.payload.department || categoryDepartments[action.payload.category as ComplaintCategory] || 'General Dept.',
        estimatedResolution: action.payload.estimatedResolution || estimateResolution(action.payload.priority),
        upvotes: action.payload.upvotes || 0,
        timeline: action.payload.timeline || [
          {
            date: new Date().toISOString(),
            status: 'Submitted',
            note: 'Complaint registered by citizen',
          },
        ],
      };

      return {
        ...state,
        complaints: exists ? state.complaints : [newComplaint, ...state.complaints],
        notifications: [
          {
            id: `n-${Date.now()}`,
            message: `Complaint ${newComplaint.id} submitted successfully. Assigned to ${newComplaint.department}.`,
            time: 'Just now',
            read: false,
            type: 'success',
          },
          ...state.notifications,
        ],
      };
    }

    case 'UPDATE_STATUS': {
      const { id, status, note } = action.payload;
      return {
        ...state,
        complaints: state.complaints.map(c =>
          c.id === id || c.dbId === id
            ? {
                ...c,
                status,
                updatedAt: new Date().toISOString(),
                timeline: [...c.timeline, { date: new Date().toISOString(), status, note }],
              }
            : c
        ),
      };
    }

    case 'ASSIGN_DEPARTMENT': {
      const { id, department } = action.payload;
      return {
        ...state,
        complaints: state.complaints.map(c =>
          c.id === id || c.dbId === id ? { ...c, department } : c
        ),
      };
    }

    case 'TOGGLE_SIDEBAR':
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed };

    case 'MARK_NOTIFICATION_READ':
      return {
        ...state,
        notifications: state.notifications.map(n =>
          n.id === action.payload ? { ...n, read: true } : n
        ),
      };

    case 'CLEAR_NOTIFICATIONS':
      return {
        ...state,
        notifications: state.notifications.map(n => ({ ...n, read: true })),
      };

    default:
      return state;
  }
}

const AppContext = createContext<{
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
} | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  return (
    <AppContext.Provider value={{ state, dispatch }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
