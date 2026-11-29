import type { Complaint, ComplaintCategory, ComplaintStatus, DamageDetection, Priority } from './data/mockComplaints';
import { safeSetItem } from './utils/storage';

const API_ROOT = `${import.meta.env.VITE_API_BASE_URL || ''}/api/v1`;
const BACKEND_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const ACCESS_TOKEN_KEY = 'civicsense_access_token';
const REFRESH_TOKEN_KEY = 'civicsense_refresh_token';

/** Resolve relative Django media paths against the backend origin; pass through absolute/data/blob URLs. */
export function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return `${BACKEND_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

type ApiEnvelope<T> = { success: boolean; data: T; message?: string; errors?: Record<string, unknown> };
export type WorkerProfileSummary = {
  profession: string; rating_score: number; on_time_completions: number;
  total_completed: number; is_available: boolean; active_jobs_count: number;
};
export type AuthUser = {
  id: string; email: string; phone: string | null; first_name: string; last_name: string;
  full_name: string; role: 'CITIZEN' | 'MODERATOR' | 'AUTHORITY' | 'SUPER_ADMIN' | 'WORKER';
  created_at: string; worker_profile?: WorkerProfileSummary | null;
};
export type WorkerRecord = {
  id: string; full_name: string; phone: string; profession: string; rating_score: number;
  on_time_completions: number; total_completed: number; active_jobs_count: number;
  is_active: boolean; is_available: boolean; created_at: string;
};
export type EligibleWorkersResult = { workers: WorkerRecord[]; threshold: number; rating_policy: { on_time: number; late: number } };
export type CitizenNotificationRecord = {
  id: string; title: string; message: string; is_read: boolean; created_at: string;
  complaint_id: string | null; complaint_title: string | null; complaint_category: string | null;
};
type ApiReportRecord = {
  id?: string | number; complaint_id?: string; title?: string; description?: string;
  category?: string; status?: string; severity?: number | string;
  latitude?: number | string | null; longitude?: number | string | null; address?: string; city?: string;
  image?: string; image_url?: string; photos?: Array<string | { url?: string }>;
  voice_audio?: string; voice_audio_url?: string; voice_language?: string; voice_transcript?: string;
  damage_detection?: DamageDetection | null;
  submitted_by?: { id?: string; full_name?: string; phone?: string | null }; submitted_by_id?: string; submitted_by_name?: string;
  department?: { name?: string }; department_name?: string; created_at?: string; updated_at?: string;
  upvotes?: number; audit_logs?: Array<{ created_at?: string; new_value?: string; notes?: string; action?: string }>;
  assigned_worker?: { id?: string; full_name?: string; profession?: string; rating_score?: number } | null;
  assigned_worker_name?: string | null; assigned_worker_profession?: string | null;
  deadline_at?: string | null; after_photo_url?: string; completion_notes?: string;
  worker_completed_at?: string | null; completed_on_time?: boolean | null; rework_count?: number;
};
type ApiList<T> = T[] | { results?: T[] };
export type AnalyticsOverview = {
  summary?: { total_complaints?: number; resolved?: number; avg_resolution_hours?: number };
  by_category?: Array<{ category: string; count: number }>;
  daily_trend?: Array<{ date?: string; count: number; resolved: number }>;
};

export function saveAuthTokens(tokens: { access: string; refresh: string }) {
  safeSetItem(ACCESS_TOKEN_KEY, tokens.access);
  safeSetItem(REFRESH_TOKEN_KEY, tokens.refresh);
  const savedUser = localStorage.getItem('civicsense_user');
  if (savedUser) {
    try { safeSetItem('civicsense_user', JSON.stringify({ ...JSON.parse(savedUser), token: tokens.access })); } catch { /* Rebuilt when /me is fetched. */ }
  }
}
export function clearAuthTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem('civicsense_user');
}
export function hasAuthToken() { return Boolean(localStorage.getItem(ACCESS_TOKEN_KEY)); }

function storeAuthenticatedUser(user: AuthUser) {
  const phone = user.phone || '';
  const countryCode = ['+971', '+44', '+91', '+1'].find(code => phone.startsWith(code)) || '';
  const role = user.role === 'CITIZEN' ? 'user' : user.role === 'WORKER' ? 'worker' : 'admin';
  safeSetItem('civicsense_user', JSON.stringify({
    token: localStorage.getItem(ACCESS_TOKEN_KEY),
    name: user.full_name || `${user.first_name} ${user.last_name}`.trim(),
    phone: countryCode ? phone.slice(countryCode.length) : phone,
    countryCode,
    role,
    id: user.id,
    profession: user.worker_profile?.profession || '',
    ratingScore: user.worker_profile?.rating_score ?? 0,
    onTimeCompletions: user.worker_profile?.on_time_completions ?? 0,
    totalCompleted: user.worker_profile?.total_completed ?? 0,
    activeJobsCount: user.worker_profile?.active_jobs_count ?? 0,
  }));
}

const inflightGets = new Map<string, Promise<unknown>>();

async function performRequest<T>(path: string, options: RequestInit, authenticated: boolean): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30000);
  const signal = options.signal ?? controller.signal;
  try {
    const headers = new Headers(options.headers);
    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (authenticated && token) headers.set('Authorization', `Bearer ${token}`);
    let response = await fetch(`${API_ROOT}${path}`, { ...options, headers, signal });
    if (response.status === 401 && authenticated) {
      const refresh = localStorage.getItem(REFRESH_TOKEN_KEY);
      if (refresh) {
        try {
          const refreshed = await fetch(`${API_ROOT}/auth/token/refresh/`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh }), signal,
          });
          const envelope = await refreshed.json() as ApiEnvelope<{ access: string; refresh?: string }>;
          if (refreshed.ok && envelope.success && envelope.data.access) {
            const tokens = { access: envelope.data.access, refresh: envelope.data.refresh || refresh };
            saveAuthTokens(tokens);
            headers.set('Authorization', `Bearer ${tokens.access}`);
            response = await fetch(`${API_ROOT}${path}`, { ...options, headers, signal });
          } else clearAuthTokens();
        } catch { clearAuthTokens(); }
      }
    }
    if (response.status === 204) return undefined as T;
    const body = await response.json().catch(() => null) as ApiEnvelope<T> | null;
    if (response.status === 502 || response.status === 503) {
      throw new Error('CivicSense API is unavailable. Start the Django backend and configured database, then seed the development demo account.');
    }
    if (!response.ok || body?.success === false) {
      if (response.status === 401) clearAuthTokens();
      const errorBody = body as (ApiEnvelope<T> & { errors?: Record<string, unknown> }) | null;
      const detail = errorBody?.errors ? Object.values(errorBody.errors).flat().join(' ') : '';
      throw new Error(detail || errorBody?.message || `Request failed (${response.status}).`);
    }
    if (!body || !('data' in body)) throw new Error('The server returned an invalid response.');
    return body.data;
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') {
      throw new Error('The request timed out. Check your connection and try again.', { cause });
    }
    throw cause;
  } finally {
    window.clearTimeout(timeout);
  }
}

/** GET requests are deduplicated: simultaneous identical calls share one network round-trip. */
function request<T>(path: string, options: RequestInit = {}, authenticated = true): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' && !options.body) {
    const key = `${authenticated ? 'auth' : 'anon'}:${path}`;
    const existing = inflightGets.get(key);
    if (existing) return existing as Promise<T>;
    const promise = performRequest<T>(path, options, authenticated).finally(() => { inflightGets.delete(key); });
    inflightGets.set(key, promise);
    return promise;
  }
  return performRequest<T>(path, options, authenticated);
}

export async function authenticate(identifier: string, password: string) {
  const tokens = await request<{ access: string; refresh: string }>('/auth/login/', {
    method: 'POST', body: JSON.stringify({ identifier, password }),
  }, false);
  saveAuthTokens(tokens);
  try {
    const user = await request<AuthUser>('/auth/users/me/');
    storeAuthenticatedUser(user);
    return user;
  }
  catch (error) { clearAuthTokens(); throw error; }
}

/** Unified Staff & Operations login: admins → /admin, workers → /worker. */
export async function staffLogin(phone: string, password: string) {
  const result = await request<{ access: string; refresh: string; user: AuthUser }>('/staff/login/', {
    method: 'POST', body: JSON.stringify({ phone, password }),
  }, false);
  saveAuthTokens({ access: result.access, refresh: result.refresh });
  storeAuthenticatedUser(result.user);
  return result.user;
}

export async function registerCitizen(input: { email: string; firstName: string; lastName: string; phone: string; password: string }) {
  return request<AuthUser>('/auth/register/', {
    method: 'POST', body: JSON.stringify({
      email: input.email, first_name: input.firstName, last_name: input.lastName,
      phone: input.phone, password: input.password, confirm_password: input.password,
    }),
  }, false);
}

export async function getCurrentUser() {
  const user = await request<AuthUser>('/auth/users/me/');
  storeAuthenticatedUser(user);
  return user;
}
export async function logoutFromBackend() {
  const refresh = localStorage.getItem(REFRESH_TOKEN_KEY);
  try { if (refresh) await request('/auth/logout/', { method: 'POST', body: JSON.stringify({ refresh }) }); }
  finally { clearAuthTokens(); }
}

export function mapReactCategoryToDjango(category: string): string {
  const value = category.toLowerCase();
  if (value.includes('garbage') || value.includes('waste')) return 'WASTE';
  if (value.includes('pothole') || value.includes('road')) return 'POTHOLE';
  if (value.includes('water') || value.includes('leak')) return 'WATER_LEAKAGE';
  if (value.includes('streetlight') || value.includes('light')) return 'STREETLIGHT';
  if (value.includes('parking')) return 'PARKING';
  if (value.includes('sewage') || value.includes('drain')) return 'SEWAGE';
  if (value.includes('noise') || value.includes('safety')) return 'NOISE';
  if (value.includes('encroach')) return 'ENCROACHMENT';
  if (value.includes('hazard') || value.includes('environment')) return 'ENVIRONMENT';
  return 'OTHER';
}
export function mapDjangoCategoryToReact(category: string): ComplaintCategory {
  const mapping: Record<string, ComplaintCategory> = {
    WASTE: 'Garbage', POTHOLE: 'Potholes', WATER_LEAKAGE: 'Water Leakage', STREETLIGHT: 'Streetlights',
    PARKING: 'Illegal Parking', SEWAGE: 'Sewage', NOISE: 'Public Safety', ENCROACHMENT: 'Other / Unknown',
    ENVIRONMENT: 'Hazardous Waste', OTHER: 'Other / Unknown',
  };
  return mapping[category] || 'Other / Unknown';
}
export function mapReactPriorityToDjango(priority: Priority) {
  return ({ Low: 1, Medium: 2, High: 3, Critical: 4 } as const)[priority];
}
function mapPriority(severity: number): Priority { return ({ 1: 'Low', 2: 'Medium', 3: 'High', 4: 'Critical' } as Record<number, Priority>)[severity] || 'Medium'; }
function mapStatus(status: string): ComplaintStatus {
  if (status === 'RESOLVED' || status === 'DUPLICATE') return 'Resolved';
  if (status === 'UNDER_REVIEW') return 'Under Review';
  if (status === 'PENDING_VERIFICATION') return 'Pending Verification';
  if (status === 'PROCESSING' || status === 'ASSIGNED') return 'In Progress';
  if (status === 'REJECTED') return 'Rejected';
  return 'Submitted';
}
function toComplaint(record: ApiReportRecord): Complaint {
  const createdAt = record.created_at || '';
  const lat = record.latitude == null ? null : Number(record.latitude);
  const lng = record.longitude == null ? null : Number(record.longitude);
  return {
    id: record.complaint_id || String(record.id), dbId: String(record.id),
    title: record.title || '', description: record.description || '',
    category: mapDjangoCategoryToReact(record.category || 'OTHER'), status: mapStatus(record.status || ''),
    priority: mapPriority(Number(record.severity)),
    location: { lat: Number.isFinite(lat) ? lat as number : Number.NaN, lng: Number.isFinite(lng) ? lng as number : Number.NaN, address: record.address || record.city || '' },
    imageUrl: resolveMediaUrl(record.image_url || record.image),
    photos: (Array.isArray(record.photos)
      ? record.photos.map(photo => typeof photo === 'string' ? photo : photo.url || '')
      : [record.image_url || record.image]
    ).map(resolveMediaUrl).filter(Boolean),
    voiceAudioUrl: resolveMediaUrl(record.voice_audio_url || record.voice_audio),
    voiceLanguage: record.voice_language || '',
    voiceTranscript: record.voice_transcript || '',
    damageDetection: record.damage_detection ?? null,
    citizenId: record.submitted_by?.id || record.submitted_by_id || '', citizenName: record.submitted_by_name || record.submitted_by?.full_name || '',
    citizenPhone: record.submitted_by?.phone || undefined,
    department: record.department_name || record.department?.name || '',
    createdAt, updatedAt: record.updated_at || createdAt, estimatedResolution: '',
    upvotes: Number(record.upvotes || 0),
    timeline: (record.audit_logs || []).map(entry => ({ date: entry.created_at || '', status: mapStatus(entry.new_value || ''), note: entry.notes || entry.action || '' })),
    assignedWorkerId: record.assigned_worker?.id || undefined,
    assignedWorkerName: record.assigned_worker?.full_name || record.assigned_worker_name || undefined,
    assignedWorkerProfession: record.assigned_worker?.profession || record.assigned_worker_profession || undefined,
    deadlineAt: record.deadline_at || undefined,
    afterPhotoUrl: resolveMediaUrl(record.after_photo_url) || undefined,
    completionNotes: record.completion_notes || undefined,
    workerCompletedAt: record.worker_completed_at || undefined,
    completedOnTime: record.completed_on_time ?? null,
    reworkCount: Number(record.rework_count || 0),
  };
}
async function getList(path: string): Promise<Complaint[]> {
  const result = await request<ApiList<ApiReportRecord>>(path);
  const records = Array.isArray(result) ? result : result?.results || [];
  return records.map(toComplaint);
}

export const ApiService = {
  async getComplaints(): Promise<Complaint[]> { return getList('/complaints/?page_size=100'); },
  async getMyComplaints(): Promise<Complaint[]> { return getList('/complaints/my/?page_size=100'); },
  async getMapComplaints(filters: { status?: string; days?: number } = {}): Promise<Complaint[]> {
    const query = new URLSearchParams();
    if (filters.status) query.set('status', filters.status);
    query.set('days', String(filters.days ?? 3650));
    return getList(`/map/complaints/?${query.toString()}`);
  },
  async getComplaintDetail(id: string) { return toComplaint(await request<ApiReportRecord>(`/complaints/${encodeURIComponent(id)}/`)); },
  async createComplaint(payload: { title: string; description: string; category: ComplaintCategory; priority: Priority; location: Complaint['location']; imageUrl?: string; photos?: string[]; voiceAudio?: Blob | null; voiceLanguage?: string; voiceTranscript?: string; damageDetection?: DamageDetection | null }) {
    const body = new FormData();
    body.set('title', payload.title);
    body.set('description', payload.description);
    body.set('category', mapReactCategoryToDjango(payload.category));
    body.set('severity', String(mapReactPriorityToDjango(payload.priority)));
    body.set('latitude', payload.location.lat.toFixed(7));
    body.set('longitude', payload.location.lng.toFixed(7));
    body.set('address', payload.location.address);
    if (payload.voiceLanguage) body.set('voice_language', payload.voiceLanguage);
    if (payload.voiceTranscript) body.set('voice_transcript', payload.voiceTranscript);
    if (payload.damageDetection) body.set('damage_detection', JSON.stringify(payload.damageDetection));
    if (payload.voiceAudio) {
      const extension = payload.voiceAudio.type.includes('ogg') ? 'ogg' : payload.voiceAudio.type.includes('mp4') ? 'mp4' : 'webm';
      body.set('voice_audio', payload.voiceAudio, `civic-report-audio.${extension}`);
    }
    const photoSources = payload.photos?.length ? payload.photos : payload.imageUrl ? [payload.imageUrl] : [];
    if (photoSources.length > 2) throw new Error('A report can include at most two photos.');
    for (const [index, source] of photoSources.entries()) {
      const photoResponse = await fetch(source);
      if (!photoResponse.ok) throw new Error('A captured photo could not be prepared for upload.');
      const photo = await photoResponse.blob();
      body.append('images', photo, `civic-report-${index + 1}.jpg`);
    }
    const result = await request<ApiReportRecord>('/complaints/', { method: 'POST', body });
    return toComplaint(result);
  },
  async detectDamage(imageDataUrl: string): Promise<DamageDetection | null> {
    return request<DamageDetection | null>('/complaints/detect-damage/', { method: 'POST', body: JSON.stringify({ image: imageDataUrl }) });
  },
  async updateStatus(id: string, status: string, notes = '') {
    const djangoStatus: Record<string, string> = { Pending: 'SUBMITTED', Submitted: 'SUBMITTED', 'Under Review': 'UNDER_REVIEW', Assigned: 'ASSIGNED', 'In Progress': 'PROCESSING', 'Pending Verification': 'PENDING_VERIFICATION', Resolved: 'RESOLVED', Rejected: 'REJECTED' };
    const result = await request<ApiReportRecord>(`/complaints/${encodeURIComponent(id)}/status/`, { method: 'POST', body: JSON.stringify({ status: djangoStatus[status] || status, notes }) });
    return toComplaint(result);
  },
  async getDepartments() { return request<Array<Record<string, unknown>>>('/departments/'); },
  async getAnalyticsOverview() { return request<AnalyticsOverview>('/analytics/overview/'); },
};

/** Staff & Operations: worker management, assignment, verification. */
export const OperationsApi = {
  async listWorkers(search = ''): Promise<WorkerRecord[]> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<WorkerRecord[]>(`/staff/workers/${query}`);
  },
  async createWorker(input: { fullName: string; phone: string; password: string; profession: string }) {
    return request<WorkerRecord>('/staff/workers/', {
      method: 'POST',
      body: JSON.stringify({ full_name: input.fullName, phone: input.phone, password: input.password, profession: input.profession }),
    });
  },
  async updateWorker(id: string, patch: { is_active?: boolean; is_available?: boolean; profession?: string; new_password?: string }) {
    return request<WorkerRecord>(`/staff/workers/${encodeURIComponent(id)}/`, { method: 'PATCH', body: JSON.stringify(patch) });
  },
  async deleteWorker(id: string) {
    return request<null>(`/staff/workers/${encodeURIComponent(id)}/`, { method: 'DELETE' });
  },
  async eligibleWorkers(query: string, profession = ''): Promise<EligibleWorkersResult> {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (profession) params.set('profession', profession);
    return request<EligibleWorkersResult>(`/staff/workers/eligible/?${params.toString()}`);
  },
  async professions(): Promise<string[]> { return request<string[]>('/staff/workers/professions/'); },
  async assignWorker(complaintId: string, workerId: string, timing: { deadlineAt?: string; estimatedHours?: number; timeLimitMinutes?: number }) {
    const body: Record<string, unknown> = { worker_id: workerId };
    if (timing.deadlineAt) body.deadline_at = timing.deadlineAt;
    if (timing.estimatedHours) body.estimated_hours = timing.estimatedHours;
    if (timing.timeLimitMinutes) body.time_limit_minutes = timing.timeLimitMinutes;
    const result = await request<ApiReportRecord>(`/complaints/${encodeURIComponent(complaintId)}/assign-worker/`, { method: 'POST', body: JSON.stringify(body) });
    return toComplaint(result);
  },
  async workerReports(): Promise<Complaint[]> {
    const records = await request<ApiReportRecord[]>('/complaints/worker-reports/');
    return records.map(toComplaint);
  },
  async approve(complaintId: string, notes = '') {
    const result = await request<{ complaint: ApiReportRecord; on_time: boolean }>(`/complaints/${encodeURIComponent(complaintId)}/approve/`, { method: 'POST', body: JSON.stringify({ notes }) });
    return { complaint: toComplaint(result.complaint), onTime: result.on_time };
  },
  async rework(complaintId: string, notes = '') {
    const result = await request<ApiReportRecord>(`/complaints/${encodeURIComponent(complaintId)}/rework/`, { method: 'POST', body: JSON.stringify({ notes }) });
    return toComplaint(result);
  },
  async myWorkerTasks(status: 'active' | 'pending' | 'completed' | '' = ''): Promise<Complaint[]> {
    const query = status ? `?status=${status}` : '';
    const records = await request<ApiReportRecord[]>(`/worker/tasks/${query}`);
    return records.map(toComplaint);
  },
  async completeWorkerTask(complaintId: string, afterPhoto: Blob, notes = '') {
    const body = new FormData();
    const extension = afterPhoto.type.includes('png') ? 'png' : afterPhoto.type.includes('webp') ? 'webp' : 'jpg';
    body.set('after_photo', afterPhoto, `after-work.${extension}`);
    if (notes) body.set('notes', notes);
    const result = await request<ApiReportRecord>(`/worker/tasks/${encodeURIComponent(complaintId)}/complete/`, { method: 'POST', body });
    return toComplaint(result);
  },
};

/** Citizen "your report is Done" notifications. */
export const CitizenNotificationsApi = {
  async list(): Promise<{ notifications: CitizenNotificationRecord[]; unread_count: number }> {
    return request<{ notifications: CitizenNotificationRecord[]; unread_count: number }>('/notifications/citizen/');
  },
  async markRead(id: string) { return request<null>(`/notifications/citizen/${encodeURIComponent(id)}/read/`, { method: 'POST' }); },
  async markAllRead() { return request<null>('/notifications/citizen/read-all/', { method: 'POST' }); },
};
