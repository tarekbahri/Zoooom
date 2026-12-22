export const DEFAULT_STUN_ICE_SERVERS: readonly RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

const VALID_ICE_URL_RE = /^(stun|stuns|turn|turns):[a-z0-9.-]+(:\d+)?(\?.*)?$/i;

function isValidIceUrl(url: unknown): url is string {
  return typeof url === 'string' && VALID_ICE_URL_RE.test(url.trim());
}

function sanitizeIceServer(raw: unknown): RTCIceServer | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  let urls: string | string[] | null = null;
  if (isValidIceUrl(obj.urls)) {
    urls = obj.urls.trim();
  } else if (Array.isArray(obj.urls)) {
    const clean = obj.urls.filter(isValidIceUrl).map((u) => u.trim());
    if (clean.length > 0) urls = clean;
  }
  if (!urls) return null;

  const entry: RTCIceServer = { urls };
  if (typeof obj.username === 'string' && obj.username.trim()) {
    entry.username = obj.username.trim();
  }
  if (typeof obj.credential === 'string' && obj.credential.trim()) {
    entry.credential = obj.credential.trim();
  }
  return entry;
}

export function parseIceServersJson(raw?: string | null): RTCIceServer[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { iceServers?: unknown }).iceServers)
        ? (parsed as { iceServers: unknown[] }).iceServers
        : [];
    const out: RTCIceServer[] = [];
    for (const item of list) {
      const clean = sanitizeIceServer(item);
      if (clean) out.push(clean);
    }
    return out;
  } catch {
    return [];
  }
}

export function hasTurnRelayServer(servers: readonly RTCIceServer[]): boolean {
  return servers.some((s) => {
    const list = Array.isArray(s.urls) ? s.urls : [s.urls];
    return list.some((u) => /^turns?:/i.test(u));
  });
}

export function buildPeerIceServers(rawEnv?: string | null): RTCIceServer[] {
  const custom = parseIceServersJson(rawEnv);
  if (custom.length === 0) {
    return DEFAULT_STUN_ICE_SERVERS.map((s) => ({ ...s }));
  }
  const seen = new Set<string>();
  const combined: RTCIceServer[] = [];
  for (const s of [...custom, ...DEFAULT_STUN_ICE_SERVERS]) {
    const key = Array.isArray(s.urls) ? s.urls.join(',') : s.urls;
    if (!seen.has(key)) {
      seen.add(key);
      combined.push({ ...s });
    }
  }
  return combined;
}

export function formatWebRtcTraversalHint(hasCustomTurn: boolean): string {
  return hasCustomTurn
    ? 'Strict firewall/NAT blocked direct peer connection even with relay configured.'
    : 'Direct peer link blocked by strict cellular/router NAT — use same Wi-Fi or configure a TURN relay in VITE_ICE_SERVERS_JSON.';
}
