import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { MapContainer, TileLayer, Marker, Popup, CircleMarker } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useApp } from '../context/AppContext';
import { StatusBadge, PriorityBadge } from '../components/ui/StatusBadge';
import { Filter, Layers, X } from 'lucide-react';
import { getCategoryColor, timeAgo } from '../utils/helpers';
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

  const defaultCenter: [number, number] = [28.6139, 77.2090];

  return (
    <div className="-m-6 h-[calc(100vh-64px)] relative">
      {/* Map */}
      <MapContainer
        center={defaultCenter}
        zoom={11}
        className="w-full h-full z-0"
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />

        {filteredComplaints.map((complaint) => (
          mapMode === 'markers' ? (
            <CircleMarker
              key={complaint.id}
              center={[complaint.location.lat, complaint.location.lng]}
              radius={8}
              pathOptions={{
                color: getCategoryColor(complaint.category),
                fillColor: getCategoryColor(complaint.category),
                fillOpacity: 0.7,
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
                fillColor: getCategoryColor(complaint.category),
                fillOpacity: 0.25,
                weight: 0,
              }}
            />
          )
        ))}
      </MapContainer>

      {/* Filter Panel */}
      <motion.div
        className={`absolute top-4 left-4 z-[1000] transition-all ${showFilters ? 'w-72' : 'w-auto'}`}
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
      >
        {showFilters ? (
          <div className="glass-strong rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-semibold text-text flex items-center gap-2">
                <Filter size={14} className="text-teal" />
                Filters
              </h3>
              <button onClick={() => setShowFilters(false)} className="p-1 rounded hover:bg-elevated text-text-muted">
                <X size={14} />
              </button>
            </div>

            {/* Map mode */}
            <div>
              <label className="text-[10px] font-mono text-text-dim uppercase tracking-wider block mb-1.5">View Mode</label>
              <div className="flex gap-2">
                {(['markers', 'heatmap'] as const).map(mode => (
                  <button
                    key={mode}
                    onClick={() => setMapMode(mode)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-all ${
                      mapMode === mode
                        ? 'bg-teal/15 text-teal border border-teal/30'
                        : 'bg-elevated text-text-muted border border-transparent hover:border-border'
                    }`}
                  >
                    {mode === 'markers' ? '📍 Markers' : '🔥 Heatmap'}
                  </button>
                ))}
              </div>
            </div>

            {/* Category */}
            <div>
              <label className="text-[10px] font-mono text-text-dim uppercase tracking-wider block mb-1.5">Category</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as any)}
                className="w-full bg-elevated border border-border rounded-md text-xs text-text px-3 py-2 focus:outline-none focus:border-teal/40"
              >
                <option value="All">All Categories</option>
                {(['Garbage', 'Potholes', 'Water Leakage', 'Streetlights', 'Illegal Parking', 'Road Damage', 'Sewage', 'Public Safety'] as ComplaintCategory[]).map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Status */}
            <div>
              <label className="text-[10px] font-mono text-text-dim uppercase tracking-wider block mb-1.5">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full bg-elevated border border-border rounded-md text-xs text-text px-3 py-2 focus:outline-none focus:border-teal/40"
              >
                <option value="All">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="Under Review">Under Review</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            {/* Priority */}
            <div>
              <label className="text-[10px] font-mono text-text-dim uppercase tracking-wider block mb-1.5">Priority</label>
              <div className="flex gap-1">
                {(['All', 'Critical', 'High', 'Medium', 'Low'] as const).map(p => (
                  <button
                    key={p}
                    onClick={() => setPriorityFilter(p as any)}
                    className={`flex-1 py-1.5 text-[10px] font-mono font-bold uppercase rounded transition-all ${
                      priorityFilter === p
                        ? 'bg-teal/15 text-teal border border-teal/30'
                        : 'bg-elevated text-text-dim border border-transparent hover:border-border'
                    }`}
                  >
                    {p === 'All' ? 'All' : p[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Stats */}
            <div className="pt-2 border-t border-border">
              <p className="text-xs text-text-muted">
                Showing <span className="text-teal font-mono font-bold">{filteredComplaints.length}</span> of {state.complaints.length} complaints
              </p>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowFilters(true)}
            className="glass-strong rounded-lg p-3 hover:bg-elevated/50 transition-all"
          >
            <Filter size={18} className="text-teal" />
          </button>
        )}
      </motion.div>

      {/* Legend */}
      <div className="absolute bottom-4 right-4 z-[1000] glass-strong rounded-lg p-3">
        <p className="text-[10px] font-mono text-text-dim uppercase tracking-wider mb-2">Legend</p>
        <div className="space-y-1">
          {(['Garbage', 'Potholes', 'Water Leakage', 'Streetlights', 'Road Damage', 'Sewage'] as ComplaintCategory[]).map(cat => (
            <div key={cat} className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full" style={{ background: getCategoryColor(cat) }} />
              <span className="text-[10px] text-text-muted">{cat}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
