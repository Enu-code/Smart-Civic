export interface User {
  id: string;
  name: string;
  email: string;
  role: 'citizen' | 'admin';
  avatar: string;
  joinedDate: string;
  totalComplaints: number;
  resolvedComplaints: number;
  rewardPoints: number;
  badges: Badge[];
  rank: number;
  zone: string;
}

export interface Badge {
  id: string;
  name: string;
  icon: string;
  description: string;
  criteria: string;
  unlocked: boolean;
  unlockedDate?: string;
}

export const allBadges: Badge[] = [
  { id: 'b1', name: 'First Report', icon: '📝', description: 'Submit your very first civic complaint', criteria: 'Submit 1 complaint', unlocked: false },
  { id: 'b2', name: 'Active Reporter', icon: '🔥', description: 'Submit at least 5 complaints within any 7-day period', criteria: '5 complaints in 1 week', unlocked: false },
  { id: 'b3', name: 'Watchful Eye', icon: '👁️', description: 'Report issues across 3 or more different categories', criteria: 'Use 3 different categories', unlocked: false },
  { id: 'b4', name: 'Community Voice', icon: '📢', description: 'Accumulate a total of 20 upvotes across all your complaints', criteria: '20 total upvotes received', unlocked: false },
  { id: 'b5', name: 'Clean City Champion', icon: '🏆', description: 'Have at least 10 of your reported complaints marked as Resolved', criteria: '10 complaints resolved', unlocked: false },
  { id: 'b6', name: 'Environmental Hero', icon: '🌱', description: 'Report 5 complaints in environment-related categories (Garbage, Sewage, Hazardous Waste, Green Waste)', criteria: '5 environmental reports', unlocked: false },
  { id: 'b7', name: 'Night Watchman', icon: '🌙', description: 'Submit a complaint between 10 PM and 5 AM', criteria: 'Report an issue after 10 PM', unlocked: false },
  { id: 'b8', name: 'Rapid Responder', icon: '⚡', description: 'Submit 3 complaints with Critical priority', criteria: '3 Critical-priority reports', unlocked: false },
  { id: 'b9', name: 'Neighborhood Guardian', icon: '🛡️', description: 'Submit 10 complaints all from the same zone or locality', criteria: '10 complaints in one zone', unlocked: false },
  { id: 'b10', name: 'Green Citizen', icon: '🍃', description: 'Earn a total of 500 reward points through your complaints', criteria: 'Reach 500 reward points', unlocked: false },
  { id: 'b11', name: 'City Sentinel', icon: '🏙️', description: 'Earn a total of 2000 reward points through your complaints', criteria: 'Reach 2000 reward points', unlocked: false },
  { id: 'b12', name: 'Civic Legend', icon: '👑', description: 'Reach position #1 on the leaderboard', criteria: 'Become #1 on the leaderboard', unlocked: false },
];

export const mockUsers: User[] = [
  {
    id: 'user-001',
    name: 'Test',
    email: 'test@example.com',
    role: 'citizen',
    avatar: '👤',
    joinedDate: '2026-06-01',
    totalComplaints: 0,
    resolvedComplaints: 0,
    rewardPoints: 0,
    badges: allBadges.map(b => ({ ...b, unlocked: false })),
    rank: 0,
    zone: '',
  },
  {
    id: 'admin-001',
    name: 'Commissioner Agarwal',
    email: 'admin@civicsense.gov.in',
    role: 'admin',
    avatar: '👤',
    joinedDate: '2025-01-01',
    totalComplaints: 0,
    resolvedComplaints: 0,
    rewardPoints: 0,
    badges: [],
    rank: 0,
    zone: 'All Zones',
  },
];

export const currentCitizen = mockUsers[0];
export const currentAdmin = mockUsers[mockUsers.length - 1];
