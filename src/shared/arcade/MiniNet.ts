import { Network } from '@poki/netlib';
import type { ArcadeGameId } from './GameRegistry';

export interface MiniNetPeerInfo {
  id: string;
  name: string;
  game: ArcadeGameId | 'hub';
  score: number;
  alive: boolean;
  meta?: Record<string, number | string | boolean>;
  isSelf: boolean;
  lastSeen: number;
}

export interface MiniNetLogEntry {
  id: number;
  time: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

export interface MiniNetSnapshot {
  status: 'offline' | 'connecting' | 'ready' | 'error';
  transport: 'webrtc-p2p' | 'local-tab' | 'none';
  roomCode: string;
  isHost: boolean;
  localId: string;
  playerName: string;
  activeGame: ArcadeGameId | 'hub';
  peers: MiniNetPeerInfo[];
  logs: MiniNetLogEntry[];
  error: string | null;
}

export type MiniNetPacket =
  | {
      type: 'hello' | 'state';
      senderId: string;
      name: string;
      game: ArcadeGameId | 'hub';
      score: number;
      alive: boolean;
      meta?: Record<string, number | string | boolean>;
    }
  | { type: 'launch-game'; senderId: string; game: ArcadeGameId }
  | { type: 'leave'; senderId: string };

const MESH_APP_ID = 'mini-battle-3d-city';

function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export class MiniBattleNet {
  private network: Network | null = null;
  private bc: BroadcastChannel | null = null;
  private peers = new Map<string, MiniNetPeerInfo>();
  private logs: MiniNetLogEntry[] = [];
  private logSeq = 1;

  private status: MiniNetSnapshot['status'] = 'offline';
  private transport: MiniNetSnapshot['transport'] = 'none';
  private roomCode = '';
  private isHost = false;
  private localId = `p-${Math.random().toString(36).slice(2, 8)}`;
  private playerName = 'PLAYER-1';
  private activeGame: ArcadeGameId | 'hub' = 'hub';
  private localScore = 0;
  private localAlive = true;
  private localMeta: Record<string, number | string | boolean> = {};
  private error: string | null = null;

  private stateListeners = new Set<(snap: MiniNetSnapshot) => void>();
  private gameLaunchListeners = new Set<(game: ArcadeGameId) => void>();
  private heartbeatTimer: number | null = null;
  private cleanupTimer: number | null = null;

  constructor() {
    try {
      const saved = localStorage.getItem('miniBattle.driverName');
      if (saved) this.playerName = saved;
      else this.playerName = `PLAYER-${Math.floor(100 + Math.random() * 899)}`;
    } catch {
      this.playerName = 'PLAYER-1';
    }
    this.addLog('info', 'MiniBattle Net P2P Mesh ready. Host or join a room code to play together.');
  }

  subscribe(listener: (snap: MiniNetSnapshot) => void): () => void {
    this.stateListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  onLaunchGame(listener: (game: ArcadeGameId) => void): () => void {
    this.gameLaunchListeners.add(listener);
    return () => {
      this.gameLaunchListeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.stateListeners) {
      fn(snap);
    }
  }

  private addLog(level: MiniNetLogEntry['level'], message: string): void {
    this.logs = [...this.logs.slice(-24), { id: this.logSeq++, time: nowTime(), level, message }];
    this.emit();
  }

  setPlayerName(name: string): void {
    const clean = name.trim().toUpperCase().slice(0, 14) || 'PLAYER-1';
    this.playerName = clean;
    try {
      localStorage.setItem('miniBattle.driverName', clean);
    } catch {
      // ignore
    }
    const self = this.peers.get(this.localId);
    if (self) self.name = clean;
    this.broadcastState('reliable');
    this.emit();
  }

  updatePresence(opts: {
    game?: ArcadeGameId | 'hub';
    score?: number;
    alive?: boolean;
    meta?: Record<string, number | string | boolean>;
  }): void {
    if (opts.game !== undefined) this.activeGame = opts.game;
    if (opts.score !== undefined) this.localScore = opts.score;
    if (opts.alive !== undefined) this.localAlive = opts.alive;
    if (opts.meta !== undefined) this.localMeta = opts.meta;

    const self = this.peers.get(this.localId);
    if (self) {
      self.game = this.activeGame;
      self.score = this.localScore;
      self.alive = this.localAlive;
      self.meta = this.localMeta;
      self.lastSeen = Date.now();
    }
    if (this.status === 'ready') {
      this.broadcastState('unreliable');
    }
    this.emit();
  }

  hostPartyLaunch(game: ArcadeGameId): void {
    this.activeGame = game;
    this.broadcastPacket('reliable', { type: 'launch-game', senderId: this.localId, game });
  }

  hostRoom(): void {
    this.disconnect(true);
    this.status = 'connecting';
    this.isHost = true;
    this.error = null;
    const fallbackCode = Math.random().toString(36).slice(2, 6).toUpperCase();
    this.roomCode = fallbackCode;
    this.upsertSelf();
    this.startLocalChannel(fallbackCode);
    this.addLog('info', 'Opening MiniBattle Net P2P lobby...');

    try {
      const net = new Network(MESH_APP_ID);
      this.network = net;

      net.on('ready', async () => {
        if (this.network !== net) return;
        try {
          const code = await net.create({ public: true, maxPlayers: 8 });
          if (this.network !== net) return;
          const cleanCode = String(code).toUpperCase();
          this.roomCode = cleanCode;
          this.status = 'ready';
          this.transport = 'webrtc-p2p';
          this.startLocalChannel(cleanCode);
          this.startLoops();
          this.addLog('success', `WebRTC P2P room live! Share code: ${cleanCode}`);
          this.emit();
        } catch {
          this.status = 'ready';
          this.transport = 'local-tab';
          this.startLoops();
          this.addLog('warn', `Local-tab mesh active. Room code: ${fallbackCode}`);
        }
      });

      this.wireNetworkEvents(net);
    } catch {
      this.status = 'ready';
      this.transport = 'local-tab';
      this.startLoops();
      this.addLog('warn', `Local-tab mesh active. Room code: ${fallbackCode}`);
    }
  }

  joinRoom(codeInput: string): void {
    const clean = codeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (clean.length < 3) {
      this.error = 'Enter a valid room code.';
      this.emit();
      return;
    }

    this.disconnect(true);
    this.status = 'connecting';
    this.isHost = false;
    this.roomCode = clean;
    this.error = null;
    this.upsertSelf();
    this.startLocalChannel(clean);
    this.addLog('info', `Joining room ${clean}...`);

    try {
      const net = new Network(MESH_APP_ID);
      this.network = net;

      net.on('ready', async () => {
        if (this.network !== net) return;
        try {
          await net.join(clean);
          if (this.network !== net) return;
          this.status = 'ready';
          this.transport = 'webrtc-p2p';
          this.startLoops();
          this.addLog('success', `Connected to P2P room ${clean}.`);
          this.emit();
        } catch {
          this.status = 'ready';
          this.transport = 'local-tab';
          this.startLoops();
          this.addLog('warn', `Connected via local tab mesh to ${clean}.`);
        }
      });

      this.wireNetworkEvents(net);
    } catch {
      this.status = 'ready';
      this.transport = 'local-tab';
      this.startLoops();
      this.addLog('warn', `Connected via local tab mesh to ${clean}.`);
    }
  }

  private wireNetworkEvents(net: Network): void {
    net.on('connected', (peer: { id: string }) => {
      if (this.network !== net) return;
      this.addLog('success', `Player connected via WebRTC (${peer.id.slice(0, 6)})`);
      const pkt: MiniNetPacket = {
        type: 'hello',
        senderId: this.localId,
        name: this.playerName,
        game: this.activeGame,
        score: this.localScore,
        alive: this.localAlive,
        meta: this.localMeta,
      };
      try {
        net.send('reliable', peer.id, JSON.stringify(pkt));
      } catch {
        // ignore
      }
    });

    net.on('disconnected', (peer: { id: string }) => {
      if (this.network !== net) return;
      this.peers.delete(peer.id);
      this.addLog('warn', `Player disconnected (${peer.id.slice(0, 6)})`);
      this.emit();
    });

    net.on('message', (peer: { id: string }, _channel: string, raw: string | Blob | ArrayBuffer | ArrayBufferView) => {
      if (this.network !== net) return;
      if (typeof raw === 'string') {
        try {
          const data = JSON.parse(raw) as MiniNetPacket;
          if (data && typeof data === 'object' && 'type' in data) {
            this.handlePacket(data, peer.id);
          }
        } catch {
          // ignore
        }
      }
    });

    net.on('signalingerror', (err) => {
      if (this.network !== net) return;
      this.transport = 'local-tab';
      this.status = 'ready';
      this.startLoops();
      this.addLog('warn', `Switched to local-tab mesh (${err.message || 'offline'})`);
    });
  }

  private startLocalChannel(code: string): void {
    try {
      this.bc?.close();
    } catch {
      // ignore
    }
    this.bc = null;
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`minibattle-net-room-${code}`);
        this.bc.onmessage = (ev) => {
          if (ev.data && typeof ev.data === 'object' && 'type' in ev.data) {
            const pkt = ev.data as MiniNetPacket;
            if (pkt.senderId !== this.localId) {
              this.handlePacket(pkt, pkt.senderId);
            }
          }
        };
      } catch {
        // ignore
      }
    }
  }

  private handlePacket(pkt: MiniNetPacket, fallbackId: string): void {
    const id = pkt.senderId || fallbackId;
    if (id === this.localId) return;

    if (pkt.type === 'hello' || pkt.type === 'state') {
      const existed = this.peers.has(id);
      this.peers.set(id, {
        id,
        name: pkt.name,
        game: pkt.game,
        score: pkt.score,
        alive: pkt.alive,
        meta: pkt.meta,
        isSelf: false,
        lastSeen: Date.now(),
      });
      if (!existed && pkt.type === 'hello') {
        this.addLog('success', `${pkt.name} joined the party!`);
      }
      this.emit();
    } else if (pkt.type === 'launch-game') {
      this.addLog('info', `Host launched ${pkt.game}!`);
      for (const fn of this.gameLaunchListeners) {
        fn(pkt.game);
      }
    } else if (pkt.type === 'leave') {
      this.peers.delete(id);
      this.emit();
    }
  }

  private upsertSelf(): void {
    this.peers.set(this.localId, {
      id: this.localId,
      name: this.playerName,
      game: this.activeGame,
      score: this.localScore,
      alive: this.localAlive,
      meta: this.localMeta,
      isSelf: true,
      lastSeen: Date.now(),
    });
  }

  private broadcastState(channel: 'reliable' | 'unreliable'): void {
    this.broadcastPacket(channel, {
      type: 'state',
      senderId: this.localId,
      name: this.playerName,
      game: this.activeGame,
      score: this.localScore,
      alive: this.localAlive,
      meta: this.localMeta,
    });
  }

  private broadcastPacket(channel: 'reliable' | 'unreliable', pkt: MiniNetPacket): void {
    try {
      this.network?.broadcast(channel, JSON.stringify(pkt));
    } catch {
      // ignore
    }
    try {
      this.bc?.postMessage(pkt);
    } catch {
      // ignore
    }
  }

  private startLoops(): void {
    if (this.heartbeatTimer) window.clearInterval(this.heartbeatTimer);
    if (this.cleanupTimer) window.clearInterval(this.cleanupTimer);

    this.broadcastPacket('reliable', {
      type: 'hello',
      senderId: this.localId,
      name: this.playerName,
      game: this.activeGame,
      score: this.localScore,
      alive: this.localAlive,
      meta: this.localMeta,
    });

    this.heartbeatTimer = window.setInterval(() => {
      this.broadcastState('unreliable');
    }, 350);

    this.cleanupTimer = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, p] of this.peers) {
        if (!p.isSelf && now - p.lastSeen > 7000) {
          this.peers.delete(id);
          changed = true;
        }
      }
      if (changed) this.emit();
    }, 2000);
  }

  disconnect(silent = false): void {
    if (this.status !== 'offline') {
      this.broadcastPacket('reliable', { type: 'leave', senderId: this.localId });
    }
    if (this.heartbeatTimer) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.cleanupTimer) {
      window.clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    try {
      this.network?.close?.();
    } catch {
      // ignore
    }
    this.network = null;
    try {
      this.bc?.close();
    } catch {
      // ignore
    }
    this.bc = null;
    this.peers.clear();
    this.status = 'offline';
    this.transport = 'none';
    this.roomCode = '';
    this.isHost = false;
    this.error = null;
    if (!silent) {
      this.addLog('info', 'Left multiplayer room.');
    }
  }

  getSnapshot(): MiniNetSnapshot {
    return {
      status: this.status,
      transport: this.transport,
      roomCode: this.roomCode,
      isHost: this.isHost,
      localId: this.localId,
      playerName: this.playerName,
      activeGame: this.activeGame,
      peers: Array.from(this.peers.values()),
      logs: this.logs,
      error: this.error,
    };
  }
}

export const sharedMiniNet = new MiniBattleNet();
