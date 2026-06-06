import type { Priority, ComplaintStatus, ComplaintCategory } from '../data/mockComplaints';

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
  }
}

export function getStatusColor(status: ComplaintStatus): string {
  switch (status) {
    case 'Submitted': return '#8b949e';
    case 'Under Review': return '#f5a623';
    case 'In Progress': return '#3b82f6';
    case 'Resolved': return '#00e5a0';
    case 'Rejected': return '#ff4757';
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
  }
}

export function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}
