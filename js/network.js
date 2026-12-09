/**
 * Kết nối Peer-to-Peer (WebRTC) qua PeerJS để chơi Online trực tiếp trên GitHub Pages
 */
export class P2PNetwork {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.roomCode = null;
    this.connections = new Map(); // peerId -> DataConnection (dùng cho Host)
    this.hostConn = null; // DataConnection tới Host (dùng cho Client)
    this.myPeerId = null;

    this.onLobbyUpdate = null;
    this.onStateSync = null;
    this.onClientAction = null;
    this.onClientJoin = null;
    this.onClientLeave = null;
    this.onError = null;
    this.onConnectedToHost = null;
  }

  _generateCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  createRoom() {
    return new Promise((resolve, reject) => {
      this.disconnect();
      this.isHost = true;
      this.roomCode = this._generateCode();
      const peerId = `skyrisk-${this.roomCode}`;

      if (!window.Peer) {
        reject(new Error('Không tải được thư viện PeerJS.'));
        return;
      }

      this.peer = new window.Peer(peerId);

      this.peer.on('open', (id) => {
        this.myPeerId = id;
        resolve(this.roomCode);
      });

      this.peer.on('connection', (conn) => {
        conn.on('data', (msg) => {
          if (msg.type === 'JOIN' && this.onClientJoin) {
            this.connections.set(conn.peer, conn);
            this.onClientJoin(conn.peer, msg.name);
          } else if (msg.type === 'PLAYER_ACTION' && this.onClientAction) {
            this.onClientAction(conn.peer, msg.action);
          }
        });

        conn.on('close', () => {
          this.connections.delete(conn.peer);
          if (this.onClientLeave) this.onClientLeave(conn.peer);
        });
      });

      this.peer.on('error', (err) => {
        if (this.onError) this.onError(err.message || 'Lỗi kết nối P2P');
        reject(err);
      });
    });
  }

  joinRoom(roomCode, playerName) {
    return new Promise((resolve, reject) => {
      this.disconnect();
      this.isHost = false;
      this.roomCode = roomCode.trim().toUpperCase();
      const hostPeerId = `skyrisk-${this.roomCode}`;

      if (!window.Peer) {
        reject(new Error('Không tải được thư viện PeerJS.'));
        return;
      }

      this.peer = new window.Peer();

      this.peer.on('open', (id) => {
        this.myPeerId = id;
        const conn = this.peer.connect(hostPeerId, { reliable: true });
        this.hostConn = conn;

        conn.on('open', () => {
          conn.send({ type: 'JOIN', name: playerName });
          if (this.onConnectedToHost) this.onConnectedToHost(id);
          resolve(id);
        });

        conn.on('data', (msg) => {
          if (msg.type === 'LOBBY_UPDATE' && this.onLobbyUpdate) {
            this.onLobbyUpdate(msg.slots);
          } else if (msg.type === 'STATE_SYNC' && this.onStateSync) {
            this.onStateSync(msg.state, msg.event);
          }
        });

        conn.on('close', () => {
          if (this.onError) this.onError('Mất kết nối với chủ phòng.');
        });

        conn.on('error', (err) => {
          reject(err);
        });
      });

      this.peer.on('error', (err) => {
        if (this.onError) this.onError(err.message || 'Không tìm thấy phòng.');
        reject(err);
      });
    });
  }

  broadcastLobby(slots) {
    if (!this.isHost) return;
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send({ type: 'LOBBY_UPDATE', slots });
    }
  }

  broadcastState(state, event = null) {
    if (!this.isHost) return;
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send({ type: 'STATE_SYNC', state, event });
    }
  }

  sendActionToHost(action) {
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'PLAYER_ACTION', action });
    }
  }

  disconnect() {
    for (const conn of this.connections.values()) {
      try { conn.close(); } catch {}
    }
    this.connections.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.isHost = false;
    this.roomCode = null;
  }
}
