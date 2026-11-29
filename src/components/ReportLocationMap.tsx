import { useEffect } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

function Recenter({ point }: { point: [number, number] }) { const map = useMap(); useEffect(() => { map.setView(point, Math.max(map.getZoom(), 15)); }, [map, point]); return null; }
function InvalidateOnce() { const map = useMap(); useEffect(() => { const frame = requestAnimationFrame(() => map.invalidateSize({ pan: false })); const timer = window.setTimeout(() => map.invalidateSize({ pan: false }), 380); return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); }; }, [map]); return null; }
function Picker({ onPick }: { onPick: (lat: number, lng: number) => void }) { useMapEvents({ click: event => onPick(event.latlng.lat, event.latlng.lng) }); return null; }

/** Loaded only after the citizen opens the report-map panel. */
export default function ReportLocationMap({ point, onPick }: { point: [number, number]; onPick: (lat: number, lng: number) => void }) {
  return <div className="report-location-map"><MapContainer center={point} zoom={15} zoomControl={false}><TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><CircleMarker center={point} radius={11} pathOptions={{ color: '#0C3B2E', fillColor: '#FFBA00', fillOpacity: .92, weight: 3 }} /><Recenter point={point} /><InvalidateOnce /><Picker onPick={onPick} /></MapContainer><span>Tap map to move the pin</span></div>;
}
