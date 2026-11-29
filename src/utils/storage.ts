/** Quota-safe localStorage helpers. Large media never belongs in localStorage —
 * reports/media live in the backend store; only lightweight metadata is cached. */

const LEGACY_HEAVY_KEYS = ['civicsense_admin_reports_v1'];

/** Remove legacy caches that stored full base64 photos/audio (5MB quota crashes). */
export function pruneLegacyHeavyCache(): void {
  for (const key of LEGACY_HEAVY_KEYS) {
    try { localStorage.removeItem(key); } catch { /* Storage may be unavailable. */ }
  }
}

/** setItem that never throws QuotaExceededError: prunes heavy legacy payloads, then retries once. */
export function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    pruneLegacyHeavyCache();
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}