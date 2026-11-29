import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap } from 'react-leaflet';
import { LocateFixed, Minus, Navigation, Plus, X } from 'lucide-react';
import type { Complaint } from '../data/mockComplaints';
import { ApiService, hasAuthToken } from '../api';
import '../styles/MapView.css';
import 'leaflet/dist/leaflet.css';

type Coordinates = [number, number];

function MapViewport({ location, recenterKey }: { location: Coordinates | null; recenterKey: number }) {
  const map = useMap();
  const didInitialCenter = useRef(false);
  useEffect(() => {
    // react-leaflet's MapContainer owns the map lifecycle and calls map.remove()
    // on unmount — never remove it here (double-remove crashes StrictMode remounts).
    const frame = requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    const timer = window.setTimeout(() => map.invalidateSize({ pan: false }), 380);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [map]);

  useEffect(() => {
    if (location && Number.isFinite(location[0]) && Number.isFinite(location[1]) && !didInitialCenter.current) {
      didInitialCenter.current = true;
      map.flyTo(location, 15, { animate: true, duration: 0.8 });
    }
  }, [location, map]);
  useEffect(() => {
    if (location && Number.isFinite(location[0]) && Number.isFinite(location[1]) && recenterKey > 0) {
      map.flyTo(location, 16, { animate: true, duration: 0.8 });
    }
  }, [location, map, recenterKey]);
  return null;
}

function FitReports({ points, enabled }: { points: Coordinates[]; enabled: boolean }) {
  const map = useMap();
  const fitted = useRef(false);
  useEffect(() => {
    const valid = points.filter(point => Number.isFinite(point[0]) && Number.isFinite(point[1]));
    if (!enabled || valid.length === 0 || fitted.current) return;
    fitted.current = true;
    if (valid.length === 1) { map.setView(valid[0], 15); return; }
    map.fitBounds(valid, { padding: [48, 48], maxZoom: 15 });
  }, [map, points, enabled]);
  return null;
}

function ZoomControls({ onLocate }: { onLocate: () => void }) {
  const map = useMap();
  return <div className="map-action-stack" aria-label="Map controls">
    <button className="map-locate-button" type="button" aria-label="Re-center on my location" title="Re-center on my location" onClick={onLocate}><LocateFixed size={20} /></button>
    <div className="map-zoom-group">
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => map.setZoom(Math.min(map.getZoom() + 1, 19), { animate: true })}><Plus size={19} /></button>
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => map.setZoom(Math.max(map.getZoom() - 1, 3), { animate: true })}><Minus size={19} /></button>
    </div>
  </div>;
}

function resolved(report: Complaint) { return report.status === 'Resolved'; }

export default function MapView() {
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Resolved'>('All');
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [locationMessage, setLocationMessage] = useState('');
  const [recenterKey, setRecenterKey] = useState(0);
  const [mapReports, setMapReports] = useState<Complaint[]>([]);
  const [mapError, setMapError] = useState('');
  const [mapLoading, setMapLoading] = useState(() => hasAuthToken());
  useEffect(() => {
    if (!hasAuthToken()) return;
    let stopped = false;
    const refresh = async () => {
      try {
        const current = await ApiService.getMapComplaints();
        if (!stopped) { setMapReports(current); setMapError(''); }
      } catch (error) {
        if (!stopped) setMapError(error instanceof Error ? error.message : 'Could not load reports from the server.');
      } finally {
        if (!stopped) setMapLoading(false);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, []);
  const reports = useMemo(() => mapReports.filter(report =>
    Number.isFinite(report.location?.lat) && Number.isFinite(report.location?.lng) &&
    (filter === 'All' || (filter === 'Resolved' ? resolved(report) : !resolved(report)))), [filter, mapReports]);
  const counts = useMemo(() => ({
    All: mapReports.length,
    Pending: mapReports.filter(report => !resolved(report)).length,
    Resolved: mapReports.filter(resolved).length,
  }), [mapReports]);
  const reportCenter = mapReports.find(report => Number.isFinite(report.location?.lat) && Number.isFinite(report.location?.lng))?.location;
  const mapCenter: Coordinates | null = userLocation || (reportCenter && Number.isFinite(reportCenter.lat) && Number.isFinite(reportCenter.lng) ? [reportCenter.lat, reportCenter.lng] : null);
  const reportPoints = useMemo(() => reports.map(report => [report.location.lat, report.location.lng] as Coordinates), [reports]);

  const acceptPosition = useCallback((position: GeolocationPosition) => {
    setUserLocation([position.coords.latitude, position.coords.longitude]);
    setLocationMessage('');
  }, []);
  const reportLocationError = useCallback(() => {
    setLocationMessage('Location access is unavailable. Enable Location to center the live map on you.');
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) {
      const timer = window.setTimeout(reportLocationError, 0);
      return () => window.clearTimeout(timer);
    }
    navigator.geolocation.getCurrentPosition(acceptPosition, reportLocationError, {
      enableHighAccuracy: true, timeout: 12000, maximumAge: 0,
    });
    const watchId = navigator.geolocation.watchPosition(acceptPosition, reportLocationError, {
      enableHighAccuracy: true, maximumAge: 5000,
    });
    return () => navigator.geolocation.clearWatch(watchId);
  }, [acceptPosition, reportLocationError]);

  function centerOnMe() {
    if (!navigator.geolocation) { reportLocationError(); return; }
    setLocationMessage('Finding your location…');
    navigator.geolocation.getCurrentPosition(position => {
      acceptPosition(position);
      setRecenterKey(value => value + 1);
    }, reportLocationError, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  const photos = selected ? (selected.photos?.length ? selected.photos : selected.imageUrl ? [selected.imageUrl] : []).filter(Boolean) : [];
  return <div className="map-view">
    <div className="map-canvas">
      {mapCenter ? <MapContainer center={mapCenter} zoom={userLocation ? 15 : 13} zoomControl={false} scrollWheelZoom>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MapViewport location={userLocation} recenterKey={recenterKey} />
        <FitReports points={reportPoints} enabled={!userLocation} />
        <ZoomControls onLocate={centerOnMe} />
        {userLocation && <CircleMarker center={userLocation} radius={10} pathOptions={{ className: 'user-location-marker', color: '#fff', fillColor: '#2878d0', fillOpacity: 1, weight: 4 }} />}
        {reports.map(report => <CircleMarker key={report.id} center={[report.location.lat, report.location.lng]} radius={10} pathOptions={{ color: '#fff', fillColor: resolved(report) ? '#6D9773' : '#B46617', fillOpacity: .95, weight: 3 }} eventHandlers={{ click: () => setSelected(report) }} />)}
      </MapContainer> : <div className="map-location-required" role="status"><LocateFixed size={22} /><strong>{!mapLoading && mapReports.length === 0 ? 'No reports with coordinates yet' : 'Enable Location to open the live map'}</strong><p>{!mapLoading && mapReports.length === 0 ? 'Submitted reports with GPS will appear here as pins. You can still enable location to explore the city.' : 'The map centers on you and plots live citizen reports nearby.'}</p><button type="button" onClick={centerOnMe}>Enable Location</button></div>}

      <div className="map-filter-row" role="group" aria-label="Filter reports">
      {(['All', 'Pending', 'Resolved'] as const).map(item => <button key={item} type="button" className={filter === item ? 'active' : ''} aria-pressed={filter === item} onClick={() => setFilter(item)}>
        {item}<span>{mapLoading ? '…' : mapError ? '—' : counts[item]}</span>
      </button>)}
      </div>
      {(locationMessage || mapError) && <p className="map-location-message" role="status">{locationMessage || mapError}{locationMessage && <button type="button" onClick={centerOnMe}>Enable Location</button>}</p>}
      <section className={`map-summary-card ${selected ? 'has-selection' : ''}`} aria-live="polite">
        {selected ? <>
          <button type="button" className="map-sheet-close" onClick={() => setSelected(null)} aria-label="Close report details"><X size={18} /></button>
          <div className="map-detail-row">
            {photos[0] && <img className="map-detail-photo" src={photos[0]} alt="Submitted civic report" />}
            <div className="map-detail-copy">
              <div className="map-detail-badges"><span className="map-category-badge">{selected.category}</span><span className={`map-status ${resolved(selected) ? 'resolved' : ''}`}>{selected.status}</span></div>
              <h2>{selected.title}</h2>
              {selected.voiceAudioUrl && <audio className="map-detail-audio" controls preload="metadata" src={selected.voiceAudioUrl} aria-label="Voice report audio" />}
              {selected.voiceTranscript && <p className="map-detail-transcript">{selected.voiceTranscript}</p>}
              <p className="map-address"><Navigation size={14} /> {selected.location?.address || 'No address recorded'}</p>
              <time>{Number.isFinite(Date.parse(selected.createdAt)) ? new Date(selected.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Date unknown'}</time>
            </div>
          </div>
        </> : <>
          <div className="map-summary-copy">
            <div className="map-live-line"><span className={`map-live-dot ${userLocation ? 'active' : ''}`} />
              <strong>{userLocation ? 'Live GPS Active' : 'Finding your location'}</strong><span className="map-summary-separator">•</span><span>{mapError ? 'Reports unavailable' : !mapCenter ? 'Location required' : mapLoading ? 'Loading reports…' : `${reports.length} nearby ${reports.length === 1 ? 'report' : 'reports'}`}</span>
            </div>
            <p>{mapError ? 'Check your connection and try again.' : !mapCenter ? 'Enable Location to see nearby reports.' : mapLoading ? 'Loading reports from the server.' : reports.length ? 'Tap a marker to view report details.' : 'No issues reported in this area yet.'}</p>
          </div>
        </>}
      </section>
    </div>
  </div>;
}
