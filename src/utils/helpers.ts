import type { Priority, ComplaintStatus, ComplaintCategory, Complaint } from '../data/mockComplaints';

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function timeAgo(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return formatDate(dateStr);
}

export function getPriorityColor(priority: Priority): string {
  switch (priority) {
    case 'Critical': return '#ff4757';
    case 'High': return '#f5a623';
    case 'Medium': return '#3b82f6';
    case 'Low': return '#00e5a0';
    default: return '#8b949e';
  }
}

export function getStatusColor(status: ComplaintStatus): string {
  switch (status) {
    case 'Submitted': return '#8b949e';
    case 'Under Review': return '#f5a623';
    case 'In Progress': return '#3b82f6';
    case 'Resolved': return '#00e5a0';
    case 'Rejected': return '#ff4757';
    default: return '#8b949e';
  }
}

export function getCategoryColor(category: ComplaintCategory): string {
  switch (category) {
    case 'Garbage': return '#84cc16';
    case 'Potholes': return '#f97316';
    case 'Water Leakage': return '#3b82f6';
    case 'Streetlights': return '#f5a623';
    case 'Illegal Parking': return '#a78bfa';
    case 'Road Damage': return '#f97316';
    case 'Sewage': return '#06b6d4';
    case 'Public Safety': return '#ff4757';
    default: return '#8b949e';
  }
}

export function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

// Calculate points for a single complaint based on criteria
export function calculateComplaintPoints(complaint: Complaint): number {
  let points = 0;

  // 1. Priority Points
  switch (complaint.priority) {
    case 'Low': points += 10; break;
    case 'Medium': points += 20; break;
    case 'High': points += 40; break;
    case 'Critical': points += 60; break;
  }

  // 2. Detail description
  if (complaint.description && complaint.description.trim().length >= 50) {
    points += 15;
  }

  // 3. Proper Category
  if (complaint.category && complaint.category !== 'Other / Unknown') {
    points += 5;
  }

  return points;
}

// Calculate total points for a user, including base points and same-day frequency bonus
export function calculateUserPoints(userId: string, complaints: Complaint[], basePoints: number = 0): number {
  const userComplaints = complaints.filter(c => c.citizenId === userId);
  
  if (userComplaints.length === 0) {
    return basePoints;
  }

  let totalDynamicPoints = 0;
  const submissionsPerDay: Record<string, number> = {};

  userComplaints.forEach(complaint => {
    // Base points for this complaint
    totalDynamicPoints += calculateComplaintPoints(complaint);

    // Date frequency calculation
    const dateStr = new Date(complaint.createdAt).toISOString().split('T')[0];
    if (!submissionsPerDay[dateStr]) {
      submissionsPerDay[dateStr] = 1;
    } else {
      submissionsPerDay[dateStr]++;
      // Frequency bonus: +5 for 2nd ticket, +10 for 3rd, +15 for 4th, etc.
      totalDynamicPoints += (submissionsPerDay[dateStr] - 1) * 5;
    }
  });

  return basePoints + totalDynamicPoints;
}
