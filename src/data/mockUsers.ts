/** Application view of a user verified by the backend. */
export interface User {
  id: string;
  name: string;
  email: string;
  role: 'citizen' | 'admin' | 'worker';
  avatar: string;
  joinedDate: string;
  totalComplaints: number;
  resolvedComplaints: number;
  zone: string;
  phone?: string | null;
  profession?: string;
  ratingScore?: number;
  onTimeCompletions?: number;
  totalCompleted?: number;
  activeJobsCount?: number;
}