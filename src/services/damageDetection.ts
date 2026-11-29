import { ApiService } from '../api';
import type { DamageDetection } from '../data/mockComplaints';

const ROBOFLOW_URL = 'https://serverless.roboflow.com/sayantika-das/workflows/road-damage-detection-hsigz-2-rfdetr-small-t1-vroad-damage-detection-hsigz-2-rfdetr-small-t1-logic';
const ROAD_DAMAGE_KEYWORDS = ['pothole', 'crack', 'damage', 'rut', 'depression', 'road'];

type RawPrediction = { class?: string; class_name?: string; label?: string; confidence?: number };

function collectPredictions(node: unknown, found: RawPrediction[]): void {
  if (Array.isArray(node)) {
    node.forEach(item => collectPredictions(item, found));
    return;
  }
  if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    if (Array.isArray(record.predictions)) {
      for (const item of record.predictions) {
        if (item && typeof item === 'object' && ('class' in item || 'class_name' in item || 'label' in item)) {
          found.push(item as RawPrediction);
        }
      }
    }
    Object.values(record).forEach(value => collectPredictions(value, found));
  }
}

/** Mirror of the backend normalizer — one consistent shape regardless of source. */
export function normalizeDetection(payload: unknown): DamageDetection {
  const found: RawPrediction[] = [];
  collectPredictions(payload, found);
  const detections = found.map(item => ({
    label: String(item.class || item.class_name || item.label || 'Damage').trim().replace(/\b\w/g, char => char.toUpperCase()),
    confidence: Number.isFinite(Number(item.confidence)) ? Math.round(Number(item.confidence) * 10000) / 10000 : 0,
  })).sort((a, b) => b.confidence - a.confidence);
  const roadHits = detections.filter(entry => ROAD_DAMAGE_KEYWORDS.some(word => entry.label.toLowerCase().includes(word)));
  const detected = roadHits.length > 0;
  const primary = detected ? roadHits[0].label : '';
  return {
    detected,
    primary_label: primary,
    detections,
    summary: detected ? `${primary} detected (${Math.round(roadHits[0].confidence * 100)}% confidence)` : 'No road damage detected',
    checked_at: new Date().toISOString(),
  };
}

/**
 * Run road-damage detection on a captured photo.
 * Tries the Django proxy first; if the backend is offline, calls the Roboflow
 * serverless workflow directly from the browser. Never throws — returns null
 * when detection is unavailable so report submission is never blocked.
 */
export async function detectRoadDamage(photoDataUrl: string): Promise<DamageDetection | null> {
  if (!photoDataUrl) return null;
  try {
    const proxied = await ApiService.detectDamage(photoDataUrl);
    if (proxied) return proxied;
  } catch {
    // Backend unreachable — fall through to the direct workflow call.
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  try {
    const apiKey = import.meta.env.VITE_ROBOFLOW_API_KEY || '';
    if (!apiKey) return null;
    const base64 = photoDataUrl.includes(',') ? photoDataUrl.split(',')[1] : photoDataUrl;
    const response = await fetch(ROBOFLOW_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ api_key: apiKey, inputs: { image: { type: 'base64', value: base64 } }, use_cache: true }),
    });
    if (!response.ok) return null;
    return normalizeDetection(await response.json());
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}