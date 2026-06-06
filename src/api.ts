// API integration for SmartSphere

export interface CreateComplaintData {
  title: string;
  description: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  location: {
    lat: number;
    lng: number;
    address: string;
  };
  imageUrl?: string;
}

// Map React categories to Django categories
export function mapReactCategoryToDjango(cat: string): string {
  const c = cat.toLowerCase();
  if (c.includes('garbage') || c.includes('waste')) {
    return 'WASTE';
  }
  if (c.includes('pothole') || c.includes('road')) {
    return 'POTHOLE';
  }
  if (c.includes('water') || c.includes('leak')) {
    return 'WATER_LEAKAGE';
  }
  if (c.includes('streetlight') || c.includes('light')) {
    return 'STREETLIGHT';
  }
  if (c.includes('park') || c.includes('vehicle')) {
    return 'PARKING';
  }
  if (c.includes('sewage') || c.includes('drain')) {
    return 'SEWAGE';
  }
  if (c.includes('noise')) {
    return 'NOISE';
  }
  if (c.includes('encroach')) {
    return 'ENCROACHMENT';
  }
  if (c.includes('hazard') || c.includes('environment')) {
    return 'ENVIRONMENT';
  }
  return 'OTHER';
}

// Map Django categories to React UI category names
export function mapDjangoCategoryToReact(cat: string): string {
  switch (cat) {
    case 'WASTE': return 'Garbage';
    case 'POTHOLE': return 'Potholes';
    case 'WATER_LEAKAGE': return 'Water Leakage';
    case 'STREETLIGHT': return 'Streetlights';
    case 'PARKING': return 'Illegal Parking';
    case 'SEWAGE': return 'Sewage';
    case 'NOISE': return 'Public Safety';
    case 'ENCROACHMENT': return 'Other / Unknown';
    case 'ENVIRONMENT': return 'Hazardous Waste';
    default: return 'Other / Unknown';
  }
}

// Map React priorities to Django integer severities (1 to 4)
export function mapReactPriorityToDjango(priority: string): number {
  switch (priority) {
    case 'Low': return 1;
    case 'Medium': return 2;
    case 'High': return 3;
    case 'Critical': return 4;
    default: return 2;
  }
}

// Map Django integer severities to React priorities
export function mapDjangoSeverityToReact(severity: number): 'Low' | 'Medium' | 'High' | 'Critical' {
  switch (severity) {
    case 1: return 'Low';
    case 2: return 'Medium';
    case 3: return 'High';
    case 4: return 'Critical';
    default: return 'Medium';
  }
}

// Map Django status to React status
export function mapDjangoStatusToReact(status: string): 'Submitted' | 'Under Review' | 'In Progress' | 'Resolved' | 'Rejected' {
  switch (status) {
    case 'SUBMITTED':
      return 'Submitted';
    case 'UNDER_REVIEW':
      return 'Under Review';
    case 'ASSIGNED':
    case 'PROCESSING':
      return 'In Progress';
    case 'RESOLVED':
      return 'Resolved';
    case 'REJECTED':
      return 'Rejected';
    case 'DUPLICATE':
      return 'Resolved'; // Mapped to Resolved or treated specially in UI
    default:
      return 'Submitted';
  }
}

export function mapDjangoStatusFromReact(status: string): string {
  switch (status) {
    case 'Submitted': return 'SUBMITTED';
    case 'Under Review': return 'UNDER_REVIEW';
    case 'In Progress': return 'PROCESSING';
    case 'Resolved': return 'RESOLVED';
    case 'Rejected': return 'REJECTED';
    default: return 'SUBMITTED';
  }
}

// Map Django complaint detail to React Complaint interface
export function mapDjangoComplaintToReact(dj: any): any {
  return {
    id: dj.complaint_id || dj.id,
    dbId: dj.id, // Keep UUID for API actions
    title: dj.title,
    description: dj.description || '',
    category: mapDjangoCategoryToReact(dj.category),
    status: mapDjangoStatusToReact(dj.status),
    priority: mapDjangoSeverityToReact(dj.severity),
    location: {
      lat: dj.latitude ? parseFloat(dj.latitude) : 28.6139,
      lng: dj.longitude ? parseFloat(dj.longitude) : 77.2090,
      address: dj.address || dj.city || 'Metropolis',
    },
    imageUrl: dj.image_url || dj.image || '',
    citizenId: dj.submitted_by?.id || 'test-user-id',
    citizenName: dj.submitted_by_name || (dj.submitted_by ? `${dj.submitted_by.first_name} ${dj.submitted_by.last_name}` : 'Citizen'),
    department: dj.department_name || dj.department?.name || 'General Dept.',
    createdAt: dj.created_at,
    updatedAt: dj.updated_at || dj.created_at,
    estimatedResolution: dj.resolved_at || new Date(new Date(dj.created_at).getTime() + 5 * 24 * 60 * 60 * 1000).toISOString(),
    upvotes: dj.upvotes || 0,
    timeline: dj.audit_logs ? dj.audit_logs.map((log: any) => ({
      date: log.created_at,
      status: mapDjangoStatusToReact(log.new_value || log.action),
      note: log.notes || log.action,
    })) : [
      { date: dj.created_at, status: 'Submitted', note: 'Complaint registered by citizen' }
    ],
  };
}

// Token storage and caching
let cachedToken: string | null = localStorage.getItem('smartsphere_token');

export async function getAuthToken(): Promise<string> {
  if (cachedToken) {
    return cachedToken;
  }
  return fetchNewToken();
}

async function fetchNewToken(): Promise<string> {
  try {
    const res = await fetch('/api/v1/auth/login/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'testuser@smartsphere.com', password: 'password123' })
    });
    if (!res.ok) {
      throw new Error(`Login failed with status: ${res.status}`);
    }
    const json = await res.json();
    if (json.success && json.data && json.data.access) {
      const token = json.data.access;
      localStorage.setItem('smartsphere_token', token);
      cachedToken = token;
      return token;
    }
    throw new Error('Access token not found in response');
  } catch (err) {
    console.error('Auto login error:', err);
    throw err;
  }
}

// API fetch helper
async function apiFetch(url: string, options: RequestInit = {}): Promise<any> {
  let token = await getAuthToken();
  
  const headers = {
    ...options.headers,
    'Authorization': `Bearer ${token}`,
  };

  let response = await fetch(url, { ...options, headers });

  // If unauthorized, token might be expired. Try logging in again.
  if (response.status === 401) {
    console.log('Access token expired or unauthorized. Trying to log in again...');
    try {
      token = await fetchNewToken();
      headers['Authorization'] = `Bearer ${token}`;
      response = await fetch(url, { ...options, headers });
    } catch (loginErr) {
      console.error('Re-authentication failed:', loginErr);
      throw new Error('Authentication expired. Please refresh the page.');
    }
  }

  if (!response.ok) {
    const errText = await response.text();
    let errMsg = `API error: ${response.status}`;
    try {
      const errJson = JSON.parse(errText);
      errMsg = errJson.message || errMsg;
    } catch {}
    throw new Error(errMsg);
  }

  // 204 No Content
  if (response.status === 204) {
    return null;
  }

  return response.json();
}

// Public API services
export const ApiService = {
  // Get all complaints
  async getComplaints(): Promise<any[]> {
    const res = await apiFetch('/api/v1/complaints/?page_size=100');
    if (res && res.data) {
      return res.data.map(mapDjangoComplaintToReact);
    }
    return [];
  },

  // Get single complaint details
  async getComplaintDetail(id: string): Promise<any> {
    const res = await apiFetch(`/api/v1/complaints/${id}/`);
    if (res && res.data) {
      return mapDjangoComplaintToReact(res.data);
    }
    return null;
  },

  // Create new complaint
  async createComplaint(payload: CreateComplaintData): Promise<any> {
    const djPayload = {
      title: payload.title,
      description: payload.description,
      category: mapReactCategoryToDjango(payload.category),
      severity: mapReactPriorityToDjango(payload.priority),
      latitude: payload.location.lat,
      longitude: payload.location.lng,
      address: payload.location.address,
      city: 'Metropolis',
      state: 'Capital State',
      pincode: '123456',
    };

    const res = await apiFetch('/api/v1/complaints/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(djPayload),
    });

    if (res && res.data) {
      return mapDjangoComplaintToReact(res.data);
    }
    return null;
  },

  // Update status
  async updateStatus(id: string, status: string, notes: string = ''): Promise<any> {
    const djStatus = mapDjangoStatusFromReact(status);
    const res = await apiFetch(`/api/v1/complaints/${id}/status/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: djStatus, notes }),
    });
    if (res && res.data) {
      return mapDjangoComplaintToReact(res.data);
    }
    return null;
  },

  // Assign department
  async assignDepartment(id: string, departmentId: string): Promise<any> {
    const res = await apiFetch(`/api/v1/complaints/${id}/assign/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ department: departmentId }),
    });
    if (res && res.data) {
      return mapDjangoComplaintToReact(res.data);
    }
    return null;
  },

  // Get departments
  async getDepartments(): Promise<any[]> {
    const res = await apiFetch('/api/v1/departments/');
    if (res && res.data) {
      return res.data;
    }
    return [];
  },

  // Fetch overview analytics
  async getAnalyticsOverview(): Promise<any> {
    const res = await apiFetch('/api/v1/analytics/overview/');
    if (res && res.data) {
      return res.data;
    }
    return null;
  },
};
