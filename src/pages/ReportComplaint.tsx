import { useState, useCallback, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { Upload, X, Loader2, ChevronDown, Navigation, Camera, MapPin } from 'lucide-react';
import { MapContainer, TileLayer, Marker, CircleMarker, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getCategoryColor } from '../utils/helpers';

// Fix default marker icon
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});
import type { ComplaintCategory, Priority } from '../data/mockComplaints';
import { ApiService } from '../api';
import '../styles/ReportComplaint.css';

const categories: ComplaintCategory[] = [
  'Plastic Waste', 'Organic Waste', 'Paper Waste', 'Glass Waste',
  'Metal Waste', 'Construction Waste', 'E-Waste', 'Biomedical Waste',
  'Hazardous Waste', 'Mixed Waste', 'Green Waste', 'Other / Unknown'
];

function MapUpdater({ lat, lng }: { lat: number, lng: number }) {
  const map = useMap();
  
  useEffect(() => {
    map.setView([lat, lng]);
  }, [lat, lng, map]);
  
  useEffect(() => {
    // Fix leafet grey tile issue on conditional render
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);
    return () => clearTimeout(timer);
  }, [map]);
  
  return null;
}

function LocationPickerEvents({ setForm, setIsDetecting }: any) {
  useMapEvents({
    async click(e) {
      const lat = e.latlng.lat;
      const lng = e.latlng.lng;
      setForm((prev: any) => ({ ...prev, lat, lng }));
      
      try {
        setIsDetecting(true);
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
        const data = await res.json();
        if (data && data.display_name) {
          // Keep it short, just first 3 parts
          const shortAddress = data.display_name.split(',').slice(0, 3).join(',');
          setForm((prev: any) => ({ ...prev, site: shortAddress, lat, lng }));
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsDetecting(false);
      }
    },
  });
  return null;
}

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
    lat: 28.6139,
    lng: 77.2090,
    category: '' as ComplaintCategory | '',
    description: '',
    phone: '',
    priority: 'Low' as Priority,
  });

  const [showMap, setShowMap] = useState(false);

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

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

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setIsCameraOpen(true);
      // Need a small timeout to let React render the video element before assigning the stream
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(e => console.error('Video play error:', e));
        }
      }, 100);
    } catch (err) {
      console.error('Error accessing camera:', err);
      alert('Could not access camera. Please ensure permissions are granted.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  const capturePhoto = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0);
        const dataUrl = canvas.toDataURL('image/jpeg');
        setImagePreview(dataUrl);
        setFileName('camera-capture.jpg');
        stopCamera();
      }
    }
  };

  const handleAutoDetect = () => {
    setIsDetecting(true);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(async (position) => {
        const { latitude, longitude } = position.coords;
        setForm(prev => ({ ...prev, lat: latitude, lng: longitude }));
        setShowMap(true);
        
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
          const data = await res.json();
          if (data && data.display_name) {
            const shortAddress = data.display_name.split(',').slice(0, 3).join(',');
            setForm(prev => ({ ...prev, site: shortAddress, lat: latitude, lng: longitude }));
          }
        } catch (err) {
          console.error(err);
        } finally {
          setIsDetecting(false);
        }
      }, (error) => {
        console.error(error);
        alert('Could not access location. Please enable location services.');
        setIsDetecting(false);
      });
    } else {
      alert('Geolocation is not supported by your browser');
      setIsDetecting(false);
    }
  };

  const handleShowMap = () => {
    if (!showMap) {
      setShowMap(true);
      // Wait for map to render before blocking thread with confirm
      setTimeout(() => {
        const wantLocation = window.confirm("Collect current location?");
        if (wantLocation) {
          handleAutoDetect();
        }
      }, 50);
    } else {
      setShowMap(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.category) return;
    setIsSubmitting(true);

    const fallbackPayload = {
      title: `${form.category} issue at ${form.site || 'Site'}`,
      description: form.description || `Issue reported by citizen. Phone: ${form.phone}`,
      category: form.category,
      priority: form.priority,
      location: {
        lat: form.lat,
        lng: form.lng,
        address: form.site || 'Main Campus'
      },
      imageUrl: imagePreview || '',
    };

    try {
      try {
        const newComplaint = await ApiService.createComplaint(fallbackPayload);
        if (newComplaint) {
          // Fetch fresh complaints list from backend
          const liveComplaints = await ApiService.getComplaints();
          dispatch({ type: 'SET_COMPLAINTS', payload: liveComplaints });

          // Add a notification about successful creation
          dispatch({
            type: 'ADD_COMPLAINT',
            payload: {
              id: newComplaint.id,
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
              estimatedResolution: newComplaint.estimatedResolution,
              department: newComplaint.department,
              timeline: newComplaint.timeline,
              upvotes: newComplaint.upvotes,
            }
          });
        }
      } catch (apiErr) {
        console.warn('Backend API connection failed. Falling back to local context state:', apiErr);
        // Local state fallback
        dispatch({
          type: 'ADD_COMPLAINT',
          payload: {
            title: fallbackPayload.title,
            description: fallbackPayload.description,
            category: form.category,
            status: 'Submitted',
            priority: form.priority,
            location: fallbackPayload.location,
            imageUrl: fallbackPayload.imageUrl,
            citizenId: state.currentUser.id,
            citizenName: state.currentUser.name,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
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
          <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Location</span>
            <button 
              type="button" 
              onClick={handleShowMap}
              style={{ color: 'var(--color-teal)', fontSize: '0.8rem', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
            >
              <MapPin size={14} /> {showMap ? 'Hide Map' : 'Select on Map'}
            </button>
          </label>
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
          
          {showMap && (
            <div style={{ height: '200px', width: '100%', marginTop: '0.75rem', borderRadius: '0.75rem', overflow: 'hidden', zIndex: 0, position: 'relative' }}>
              <MapContainer 
                center={[form.lat, form.lng]} 
                zoom={14} 
                style={{ height: '100%', width: '100%', zIndex: 0 }}
                zoomControl={false}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                />
                <CircleMarker 
                  center={[form.lat, form.lng]} 
                  radius={12}
                  pathOptions={{ 
                    color: form.category ? getCategoryColor(form.category as ComplaintCategory) : '#3b82f6',
                    fillColor: form.category ? getCategoryColor(form.category as ComplaintCategory) : '#3b82f6',
                    fillOpacity: 0.8,
                    weight: 3
                  }}
                />
                <MapUpdater lat={form.lat} lng={form.lng} />
                <LocationPickerEvents setForm={setForm} setIsDetecting={setIsDetecting} />
              </MapContainer>
              <div style={{ position: 'absolute', top: '0.5rem', left: '0.5rem', zIndex: 1000, background: 'rgba(0,0,0,0.6)', padding: '0.25rem 0.5rem', borderRadius: '0.25rem', fontSize: '0.7rem', color: '#fff', pointerEvents: 'none' }}>
                Tap map to move pin
              </div>
            </div>
          )}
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
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                    onClick={() => {
                      setForm({ ...form, category: cat as ComplaintCategory });
                      setIsCategoryOpen(false);
                    }}
                  >
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: getCategoryColor(cat) }} />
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
          
          {isCameraOpen ? (
            <div className="camera-container" style={{ position: 'relative', borderRadius: '1rem', overflow: 'hidden', background: '#000', marginBottom: '1rem' }}>
              <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                muted 
                style={{ width: '100%', height: 'auto', display: 'block' }} 
              />
              <div style={{ position: 'absolute', bottom: '1rem', left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                <button type="button" onClick={stopCamera} style={{ background: 'rgba(255,50,50,0.8)', color: 'white', padding: '0.5rem 1rem', borderRadius: '2rem', fontWeight: 'bold' }}>
                  Cancel
                </button>
                <button type="button" onClick={capturePhoto} style={{ background: 'var(--color-teal)', color: 'white', padding: '0.5rem 1.5rem', borderRadius: '2rem', fontWeight: 'bold' }}>
                  Capture
                </button>
              </div>
            </div>
          ) : fileName ? (
            <div className="upload-preview">
              {imagePreview && (
                <div style={{ marginBottom: '1rem', borderRadius: '0.5rem', overflow: 'hidden', maxHeight: '200px' }}>
                  <img src={imagePreview} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
              )}
              <span className="upload-filename" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Camera size={16} /> {fileName}
              </span>
              <button type="button" onClick={clearImage} className="upload-clear-btn">
                <X size={16} />
              </button>
            </div>
          ) : (
              <button 
                type="button" 
                className="upload-area" 
                onClick={startCamera}
                style={{ margin: 0, borderStyle: 'solid', borderColor: 'var(--color-teal)', background: 'rgba(0, 229, 160, 0.05)', cursor: 'pointer', width: '100%' }}
              >
                <Camera className="upload-icon" size={28} strokeWidth={1.5} color="var(--color-teal)" />
                <span className="upload-text" style={{ fontSize: '0.8rem', color: 'var(--color-teal)' }}>Take Photo</span>
              </button>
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