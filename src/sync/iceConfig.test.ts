import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STUN_ICE_SERVERS,
  buildPeerIceServers,
  formatWebRtcTraversalHint,
  hasTurnRelayServer,
  parseIceServersJson,
} from './iceConfig';

describe('WebRTC ICE / TURN configuration', () => {
  it('falls back to default STUN pool when env is empty or malformed', () => {
    assert.equal(parseIceServersJson('').length, 0);
    assert.equal(parseIceServersJson('not-json').length, 0);
    const defaults = buildPeerIceServers(undefined);
    assert.equal(defaults.length, DEFAULT_STUN_ICE_SERVERS.length);
    assert.equal(hasTurnRelayServer(defaults), false);
  });

  it('parses valid TURN entries with credentials and prepends them ahead of STUN fallbacks', () => {
    const raw = JSON.stringify([
      {
        urls: ['turn:turn.example.com:3478?transport=udp', 'turns:turn.example.com:5349'],
        username: 'stage-user',
        credential: 'secret-token',
      },
      { urls: 'javascript:alert(1)' },
    ]);
    const custom = parseIceServersJson(raw);
    assert.equal(custom.length, 1);
    assert.equal(hasTurnRelayServer(custom), true);
    assert.equal(custom[0].username, 'stage-user');

    const combined = buildPeerIceServers(raw);
    assert.equal(combined.length, 1 + DEFAULT_STUN_ICE_SERVERS.length);
    assert.equal(hasTurnRelayServer(combined), true);
  });

  it('produces actionable traversal hint depending on whether TURN is configured', () => {
    assert.match(formatWebRtcTraversalHint(false), /VITE_ICE_SERVERS_JSON/i);
    assert.match(formatWebRtcTraversalHint(true), /firewall/i);
  });
});
