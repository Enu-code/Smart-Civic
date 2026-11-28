export interface Complaint {
  id: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  status: ComplaintStatus;
  priority: Priority;
  location: { lat: number; lng: number; address: string };
  imageUrl: string;
  citizenId: string;
  citizenName: string;
  department: string;
  createdAt: string;
  updatedAt: string;
  estimatedResolution: string;
  upvotes: number;
  timeline: TimelineEvent[];
}

export type ComplaintCategory =
  | 'Garbage'
  | 'Potholes'
  | 'Water Leakage'
  | 'Streetlights'
  | 'Illegal Parking'
  | 'Road Damage'
  | 'Sewage'
  | 'Public Safety'
  | 'Plastic Waste'
  | 'Organic Waste'
  | 'Paper Waste'
  | 'Glass Waste'
  | 'Metal Waste'
  | 'Construction Waste'
  | 'E-Waste'
  | 'Biomedical Waste'
  | 'Hazardous Waste'
  | 'Mixed Waste'
  | 'Green Waste'
  | 'Other / Unknown';



export type ComplaintStatus = 'Submitted' | 'Under Review' | 'In Progress' | 'Resolved' | 'Rejected';
export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface TimelineEvent {
  date: string;
  status: string;
  note: string;
}

const categoryDepartments: Record<ComplaintCategory, string> = {
  'Garbage': 'Waste Management Dept.',
  'Potholes': 'Public Works Dept.',
  'Water Leakage': 'Water Supply Dept.',
  'Streetlights': 'Electrical Maintenance Dept.',
  'Illegal Parking': 'Traffic Police Dept.',
  'Road Damage': 'Public Works Dept.',
  'Sewage': 'Sanitation Dept.',
  'Public Safety': 'Public Safety Dept.',
  'Plastic Waste': 'Waste Management Dept.',
  'Organic Waste': 'Waste Management Dept.',
  'Paper Waste': 'Waste Management Dept.',
  'Glass Waste': 'Waste Management Dept.',
  'Metal Waste': 'Waste Management Dept.',
  'Construction Waste': 'Public Works Dept.',
  'E-Waste': 'Waste Management Dept.',
  'Biomedical Waste': 'Health Dept.',
  'Hazardous Waste': 'Environmental Protection Dept.',
  'Mixed Waste': 'Waste Management Dept.',
  'Green Waste': 'Parks & Recreation Dept.',
  'Other / Unknown': 'General Administration',
};

const categoryIcons: Record<ComplaintCategory, string> = {
  'Garbage': '🗑️',
  'Potholes': '🕳️',
  'Water Leakage': '💧',
  'Streetlights': '💡',
  'Illegal Parking': '🚗',
  'Road Damage': '🛣️',
  'Sewage': '🚰',
  'Public Safety': '🛡️',
  'Plastic Waste': '🧴',
  'Organic Waste': '🍎',
  'Paper Waste': '📄',
  'Glass Waste': '🍾',
  'Metal Waste': '🥫',
  'Construction Waste': '🏗️',
  'E-Waste': '💻',
  'Biomedical Waste': '🏥',
  'Hazardous Waste': '☣️',
  'Mixed Waste': '🗑️',
  'Green Waste': '🌿',
  'Other / Unknown': '❓',
};

export { categoryDepartments, categoryIcons };

export const mockComplaints: Complaint[] = [];
