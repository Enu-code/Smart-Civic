import { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { MapContainer, TileLayer, Marker, Popup, CircleMarker } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useApp } from '../context/AppContext';
import { StatusBadge, PriorityBadge } from '../components/ui/StatusBadge';
import { Filter, Layers, X, Navigation } from 'lucide-react';
import { getCategoryColor, getPriorityColor, timeAgo } from '../utils/helpers';
import type { ComplaintCategory, ComplaintStatus, Priority } from '../data/mockComplaints';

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

export default function MapView() {
  const { state } = useApp();
  const [showFilters, setShowFilters] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<ComplaintCategory | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | 'All'>('All');
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'All'>('All');
  const [mapMode, setMapMode] = useState<'markers' | 'heatmap'>('markers');

  const filteredComplaints = useMemo(() =>
    state.complaints.filter(c =>
      (categoryFilter === 'All' || c.category === categoryFilter) &&
      (statusFilter === 'All' || c.status === statusFilter) &&
      (priorityFilter === 'All' || c.priority === priorityFilter)
    ), [state.complaints, categoryFilter, statusFilter, priorityFilter]
  );

  const [mapCenter, setMapCenter] = useState<[number, number]>([28.6139, 77.2090]);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);

  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords: [number, number] = [position.coords.latitude, position.coords.longitude];
          setMapCenter(coords);
          setUserLocation(coords);
        },
        (error) => {
          console.error("Error getting location:", error);
        }
      );
    }
  }, []);

  return (
    <div className="-m-6 h-[calc(100vh-64px)] relative">
      {/* Map */}
      <MapContainer
        center={mapCenter}
        zoom={13}
        className="w-full h-full z-0 google-map-tiles"
        zoomControl={false}
        key={mapCenter.join(',')} // Force remount to recenter when userLocation changes
      >
        <TileLayer
          attribution='&copy; Google Maps'
          url="https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
          subdomains={['mt0', 'mt1', 'mt2', 'mt3']}
        />
        
        {userLocation && (
          <Marker position={userLocation}>
            <Popup>You are here</Popup>
          </Marker>
        )}

        {filteredComplaints.map((complaint) => (
          mapMode === 'markers' ? (
            <CircleMarker
              key={complaint.id}
              center={[complaint.location.lat, complaint.location.lng]}
              radius={8}
              pathOptions={{
                color: getPriorityColor(complaint.priority),
                fillColor: getPriorityColor(complaint.priority),
                fillOpacity: 0.8,
                weight: 2,
              }}
            >
              <Popup>
                <div className="min-w-[200px]">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-mono text-text-dim">{complaint.id}</span>
                    <PriorityBadge priority={complaint.priority} />
                  </div>
                  <h3 className="text-sm font-semibold text-text mb-1">{complaint.title}</h3>
                  <p className="text-xs text-text-muted mb-2">{complaint.location.address}</p>
                  <div className="flex items-center justify-between">
                    <StatusBadge status={complaint.status} />
                    <span className="text-[10px] text-text-dim">{timeAgo(complaint.createdAt)}</span>
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          ) : (
            <CircleMarker
              key={complaint.id}
              center={[complaint.location.lat, complaint.location.lng]}
              radius={20}
              pathOptions={{
                color: 'transparent',
                fillColor: getPriorityColor(complaint.priority),
                fillOpacity: 0.25,
                weight: 0,
              }}
            />
          )
        ))}
      </MapContainer>

      {/* Filter Panel */}
      <motion.div
        className={`absolute top-6 left-6 z-[1000] transition-all ${showFilters ? 'w-80' : 'w-auto'}`}
        initial={{ opacity: 0, x: -20, y: -20 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        {showFilters ? (
          <div className="glass-strong rounded-xl p-5 space-y-5 border border-white/5 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
                <Filter size={16} className="text-teal" />
                <span className="tracking-wide">Map Filters</span>
              </h3>
              <button 
                onClick={() => setShowFilters(false)} 
                className="p-1.5 rounded-md hover:bg-white/10 text-text-muted hover:text-white transition-colors"
                aria-label="Close filters"
              >
                <X size={16} />
              </button>
            </div>

            {/* Map mode */}
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-teal uppercase tracking-widest font-semibold flex items-center gap-1.5">
                <Layers size={12} />
                View Mode
              </label>
              <div className="flex gap-2 p-1 bg-black/20 rounded-lg border border-white/5">
                {(['markers', 'heatmap'] as const).map(mode => (
                  <button
                    key={mode}
                    onClick={() => setMapMode(mode)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-md transition-all duration-300 ${
                      mapMode === mode
                        ? 'bg-teal text-black shadow-[0_0_12px_rgba(0,229,160,0.5)] scale-[1.02]'
                        : 'text-text-muted hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {mode === 'markers' ? '📍 Markers' : '🔥 Heatmap'}
                  </button>
                ))}
              </div>
            </div>

            {/* Category */}
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-text-muted uppercase tracking-widest block">Category</label>
              <div className="relative">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as any)}
                  className="w-full appearance-none bg-black/30 border border-white/10 rounded-lg text-sm text-white px-4 py-2.5 focus:outline-none focus:border-teal/50 focus:ring-1 focus:ring-teal/50 transition-all cursor-pointer"
                >
                  <option value="All">All Categories</option>
                  {(['Garbage', 'Potholes', 'Water Leakage', 'Streetlights', 'Illegal Parking', 'Road Damage', 'Sewage', 'Public Safety'] as ComplaintCategory[]).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-text-muted">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                </div>
              </div>
            </div>

            {/* Status */}
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-text-muted uppercase tracking-widest block">Status</label>
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="w-full appearance-none bg-black/30 border border-white/10 rounded-lg text-sm text-white px-4 py-2.5 focus:outline-none focus:border-teal/50 focus:ring-1 focus:ring-teal/50 transition-all cursor-pointer"
                >
                  <option value="All">All Statuses</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-text-muted">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                </div>
              </div>
            </div>

            {/* Priority */}
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-text-muted uppercase tracking-widest block">Priority</label>
              <div className="flex gap-1.5">
                {(['All', 'Critical', 'High', 'Medium', 'Low'] as const).map(p => (
                  <button
                    key={p}
                    onClick={() => setPriorityFilter(p as any)}
                    className={`flex-1 py-2 text-[10px] font-bold uppercase rounded-md transition-all duration-200 ${
                      priorityFilter === p
                        ? 'bg-teal/20 text-teal border border-teal/40 shadow-[0_0_10px_rgba(0,229,160,0.1)] scale-[1.05]'
                        : 'bg-black/30 text-text-muted border border-white/5 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {p === 'All' ? 'All' : p[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Stats */}
            <div className="pt-4 border-t border-white/10 flex items-center justify-between">
              <p className="text-xs text-text-muted">
                Showing <span className="text-white font-semibold">{filteredComplaints.length}</span> of {state.complaints.length}
              </p>
              {filteredComplaints.length === 0 && (
                <span className="text-xs text-amber/80 flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber/80 animate-pulse"></span> No matches</span>
              )}
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowFilters(true)}
            className="glass-strong rounded-xl p-3.5 hover:bg-white/10 hover:shadow-lg transition-all border border-white/10 group"
            aria-label="Open filters"
          >
            <Filter size={20} className="text-teal group-hover:scale-110 transition-transform" />
          </button>
        )}
      </motion.div>

      {/* Legend */}
      <motion.div 
        className="absolute bottom-6 right-6 z-[1000] glass-strong rounded-xl p-4 border border-white/10 shadow-xl backdrop-blur-md"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <p className="text-[10px] font-mono text-text-muted uppercase tracking-widest mb-3 border-b border-white/10 pb-2">Priority Legend</p>
        <div className="space-y-2.5">
          {(['Critical', 'High', 'Medium', 'Low'] as Priority[]).map(p => (
            <div key={p} className="flex items-center gap-3">
              <div 
                className="w-3 h-3 rounded-full" 
                style={{ 
                  background: getPriorityColor(p),
                  boxShadow: `0 0 10px ${getPriorityColor(p)}90` 
                }} 
              />
              <span className="text-xs font-medium text-white/90">{p}</span>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
