import { useState, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { Upload, X, Loader2, ChevronDown, Navigation } from 'lucide-react';
import type { ComplaintCategory, Priority } from '../data/mockComplaints';
import { ApiService } from '../api';
import '../styles/ReportComplaint.css';

const categories: ComplaintCategory[] = [
  'Plastic Waste', 'Organic Waste', 'Paper Waste', 'Glass Waste',
  'Metal Waste', 'Construction Waste', 'E-Waste', 'Biomedical Waste',
  'Hazardous Waste', 'Mixed Waste', 'Green Waste', 'Other / Unknown'
];

export default function ReportComplaint() {
  const { dispatch, state } = useApp();
  const navigate = useNavigate();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const [form, setForm] = useState({
    site: '',
    category: '' as ComplaintCategory | '',
    description: '',
    phone: '',
    priority: 'Low' as Priority,
  });

  const handleImageUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      const reader = new FileReader();
      reader.onload = (ev) => {
        setImagePreview(ev.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const clearImage = () => {
    setImagePreview(null);
    setFileName(null);
  };

  const handleAutoDetect = () => {
    setIsDetecting(true);
    // Mock geolocation API delay
    setTimeout(() => {
      setForm(prev => ({ ...prev, site: '124, MG Road, Central Plaza' }));
      setIsDetecting(false);
    }, 1200);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.category) return;
    setIsSubmitting(true);

    try {
      const payload = {
        title: `${form.category} issue at ${form.site || 'Site'}`,
        description: form.description || `Issue reported by citizen. Phone: ${form.phone}`,
        category: form.category,
        priority: form.priority,
        location: {
          lat: 28.6139,
          lng: 77.2090,
          address: form.site || 'Main Campus'
        },
        imageUrl: imagePreview || '',
      };

      const newComplaint = await ApiService.createComplaint(payload);
      if (newComplaint) {
        // Fetch fresh complaints list from backend
        const liveComplaints = await ApiService.getComplaints();
        dispatch({ type: 'SET_COMPLAINTS', payload: liveComplaints });

        // Add a notification about successful creation
        dispatch({
          type: 'ADD_COMPLAINT',
          payload: {
            title: newComplaint.title,
            description: newComplaint.description,
            category: form.category,
            status: 'Submitted',
            priority: form.priority,
            location: newComplaint.location,
            imageUrl: newComplaint.imageUrl,
            citizenId: newComplaint.citizenId,
            citizenName: newComplaint.citizenName,
            createdAt: newComplaint.createdAt,
            updatedAt: newComplaint.updatedAt,
          }
        });
      }
      setIsSubmitting(false);
      navigate('/dashboard');
    } catch (error) {
      console.error('Failed to submit complaint:', error);
      alert(error instanceof Error ? error.message : 'An error occurred while submitting');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="report-container">
      {/* Header */}
      <div className="report-header">
        <div className="report-logo-wrapper">
          <span className="report-logo-text">CS</span>
        </div>
        <h1 className="report-title">Docket Form</h1>
      </div>

      <form onSubmit={handleSubmit} className="report-form">
        {/* Location */}
        <div className="form-group">
          <label className="form-label">Location</label>
          <div className="form-input-container">
            <input
              type="text"
              value={form.site}
              onChange={(e) => setForm({ ...form, site: e.target.value })}
              className="form-input"
              placeholder="Enter location or auto-detect..."
              required
            />
            <button 
              type="button" 
              onClick={handleAutoDetect} 
              disabled={isDetecting}
              className="location-detect-btn"
              title="Auto-detect location"
            >
              {isDetecting ? <Loader2 size={20} className="spinner" /> : <Navigation size={20} />}
            </button>
          </div>
        </div>



        {/* Issue Category */}
        <div className="form-group">
          <label className="form-label">Issue Category</label>
          <div className="custom-dropdown-container">
            <div 
              className="form-input-container select-container"
              onClick={() => setIsCategoryOpen(!isCategoryOpen)}
            >
              <div className="custom-dropdown-toggle">
                <span style={{ color: form.category ? 'var(--color-text)' : 'var(--color-text-muted)' }}>
                  {form.category || 'Select category...'}
                </span>
                <ChevronDown className="select-icon" size={20} style={{ transform: isCategoryOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.3s' }} />
              </div>
            </div>
            
            {isCategoryOpen && (
              <div className="custom-dropdown-menu">
                {categories.map(cat => (
                  <div 
                    key={cat} 
                    className="dropdown-item"
                    onClick={() => {
                      setForm({ ...form, category: cat as ComplaintCategory });
                      setIsCategoryOpen(false);
                    }}
                  >
                    {cat}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Description */}
        <div className="form-group">
          <label className="form-label">Description</label>
          <div className="form-input-container form-textarea-container">
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="form-textarea"
              placeholder="Describe the problem in detail..."
              rows={4}
              required
            />
          </div>
        </div>

        {/* Phone Number */}
        <div className="form-group">
          <label className="form-label">Phone Number</label>
          <div className="form-input-container">
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="form-input"
              placeholder="Enter 10-digit number"
              pattern="[0-9]{10}"
              required
            />
          </div>
        </div>

        {/* Priority */}
        <div className="form-group">
          <label className="form-label">Priority</label>
          <div className="priority-container">
            {(['Low', 'Medium', 'High'] as Priority[]).map((p) => {
              const isActive = form.priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setForm({ ...form, priority: p })}
                  className={`priority-btn ${isActive ? 'active' : ''}`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        {/* Upload Area */}
        <div className="form-group" style={{ paddingTop: '0.5rem' }}>
          <label className="form-label">Add a photo</label>
          {fileName ? (
            <div className="upload-preview">
              <span className="upload-filename">{fileName}</span>
              <button type="button" onClick={clearImage} className="upload-clear-btn">
                <X size={16} />
              </button>
            </div>
          ) : (
            <label className="upload-area">
              <Upload className="upload-icon" size={32} strokeWidth={1.5} />
              <span className="upload-text">Tap to upload image</span>
              <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
            </label>
          )}
        </div>

        {/* Submit Button */}
        <div className="submit-btn-container">
          <button type="submit" disabled={isSubmitting} className="submit-btn">
            {isSubmitting ? (
              <>
                <Loader2 size={24} className="spinner" />
                Processing...
              </>
            ) : (
              'Submit Docket'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}