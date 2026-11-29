import type { Complaint, ComplaintCategory, ComplaintStatus, DamageDetection, Priority } from '../data/mockComplaints';
import { ApiService } from '../api';

type UserSession = { name: string; phone: string; role: 'user'; loggedInAt: string };
export type ComplaintReportPayload = {
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: Priority;
  location: Complaint['location'];
  imageUrl?: string;
  photos?: string[];
  voiceAudio?: Blob | null;
  voiceLanguage?: string;
  voiceTranscript?: string;
  damageDetection?: DamageDetection | null;
};

/** Kept for existing callers; the backend token determines ownership and role. */
export async function getAdminReports(): Promise<Complaint[]> {
  return ApiService.getComplaints();
}

export async function submitComplaintReport(payload: ComplaintReportPayload, _session: UserSession): Promise<Complaint> {
  void _session;
  if (!payload.title.trim() || !payload.description.trim() || !payload.location.address.trim()) {
    throw new Error('Please add a title, description, and location before submitting.');
  }
  const photos = payload.photos?.length ? payload.photos : payload.imageUrl ? [payload.imageUrl] : [];
  if (photos.length > 2) throw new Error('A report can include at most two photos.');
  return ApiService.createComplaint({
    title: payload.title,
    description: payload.description,
    category: payload.category,
    priority: payload.priority,
    location: payload.location,
    imageUrl: photos[0], photos,
    voiceAudio: payload.voiceAudio,
    voiceLanguage: payload.voiceLanguage,
    voiceTranscript: payload.voiceTranscript,
    damageDetection: payload.damageDetection,
  });
}

export async function updateReportStatus(id: string, status: ComplaintStatus): Promise<Complaint | null> {
  return ApiService.updateStatus(id, status);
}

/** Database-backed polling fallback; callbacks receive fresh server records. */
export function subscribeToAdminReports(callback: (reports: Complaint[]) => void) {
  let stopped = false;
  const poll = async () => {
    try {
      const reports = await ApiService.getComplaints();
      if (!stopped) callback(reports);
    } catch (error) {
      console.error('Could not refresh reports from the backend:', error);
    }
  };
  const timer = window.setInterval(() => void poll(), 15000);
  return () => { stopped = true; window.clearInterval(timer); };
}
