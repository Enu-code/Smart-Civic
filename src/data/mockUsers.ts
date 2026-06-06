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
  unlocked: boolean;
  unlockedDate?: string;
}

export const allBadges: Badge[] = [
  { id: 'b1', name: 'First Report', icon: '📝', description: 'Submit your first civic complaint', unlocked: true, unlockedDate: '2026-01-15' },
  { id: 'b2', name: 'Active Reporter', icon: '🔥', description: 'Submit 10 complaints', unlocked: true, unlockedDate: '2026-03-20' },
  { id: 'b3', name: 'Watchful Eye', icon: '👁️', description: 'Report 5 unique issue categories', unlocked: true, unlockedDate: '2026-04-10' },
  { id: 'b4', name: 'Community Voice', icon: '📢', description: 'Get 50 upvotes on your complaints', unlocked: true, unlockedDate: '2026-04-28' },
  { id: 'b5', name: 'Clean City Champion', icon: '🏆', description: 'Help resolve 20 complaints', unlocked: false },
  { id: 'b6', name: 'Environmental Hero', icon: '🌱', description: 'Report 10 environmental issues', unlocked: false },
  { id: 'b7', name: 'Night Watchman', icon: '🌙', description: 'Report issues found after 10 PM', unlocked: true, unlockedDate: '2026-05-01' },
  { id: 'b8', name: 'Rapid Responder', icon: '⚡', description: 'Submit 3 Critical priority reports', unlocked: false },
  { id: 'b9', name: 'Neighborhood Guardian', icon: '🛡️', description: 'Report 15 issues in your zone', unlocked: false },
  { id: 'b10', name: 'Green Citizen', icon: '🍃', description: 'Earn 1000 reward points', unlocked: false },
  { id: 'b11', name: 'City Sentinel', icon: '🏙️', description: 'Earn 5000 reward points', unlocked: false },
  { id: 'b12', name: 'Civic Legend', icon: '👑', description: 'Reach top 3 on leaderboard', unlocked: false },
];

export const mockUsers: User[] = [
  {
    id: 'user-001',
    name: 'Ananya Sharma',
    email: 'ananya@example.com',
    role: 'citizen',
    avatar: '👩‍💼',
    joinedDate: '2025-08-15',
    totalComplaints: 24,
    resolvedComplaints: 18,
    rewardPoints: 2450,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1','b2','b3','b4','b7'].includes(b.id) })),
    rank: 1,
    zone: 'Connaught Place',
  },
  {
    id: 'user-002',
    name: 'Rajesh Kumar',
    email: 'rajesh@example.com',
    role: 'citizen',
    avatar: '👨‍🔧',
    joinedDate: '2025-09-01',
    totalComplaints: 19,
    resolvedComplaints: 14,
    rewardPoints: 1980,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1','b2','b3','b4'].includes(b.id) })),
    rank: 2,
    zone: 'Rohini',
  },
  {
    id: 'user-003',
    name: 'Priya Patel',
    email: 'priya@example.com',
    role: 'citizen',
    avatar: '👩‍🏫',
    joinedDate: '2025-10-10',
    totalComplaints: 16,
    resolvedComplaints: 12,
    rewardPoints: 1650,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1','b2','b3','b7'].includes(b.id) })),
    rank: 3,
    zone: 'Lajpat Nagar',
  },
  {
    id: 'user-004',
    name: 'Meera Joshi',
    email: 'meera@example.com',
    role: 'citizen',
    avatar: '👩‍⚕️',
    joinedDate: '2025-11-20',
    totalComplaints: 12,
    resolvedComplaints: 9,
    rewardPoints: 1200,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1','b2','b3'].includes(b.id) })),
    rank: 4,
    zone: 'Vasant Kunj',
  },
  {
    id: 'user-005',
    name: 'Arun Verma',
    email: 'arun@example.com',
    role: 'citizen',
    avatar: '👨‍💻',
    joinedDate: '2025-12-01',
    totalComplaints: 11,
    resolvedComplaints: 8,
    rewardPoints: 1080,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1','b2'].includes(b.id) })),
    rank: 5,
    zone: 'Sarita Vihar',
  },
  {
    id: 'user-006',
    name: 'Vikram Singh',
    email: 'vikram@example.com',
    role: 'citizen',
    avatar: '👨‍🏭',
    joinedDate: '2026-01-15',
    totalComplaints: 9,
    resolvedComplaints: 6,
    rewardPoints: 870,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1','b2'].includes(b.id) })),
    rank: 6,
    zone: 'Dwarka',
  },
  {
    id: 'user-007',
    name: 'Deepa Nair',
    email: 'deepa@example.com',
    role: 'citizen',
    avatar: '👩‍🎨',
    joinedDate: '2026-01-20',
    totalComplaints: 8,
    resolvedComplaints: 7,
    rewardPoints: 820,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1','b7'].includes(b.id) })),
    rank: 7,
    zone: 'Munirka',
  },
  {
    id: 'user-008',
    name: 'Sunita Rao',
    email: 'sunita@example.com',
    role: 'citizen',
    avatar: '👩‍🔬',
    joinedDate: '2026-02-10',
    totalComplaints: 7,
    resolvedComplaints: 5,
    rewardPoints: 680,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1'].includes(b.id) })),
    rank: 8,
    zone: 'RK Puram',
  },
  {
    id: 'user-009',
    name: 'Kavita Gupta',
    email: 'kavita@example.com',
    role: 'citizen',
    avatar: '👩‍🏫',
    joinedDate: '2026-03-01',
    totalComplaints: 5,
    resolvedComplaints: 3,
    rewardPoints: 450,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1'].includes(b.id) })),
    rank: 9,
    zone: 'Chanakyapuri',
  },
  {
    id: 'user-010',
    name: 'Arjun Mehta',
    email: 'arjun@example.com',
    role: 'citizen',
    avatar: '👨‍⚖️',
    joinedDate: '2026-03-15',
    totalComplaints: 4,
    resolvedComplaints: 2,
    rewardPoints: 380,
    badges: allBadges.map(b => ({ ...b, unlocked: ['b1'].includes(b.id) })),
    rank: 10,
    zone: 'Mayur Vihar',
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
