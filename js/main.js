import { PLAYER_COLORS, CONTINENTS, TERRITORIES, GATE_BRIDGES, MAPS, ACTIVE_MAP_ID, setActiveMap, loadMapGeo } from './mapData.js';
import { IslandScene3D, UnitShowcase3D } from './scene3d.js';
import {
  createInitialGameState,
  applyGameAction,
  getTerritoryMeta,
  getConnectedOwnedTerritories,
  getTradeBonus,
  isValidCardSet,
  conquestChance,
} from './gameEngine.js';

// Small coloured badge with the chance to take a territory if the attack is pushed to the end
function oddsBadge(atkTroops, defTroops) {
  const pct = Math.round(conquestChance(atkTroops, defTroops) * 100);
  const tone = pct >= 65 ? 'good' : pct >= 35 ? 'mid' : 'bad';
  return `<span class="odds-badge ${tone}" title="Tỉ lệ chiếm được nếu đánh tới cùng">${pct}%</span>`;
}
import { computeNextBotAction, BOT_LEVELS } from './ai.js';
import { P2PNetwork } from './network.js';
import { soundFX } from './sound.js';

const BOT_NAMES = ['Bot Hải Tặc', 'Bot Bão Tố', 'Bot Băng Giá', 'Bot Hỏa Long', 'Bot Thiên Sứ'];

// Trạng thái ứng dụng
let gameState = null;
let mode = 'solo'; // 'solo' | 'passplay' | 'online_host' | 'online_client'
let myPeerId = null;
let selectedTerritoryId = null;
let placeAmount = 1; // troops queued for the selected territory in REINFORCE
let lastHighlighted = new Set(); // valid targets, also drawn on the 2D map
let targetTerritoryId = null;
let selectedDiceCount = 3;
let selectedCardIndices = new Set();
let botTimer = null;
let turnTimerInterval = null;
let turnTimeLeft = 45;
let botSpeedMode = '1x'; // '1x' (1800ms) | '2x' (900ms) | 'pause'
let clashHideTimer = null;
let battleBusyUntil = 0; // đang diễn trận giao tranh tới thời điểm này (performance.now ms)
const battleBusy = () => performance.now() < battleBusyUntil;
// Nhật ký trận: giữ bản cũ cho tới khi xúc xắc lăn & so xong, tránh lộ kết quả trước
let logHoldUntil = 0;
let lastShownLogs = [];
let activeBotActionArrow = null; // { fromId, toId, kind }
let hostSlots = [];

const net = new P2PNetwork();

// Khởi tạo 3D Scene ngay ở nền
const scene3d = new IslandScene3D(
  document.getElementById('canvas-container'),
  document.getElementById('labels-layer'),
  onTerritoryClicked
);
// Gỡ lỗi: mở index.html?debug để truy cập scene3d từ console
if (new URLSearchParams(location.search).has('debug')) {
  window.__scene3d = scene3d;
  window.__game = { state: () => gameState, act: (a) => dispatchAction(a), busy: () => battleBusy() };
}

// Preview state đẹp mắt khi ở ngoài sảnh
scene3d.syncState(
  createInitialGameState([
    { id: 'p0', name: 'Đỏ', colorIndex: 0, isBot: true },
    { id: 'p1', name: 'Xanh', colorIndex: 1, isBot: true },
    { id: 'p2', name: 'Vàng', colorIndex: 2, isBot: true },
    { id: 'p3', name: 'Lục', colorIndex: 3, isBot: true },
  ])
);

// ================== DOM ELEMENTS ==================
const lobbyOverlay = document.getElementById('lobby-overlay');
const gameHud = document.getElementById('game-hud');

// Tabs
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// Load a map's geography if needed, then make it the active board
let mapRequest = 0;
async function switchMap(mapId) {
  const ticket = ++mapRequest;
  await loadMapGeo(mapId);
  if (ticket !== mapRequest) return false; // a newer choice came in while loading
  setActiveMap(mapId);
  scene3d.rebuildMap();
  return true;
}

// Đổi bản đồ xem trước ngay ngoài sảnh khi chọn dropdown
async function previewMapChoice(mapId) {
  if (!(await switchMap(mapId))) return;
  scene3d.syncState(
    createInitialGameState([
      { id: 'p0', name: 'Đỏ', colorIndex: 0, isBot: true },
      { id: 'p1', name: 'Xanh', colorIndex: 1, isBot: true },
      { id: 'p2', name: 'Vàng', colorIndex: 2, isBot: true },
      { id: 'p3', name: 'Lục', colorIndex: 3, isBot: true },
    ])
  );
}

const soloMapSelect = document.getElementById('solo-map-select');
const hostMapSelect = document.getElementById('host-map-select');
soloMapSelect.addEventListener('change', () => {
  hostMapSelect.value = soloMapSelect.value;
  previewMapChoice(soloMapSelect.value);
});
hostMapSelect.addEventListener('change', () => {
  soloMapSelect.value = hostMapSelect.value;
  previewMapChoice(hostMapSelect.value);
});

// Solo mode toggle
const soloModeSelect = document.getElementById('solo-mode-select');
const soloHumanRow = document.getElementById('solo-human-count-row');
soloModeSelect.addEventListener('change', () => {
  soloHumanRow.classList.toggle('hidden', soloModeSelect.value !== 'passplay');
});

document.getElementById('btn-start-solo').addEventListener('click', async () => {
  soundFX.playClick();
  const totalCount = parseInt(document.getElementById('solo-player-count').value, 10);
  const baseName = document.getElementById('solo-player-name').value.trim() || 'Chỉ Huy 1';
  const isPassPlay = soloModeSelect.value === 'passplay';
  const humanCount = isPassPlay
    ? Math.min(totalCount, parseInt(document.getElementById('solo-human-count').value, 10))
    : 1;

  mode = isPassPlay ? 'passplay' : 'solo';
  const configs = [];
  for (let i = 0; i < totalCount; i++) {
    const isHuman = i < humanCount;
    configs.push({
      id: `p_${i}`,
      name: isHuman ? (i === 0 ? baseName : `Người Chơi ${i + 1}`) : BOT_NAMES[i % BOT_NAMES.length],
      colorIndex: i,
      isBot: !isHuman,
      peerId: null,
    });
  }
  const mapId = soloMapSelect.value || 'sky';
  await switchMap(mapId);
  cardModeChoice = document.getElementById('solo-card-mode').value;
  startNewGame(withBotLevel(configs, document.getElementById('solo-bot-level').value));
});

// Apply the lobby's bot difficulty to every bot slot; remembered for next time
function withBotLevel(configs, level) {
  localStorage.setItem('skyrisk.botLevel', level);
  return configs.map((c) => (c.isBot ? { ...c, botLevel: level } : c));
}
let cardModeChoice = 'escalating';
for (const id of ['solo-card-mode', 'host-card-mode']) {
  const sel = document.getElementById(id);
  sel.value = localStorage.getItem('skyrisk.cardMode') || 'escalating';
  sel.addEventListener('change', () => {
    localStorage.setItem('skyrisk.cardMode', sel.value);
    for (const other of ['solo-card-mode', 'host-card-mode']) document.getElementById(other).value = sel.value;
  });
}
for (const id of ['solo-bot-level', 'host-bot-level']) {
  const sel = document.getElementById(id);
  sel.value = localStorage.getItem('skyrisk.botLevel') || 'normal';
  sel.addEventListener('change', () => {
    for (const other of ['solo-bot-level', 'host-bot-level']) document.getElementById(other).value = sel.value;
  });
}

// ================== ONLINE HOST ==================
function renderSlotsList(containerId, slots, canRemove) {
  const el = document.getElementById(containerId);
  el.innerHTML = '';
  slots.forEach((s, idx) => {
    const color = PLAYER_COLORS[s.colorIndex % PLAYER_COLORS.length];
    const row = document.createElement('div');
    row.className = 'slot-item';
    row.innerHTML = `
      <div class="slot-left">
        <span class="color-dot" style="background:${color.hex}"></span>
        <strong>${s.name}</strong>
        <span class="slot-tag">${s.isBot ? '🤖 Bot AI' : s.isHost ? '👑 Chủ phòng' : '👤 Online'}</span>
      </div>
      ${canRemove && idx > 0 ? `<button class="btn-ghost btn-sm" data-remove="${idx}">✕</button>` : ''}
    `;
    el.appendChild(row);
  });

  if (canRemove) {
    el.querySelectorAll('[data-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.dataset.remove, 10);
        hostSlots.splice(i, 1);
        hostSlots.forEach((s, idx) => (s.colorIndex = idx));
        renderSlotsList('host-slots-list', hostSlots, true);
        net.broadcastLobby(hostSlots);
      });
    });
  }
}

document.getElementById('btn-create-room').addEventListener('click', async () => {
  soundFX.playClick();
  const hostName = document.getElementById('host-player-name').value.trim() || 'Chủ Phòng';
  const btn = document.getElementById('btn-create-room');
  btn.disabled = true;
  btn.textContent = 'Đang tạo phòng...';

  try {
    const code = await net.createRoom();
    mode = 'online_host';
    myPeerId = net.myPeerId;
    hostSlots = [
      { id: 'host', name: hostName, colorIndex: 0, isBot: false, isHost: true, peerId: myPeerId },
      { id: 'bot_1', name: BOT_NAMES[0], colorIndex: 1, isBot: true, isHost: false, peerId: null },
    ];
    document.getElementById('display-room-code').textContent = code;
    document.getElementById('host-setup-step').classList.add('hidden');
    document.getElementById('host-room-step').classList.remove('hidden');
    renderSlotsList('host-slots-list', hostSlots, true);
  } catch (err) {
    alert('Không thể tạo phòng P2P: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Tạo Mã Phòng P2P';
  }
});

document.getElementById('btn-copy-link').addEventListener('click', () => {
  const url = `${window.location.origin}${window.location.pathname}?room=${net.roomCode}`;
  navigator.clipboard?.writeText(url);
  const btn = document.getElementById('btn-copy-link');
  btn.textContent = 'Đã sao chép!';
  setTimeout(() => (btn.textContent = 'Sao chép Link mời'), 1800);
});

document.getElementById('btn-add-bot-slot').addEventListener('click', () => {
  if (hostSlots.length >= 6) return alert('Tối đa 6 phe!');
  const idx = hostSlots.length;
  hostSlots.push({
    id: `bot_${Date.now()}`,
    name: BOT_NAMES[idx % BOT_NAMES.length],
    colorIndex: idx,
    isBot: true,
    isHost: false,
    peerId: null,
  });
  renderSlotsList('host-slots-list', hostSlots, true);
  net.broadcastLobby(hostSlots);
});

document.getElementById('btn-cancel-host').addEventListener('click', () => {
  net.disconnect();
  document.getElementById('host-room-step').classList.add('hidden');
  document.getElementById('host-setup-step').classList.remove('hidden');
});

document.getElementById('btn-start-online').addEventListener('click', async () => {
  if (hostSlots.length < 2) return alert('Cần ít nhất 2 phe để bắt đầu!');
  soundFX.playTurn();
  const mapId = hostMapSelect.value || 'sky';
  await switchMap(mapId);
  cardModeChoice = document.getElementById('host-card-mode').value;
  startNewGame(withBotLevel(hostSlots, document.getElementById('host-bot-level').value));
  net.broadcastState(gameState, null);
});

// ================== ONLINE CLIENT ==================
document.getElementById('btn-join-room').addEventListener('click', async () => {
  const name = document.getElementById('join-player-name').value.trim() || 'Người Chơi';
  const code = document.getElementById('join-room-code').value.trim().toUpperCase();
  const statusEl = document.getElementById('join-status');
  if (!code) {
    statusEl.textContent = 'Vui lòng nhập mã phòng.';
    return;
  }
  statusEl.textContent = 'Đang kết nối tới chủ phòng...';

  try {
    myPeerId = await net.joinRoom(code, name);
    mode = 'online_client';
    statusEl.textContent = `Đã vào phòng ${code}!`;
    document.getElementById('client-waiting-box').classList.remove('hidden');
  } catch (err) {
    statusEl.textContent = 'Không thể kết nối: ' + (err.message || 'Kiểm tra lại mã phòng.');
  }
});

// Network callbacks
net.onClientJoin = (peerId, name) => {
  if (hostSlots.length >= 6) {
    // Thay thế 1 Bot nếu phòng đầy
    const botIdx = hostSlots.findIndex((s) => s.isBot);
    if (botIdx !== -1) {
      hostSlots[botIdx] = {
        id: peerId,
        name: name || `Người Chơi`,
        colorIndex: botIdx,
        isBot: false,
        isHost: false,
        peerId,
      };
    }
  } else {
    hostSlots.push({
      id: peerId,
      name: name || `Người Chơi`,
      colorIndex: hostSlots.length,
      isBot: false,
      isHost: false,
      peerId,
    });
  }
  renderSlotsList('host-slots-list', hostSlots, true);
  net.broadcastLobby(hostSlots);
};

net.onClientLeave = (peerId) => {
  if (!gameState) {
    hostSlots = hostSlots.filter((s) => s.peerId !== peerId);
    hostSlots.forEach((s, i) => (s.colorIndex = i));
    renderSlotsList('host-slots-list', hostSlots, true);
    net.broadcastLobby(hostSlots);
  }
};

net.onLobbyUpdate = (slots) => {
  renderSlotsList('client-slots-list', slots, false);
};

net.onClientAction = (peerId, action) => {
  if (!gameState || mode !== 'online_host') return;
  const currPlayer = gameState.players[gameState.currentPlayerIndex];
  if (currPlayer.peerId !== peerId) return;
  executeAndBroadcast(gameState.currentPlayerIndex, action);
};

// State syncs are applied in order, even when the first one has to download its map
let syncChain = Promise.resolve();
net.onStateSync = (newState, event) => {
  syncChain = syncChain.then(() => applyStateSync(newState, event));
};
async function applyStateSync(newState, event) {
  if (newState.mapId && newState.mapId !== ACTIVE_MAP_ID) await switchMap(newState.mapId);
  gameState = newState;
  lobbyOverlay.classList.remove('active');
  gameHud.classList.remove('hidden');
  handleGameEvent(event);
  refreshUI();
}

net.onError = (msg) => {
  console.warn('P2P:', msg);
};

// Tự động điền mã phòng nếu mở qua link ?room=XXXX
const urlParams = new URLSearchParams(window.location.search);
const roomParam = urlParams.get('room');
if (roomParam) {
  document.querySelector('[data-tab="join"]').click();
  document.getElementById('join-room-code').value = roomParam.toUpperCase();
}

// ================== GAME FLOW ==================
// ---------- Save / resume (offline modes only) ----------
const SAVE_KEY = 'skyrisk.save.v1';

function saveGame() {
  if (!gameState || (mode !== 'solo' && mode !== 'passplay')) return;
  try {
    if (gameState.phase === 'GAME_OVER') localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, JSON.stringify({ mode, savedAt: Date.now(), state: gameState }));
  } catch {
    // storage full or blocked: playing on without a save is fine
  }
}

function readSave() {
  try {
    const save = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    return save && MAPS[save.state?.mapId] ? save : null;
  } catch {
    return null;
  }
}

function updateResumeButton() {
  const btn = document.getElementById('btn-resume-game');
  const save = readSave();
  btn.classList.toggle('hidden', !save);
  if (!save) return;
  const when = new Date(save.savedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  btn.textContent = `▶ Tiếp tục ván đã lưu · ${MAPS[save.state.mapId].name.split('(')[0].trim()} · Lượt ${save.state.turn} · ${when}`;
}

document.getElementById('btn-resume-game').addEventListener('click', async () => {
  const save = readSave();
  if (!save) return updateResumeButton();
  soundFX.playClick();
  mode = save.mode;
  await switchMap(save.state.mapId);
  enterGame(save.state);
});
updateResumeButton();

function startNewGame(playerConfigs) {
  enterGame(createInitialGameState(playerConfigs, { cardMode: cardModeChoice }));
}

function enterGame(state) {
  clearTimeout(botTimer);
  gameState = state;
  saveGame();
  selectedTerritoryId = null;
  targetTerritoryId = null;
  selectedCardIndices.clear();

  lobbyOverlay.classList.remove('active');
  gameHud.classList.remove('hidden');
  resetTurnTimer();
  refreshUI();
  scheduleBotIfNeeded();
}

function resetTurnTimer() {
  clearInterval(turnTimerInterval);
  turnTimeLeft = 45;
  updateTimerBadge();
  turnTimerInterval = setInterval(() => {
    if (!gameState || gameState.phase === 'GAME_OVER') {
      clearInterval(turnTimerInterval);
      return;
    }
    if (botSpeedMode === 'pause' || !timerActive()) return;
    turnTimeLeft = Math.max(0, turnTimeLeft - 1);
    updateTimerBadge();

    // Hết giờ ở lượt người thật: tự động chuyển pha/kết thúc lượt
    if (turnTimeLeft === 0 && isMyTurn() && !gameState.pendingConquest) {
      if (gameState.phase === 'REINFORCE' && gameState.reinforcementsLeft > 0) {
        const owned = TERRITORIES.find((t) => gameState.territories[t.id].owner === gameState.currentPlayerIndex);
        if (owned) dispatchAction({ type: 'PLACE_TROOPS', territoryId: owned.id, amount: gameState.reinforcementsLeft });
      } else {
        selectedTerritoryId = null;
        targetTerritoryId = null;
        dispatchAction({ type: 'END_PHASE' });
      }
      turnTimeLeft = 45;
    }
  }, 1000);
}

// The turn clock only matters when humans wait on each other; vs bots it never runs
function timerActive() {
  return !!gameState && gameState.players.filter((p) => !p.isBot).length > 1;
}

function updateTimerBadge() {
  const el = document.getElementById('turn-timer-badge');
  if (!el) return;
  el.classList.toggle('hidden', !timerActive());
  el.textContent = `⏱️ ${turnTimeLeft}s`;
}

function isMyTurn() {
  if (!gameState || gameState.phase === 'GAME_OVER') return false;
  const curr = gameState.players[gameState.currentPlayerIndex];
  if (curr.isBot) return false;
  if (mode === 'solo' || mode === 'passplay') return true;
  if (mode === 'online_host') return curr.peerId === myPeerId;
  if (mode === 'online_client') return curr.peerId === myPeerId;
  return false;
}

function dispatchAction(action) {
  if (!isMyTurn()) return;
  if (mode === 'online_client') {
    net.sendActionToHost(action);
  } else {
    executeAndBroadcast(gameState.currentPlayerIndex, action);
  }
}

function executeAndBroadcast(playerIndex, action) {
  const res = applyGameAction(gameState, playerIndex, action);
  if (!res.ok) {
    if (res.error) showToast(res.error);
    return;
  }
  if (mode === 'online_host') {
    net.broadcastState(gameState, res.event || null);
  }
  handleGameEvent(res.event || null);
  refreshUI();
  saveGame();
  scheduleBotIfNeeded();
}

function scheduleBotIfNeeded() {
  clearTimeout(botTimer);
  if (!gameState || gameState.phase === 'GAME_OVER') return;
  if (mode === 'online_client') return;
  if (botSpeedMode === 'pause') return;

  const curr = gameState.players[gameState.currentPlayerIndex];
  if (!curr.isBot) return;

  // Chờ trận giao tranh đang diễn kết thúc rồi bot mới đi nước tiếp
  const base = botSpeedMode === '2x' ? 900 : 1850;
  const delay = Math.max(base, battleBusyUntil - performance.now() + 350);
  botTimer = setTimeout(() => {
    if (botSpeedMode === 'pause') return;
    const action = computeNextBotAction(gameState, gameState.currentPlayerIndex);
    if (action) {
      executeAndBroadcast(gameState.currentPlayerIndex, action);
    }
  }, delay);
}

let clashRevealTimer = null;
function showClashBanner({ kind, leftTitle, rightTitle, diceText, resultText, dice, holdMs = 2400, revealMs = 0 }) {
  const banner = document.getElementById('clash-banner');
  const card = document.getElementById('clash-card-inner');
  card.className = `clash-card ${kind === 'fortify' ? 'fortify-slam' : ''}`;
  document.getElementById('clash-type-tag').textContent =
    kind === 'fortify' ? '🛡️ ĐIỀU QUÂN CHIẾN THUẬT' : '🔥 GIAO TRANH ĐẪM MÁU';
  document.getElementById('clash-left').textContent = leftTitle;
  document.getElementById('clash-right').textContent = rightTitle;
  document.getElementById('clash-vs-icon').textContent = kind === 'fortify' ? '🛡️➔' : '⚔️';
  const strip = document.getElementById('clash-dice-strip');
  strip.textContent = diceText || '';
  if (dice) animateBannerDice(strip, dice, holdMs);
  // Dòng kết quả chỉ hiện khi xúc xắc đã lăn và so xong
  const resultEl = document.getElementById('clash-result-line');
  clearTimeout(clashRevealTimer);
  resultEl.textContent = resultText;
  resultEl.classList.remove('revealed');
  if (revealMs > 0) {
    resultEl.classList.add('pending');
    clashRevealTimer = setTimeout(() => {
      resultEl.classList.remove('pending');
      void resultEl.offsetWidth;
      resultEl.classList.add('revealed');
    }, revealMs);
  } else {
    resultEl.classList.remove('pending');
  }

  // Trigger lại animation đập thẻ bài
  banner.classList.add('hidden');
  void banner.offsetWidth;
  banner.classList.remove('hidden');

  clearTimeout(clashHideTimer);
  clashHideTimer = setTimeout(() => {
    banner.classList.add('hidden');
  }, Math.max(2400, holdMs, revealMs + 2600)); // result line stays readable for at least ~2.5s
}

// Xúc xắc trên thẻ giao tranh: nhảy số ~0.9s rồi dừng đúng kết quả, sau đó tô thắng/thua từng cặp
let bannerDiceTimer = null;
function animateBannerDice(strip, { atkRolls, defRolls }, holdMs) {
  clearInterval(bannerDiceTimer);
  const k = holdMs > 0 ? Math.min(1, holdMs / 6100) : 1;
  const face = (side, i) => `<span class="mini-die ${side}" data-side="${side}" data-i="${i}">?</span>`;
  strip.innerHTML =
    atkRolls.map((_, i) => face('atk', i)).join('') + '<span class="mini-vs">VS</span>' + defRolls.map((_, i) => face('def', i)).join('');
  const els = [...strip.querySelectorAll('.mini-die')];
  const t0 = performance.now();
  bannerDiceTimer = setInterval(() => {
    const t = performance.now() - t0;
    if (t < 900 * k) {
      els.forEach((el) => (el.textContent = 1 + Math.floor(Math.random() * 6)));
      return;
    }
    clearInterval(bannerDiceTimer);
    els.forEach((el) => {
      const rolls = el.dataset.side === 'atk' ? atkRolls : defRolls;
      el.textContent = rolls[+el.dataset.i];
      el.classList.add('landed');
    });
    const pairs = Math.min(atkRolls.length, defRolls.length);
    for (let i = 0; i < pairs; i++) {
      setTimeout(() => {
        const atkWin = atkRolls[i] > defRolls[i];
        strip.querySelector(`[data-side="atk"][data-i="${i}"]`)?.classList.add(atkWin ? 'win' : 'lose');
        strip.querySelector(`[data-side="def"][data-i="${i}"]`)?.classList.add(atkWin ? 'lose' : 'win');
      }, (250 + i * 400) * k);
    }
  }, 70);
}

function handleGameEvent(event) {
  if (!event) return;
  const curr = gameState.players[gameState.currentPlayerIndex];

  if (event.type === 'PLACE') {
    soundFX.playPlace();
    activeBotActionArrow = null;
    scene3d.showTroopGainPopup(event.territoryId, event.amount || 1);
    scene3d.spotlightAction(event.territoryId, 0x4ade80, false, true, 1.9);
    flashMapFx([event.territoryId], 'place', 1800);
  } else if (event.type === 'TURN_CHANGE') {
    soundFX.playTurn();
    selectedTerritoryId = null;
    targetTerritoryId = null;
    activeBotActionArrow = null;
    resetTurnTimer();
  } else if (event.type === 'FORTIFY_RESULT') {
    soundFX.playMarching();
    selectedTerritoryId = null;
    targetTerritoryId = null;
    activeBotActionArrow = { fromId: event.fromId, toId: event.toId, kind: 'fortify' };
    const mover = gameState.players[gameState.territories[event.toId]?.owner ?? gameState.currentPlayerIndex];
    const moverColor = PLAYER_COLORS[mover?.colorIndex ?? 0]?.three || 0x38bdf8;
    scene3d.triggerFortifyMarch(event.fromId, event.toId, moverColor);
    scene3d.showTroopGainPopup(event.toId, event.amount || 1);
    scene3d.spotlightAction(event.toId, 0x38bdf8, false, false);
    scene3d.framePair(event.fromId, event.toId);
    flashMapFx([event.fromId, event.toId], 'fortify', 2200);
    showClashBanner({
      kind: 'fortify',
      leftTitle: getTerritoryMeta(event.fromId).name,
      rightTitle: getTerritoryMeta(event.toId).name,
      diceText: `🥾 ${event.playerName} hành quân hỗ trợ +${event.amount} quân`,
      resultText: '🛡️ Củng cố phòng tuyến thành công!',
    });
    resetTurnTimer();
  } else if (event.type === 'ATTACK_RESULT') {
    soundFX.playSwordClash();
    activeBotActionArrow = { fromId: event.fromId, toId: event.toId, kind: 'attack' };
    const atkOwner = gameState.players[gameState.territories[event.fromId]?.owner ?? gameState.currentPlayerIndex];
    const defOwner = gameState.players[event.defOwnerIndex ?? gameState.territories[event.toId]?.owner ?? 0];
    const atkColor = PLAYER_COLORS[atkOwner?.colorIndex ?? 0]?.three || 0xef4444;
    const defColor = PLAYER_COLORS[defOwner?.colorIndex ?? 0]?.three || 0x3b82f6;
    // Trận giao tranh có thời lượng: lính hai bên đấu nhau, xúc xắc 3D lăn; game chờ trận xong
    const fromT = gameState.territories[event.fromId];
    const toT = gameState.territories[event.toId];
    const battleMs = scene3d.triggerFieryClash(event.fromId, event.toId, atkColor, defColor, {
      atkRolls: event.atkRolls,
      defRolls: event.defRolls,
      atkLosses: event.atkLosses,
      defLosses: event.defLosses,
      conquered: event.conquered,
      atkTroopsBefore: (fromT?.troops ?? 0) + event.atkLosses,
      defTroopsBefore: event.conquered ? event.defLosses : (toT?.troops ?? 0) + event.defLosses,
    }, curr.isBot && botSpeedMode === '2x' ? 1.8 : 1);
    battleBusyUntil = performance.now() + battleMs;
    flashMapFx([event.fromId, event.toId], 'attack', Math.max(1600, battleMs + 400));
    scene3d.spotlightAction(event.toId, 0xf97316, false, false);
    scene3d.framePair(event.fromId, event.toId);

    const fromName = getTerritoryMeta(event.fromId).name;
    const toName = getTerritoryMeta(event.toId).name;
    // Thời điểm xúc xắc so xong cặp cuối (khớp nhịp xúc xắc 3D & xúc xắc trên thẻ)
    const pairs = Math.min(event.atkRolls.length, event.defRolls.length);
    const revealMs = battleMs > 0 ? (900 + 250 + (pairs - 1) * 400 + 450) * (battleMs / 6100) : 0;
    if (revealMs > 0) {
      logHoldUntil = performance.now() + revealMs;
      setTimeout(refreshUI, revealMs + 20);
    }
    showClashBanner({
      kind: 'attack',
      leftTitle: `${event.atkName} (${fromName})`,
      rightTitle: `${event.defName} (${toName})`,
      diceText: `🎲 Công [${event.atkRolls.join(', ')}]  vs  Thủ [${event.defRolls.join(', ')}]`,
      dice: battleMs > 0 ? { atkRolls: event.atkRolls, defRolls: event.defRolls } : null,
      holdMs: battleMs,
      revealMs,
      resultText:
        (event.blitz ? `⚡ ${event.rounds} lượt · ` : '') +
        (event.conquered
          ? `👑 CHIẾM ĐẤT THÀNH CÔNG! (Công -${event.atkLosses}, Thủ -${event.defLosses})`
          : `💥 Công mất ${event.atkLosses} quân — Thủ mất ${event.defLosses} quân`),
    });

    if (event.conquered) {
      setTimeout(() => soundFX.playConquer(), revealMs); // tiếng chiếm đất cũng chờ xúc xắc
      selectedTerritoryId = null;
      targetTerritoryId = null;
    }

    if (!curr.isBot && gameState.pendingConquest) {
      // Bảng đóng quân hiện sau khi trận giao tranh diễn xong
      setTimeout(() => showDiceModal(event), Math.max(0, battleBusyUntil - performance.now()));
    }
  }
}

// ================== CLICK TRÊN BẢN ĐỒ 3D ==================
function onTerritoryClicked(territoryId) {
  if (!gameState || !isMyTurn()) return;
  if (gameState.pendingConquest) return;
  if (battleBusy()) {
    showToast('⚔️ Trận giao tranh đang diễn ra…');
    return;
  }

  const currIdx = gameState.currentPlayerIndex;
  const tState = gameState.territories[territoryId];

  if (gameState.phase === 'REINFORCE') {
    if (tState.owner !== currIdx) {
      showToast('Hãy chọn hòn đảo thuộc quyền kiểm soát của bạn.');
      return;
    }
    soundFX.playClick();
    selectedTerritoryId = selectedTerritoryId === territoryId ? null : territoryId;
    placeAmount = gameState.reinforcementsLeft;
    refreshUI();
    return;
  }

  if (gameState.phase === 'ATTACK') {
    const fromIdOk = selectedTerritoryId && getTerritoryMeta(selectedTerritoryId).neighbors.includes(territoryId);
    if (tState.owner !== currIdx && !fromIdOk) {
      const src = getTerritoryMeta(territoryId)
        .neighbors.filter((n) => gameState.territories[n].owner === currIdx && gameState.territories[n].troops >= 2)
        .sort((a, b) => gameState.territories[b].troops - gameState.territories[a].troops)[0];
      if (!src) {
        showToast('Không có đảo nào của bạn (≥ 2 quân) giáp vùng này.');
        return;
      }
      soundFX.playClick();
      selectedTerritoryId = src;
      targetTerritoryId = territoryId;
      refreshUI();
      return;
    }
    if (!selectedTerritoryId) {
      if (tState.owner === currIdx && tState.troops >= 2) {
        soundFX.playClick();
        selectedTerritoryId = territoryId;
        targetTerritoryId = null;
        refreshUI();
      } else {
        showToast('Chọn đảo của bạn có ít nhất 2 quân để tấn công.');
      }
      return;
    }

    if (territoryId === selectedTerritoryId) {
      selectedTerritoryId = null;
      targetTerritoryId = null;
      refreshUI();
      return;
    }

    const fromMeta = getTerritoryMeta(selectedTerritoryId);
    if (tState.owner !== currIdx && fromMeta.neighbors.includes(territoryId)) {
      soundFX.playClick();
      targetTerritoryId = territoryId;
      refreshUI();
    } else if (tState.owner === currIdx && tState.troops >= 2) {
      soundFX.playClick();
      selectedTerritoryId = territoryId;
      targetTerritoryId = null;
      refreshUI();
    }
    return;
  }

  if (gameState.phase === 'FORTIFY') {
    if (!selectedTerritoryId) {
      if (tState.owner === currIdx && tState.troops >= 2) {
        soundFX.playClick();
        selectedTerritoryId = territoryId;
        targetTerritoryId = null;
        refreshUI();
      } else {
        showToast('Chọn đảo nguồn có ít nhất 2 quân.');
      }
      return;
    }

    if (territoryId === selectedTerritoryId) {
      selectedTerritoryId = null;
      targetTerritoryId = null;
      refreshUI();
      return;
    }

    const connected = getConnectedOwnedTerritories(gameState, selectedTerritoryId, currIdx);
    if (connected.has(territoryId)) {
      soundFX.playClick();
      targetTerritoryId = territoryId;
      refreshUI();
    } else if (tState.owner === currIdx && tState.troops >= 2) {
      selectedTerritoryId = territoryId;
      targetTerritoryId = null;
      refreshUI();
    }
  }
}

// ================== CẬP NHẬT GIAO DIỆN HUD ==================
function refreshUI() {
  if (!gameState) return;
  const currIdx = gameState.currentPlayerIndex;
  const currPlayer = gameState.players[currIdx];
  const myTurn = isMyTurn();

  // Tính toán các đảo được highlight trên 3D
  const highlighted = new Set();
  if (myTurn && selectedTerritoryId) {
    if (gameState.phase === 'ATTACK') {
      const meta = getTerritoryMeta(selectedTerritoryId);
      meta.neighbors.forEach((nId) => {
        if (gameState.territories[nId].owner !== currIdx) highlighted.add(nId);
      });
    } else if (gameState.phase === 'FORTIFY') {
      const conn = getConnectedOwnedTerritories(gameState, selectedTerritoryId, currIdx);
      conn.forEach((id) => highlighted.add(id));
    }
  }
  lastHighlighted = highlighted;
  scene3d.syncState(gameState, selectedTerritoryId, highlighted, targetTerritoryId);
  if (!myTurn && activeBotActionArrow) {
    scene3d.addTacticalArrow(
      activeBotActionArrow.fromId,
      activeBotActionArrow.toId,
      activeBotActionArrow.kind
    );
  }
  renderFlatMinimap(currIdx);

  // Top Bar
  document.getElementById('turn-badge').textContent = `Lượt ${gameState.turn}`;
  const phaseBadge = document.getElementById('phase-badge');
  phaseBadge.className = 'badge';
  if (gameState.phase === 'REINFORCE') {
    phaseBadge.textContent = 'TĂNG VIỆN';
    phaseBadge.classList.add('phase-reinforce');
  } else if (gameState.phase === 'ATTACK') {
    phaseBadge.textContent = 'TẤN CÔNG';
    phaseBadge.classList.add('phase-attack');
  } else if (gameState.phase === 'FORTIFY') {
    phaseBadge.textContent = 'ĐIỀU QUÂN';
    phaseBadge.classList.add('phase-fortify');
  } else {
    phaseBadge.textContent = 'KẾT THÚC';
  }

  const pColor = PLAYER_COLORS[currPlayer.colorIndex];
  document.getElementById('active-player-dot').style.background = pColor.hex;
  document.getElementById('active-player-text').textContent =
    myTurn ? `Lượt của bạn (${currPlayer.name})` : `Đang chờ: ${currPlayer.name}`;

  document.getElementById('card-count').textContent = currPlayer.cards.length;

  // Players list
  const playersList = document.getElementById('players-list');
  playersList.innerHTML = '';
  gameState.players.forEach((p, idx) => {
    const owned = Object.values(gameState.territories).filter((t) => t.owner === idx);
    const totalTroops = owned.reduce((acc, t) => acc + t.troops, 0);
    const row = document.createElement('div');
    row.className = `player-row ${idx === currIdx ? 'active' : ''} ${p.eliminated ? 'eliminated' : ''}`;
    row.innerHTML = `
      <div class="player-row-left">
        <span class="color-dot" style="background:${PLAYER_COLORS[p.colorIndex].hex}"></span>
        <span class="player-row-name">${p.name}</span>${p.isBot && BOT_LEVELS[p.botLevel] ? `<span class="bot-level-tag ${p.botLevel}">${BOT_LEVELS[p.botLevel]}</span>` : ''}
      </div>
      <span class="player-stats">🏝️${owned.length} ⚔️${totalTroops}</span>
    `;
    playersList.appendChild(row);
  });

  // Combat log phân loại rõ Tấn công / Điều quân / Tăng viện / Chiếm đất
  const logEl = document.getElementById('combat-log');
  logEl.innerHTML = '';
  const TAG_MAP = {
    combat: '<span class="log-tag attack">⚔️ CÔNG</span>',
    attack: '<span class="log-tag attack">⚔️ CÔNG</span>',
    fortify: '<span class="log-tag fortify">🛡️ ĐIỀU</span>',
    reinforce: '<span class="log-tag reinforce">➕ TĂNG</span>',
    conquest: '<span class="log-tag conquest">👑 CHIẾM</span>',
  };
  // Trong lúc xúc xắc còn lăn, vẫn hiện nhật ký cũ để không lộ kết quả
  const logsToShow = performance.now() < logHoldUntil ? lastShownLogs : (lastShownLogs = gameState.logs.slice());
  logsToShow.forEach((l) => {
    const div = document.createElement('div');
    div.className = `log-entry ${l.type}`;
    div.innerHTML = `${TAG_MAP[l.type] || ''}${l.text}`;
    logEl.appendChild(div);
  });

  renderOwnedIslandsAndLinks(currIdx, myTurn);

  // Action bar
  const instr = document.getElementById('action-instruction');
  const reinforceCtrl = document.getElementById('reinforce-controls');
  const attackCtrl = document.getElementById('attack-controls');
  const fortifyCtrl = document.getElementById('fortify-controls');
  const nextBtn = document.getElementById('btn-next-phase');

  reinforceCtrl.classList.add('hidden');
  attackCtrl.classList.add('hidden');
  fortifyCtrl.classList.add('hidden');
  nextBtn.disabled = !myTurn;

  if (!myTurn) {
    instr.textContent = `Đang trong lượt của ${currPlayer.name}...`;
  } else if (gameState.phase === 'REINFORCE') {
    reinforceCtrl.classList.remove('hidden');
    const left = gameState.reinforcementsLeft;
    document.getElementById('reinforce-left').textContent = left;
    const placeWrap = document.getElementById('place-wrap');
    const canPlace = left > 0 && selectedTerritoryId && gameState.territories[selectedTerritoryId]?.owner === currIdx;
    placeWrap.classList.toggle('hidden', !canPlace);
    if (canPlace) {
      placeAmount = Math.max(1, Math.min(placeAmount, left));
      const range = document.getElementById('place-range');
      range.max = left;
      range.value = placeAmount;
      document.getElementById('place-amount-val').textContent = placeAmount;
      const tS = gameState.territories[selectedTerritoryId];
      document.getElementById('place-target-name').textContent = `➕ ${getTerritoryMeta(selectedTerritoryId).name} (${tS.troops} → ${tS.troops + placeAmount})`;
    }
    instr.textContent =
      currPlayer.cards.length >= 5
        ? 'Bạn có 5+ thẻ bài! Hãy bấm nút "Thẻ" ở trên để đổi quân trước.'
        : canPlace
          ? 'Chọn số quân rồi bấm Đặt Quân, hoặc chọn vùng khác.'
          : left > 0
            ? `${isMobile() ? 'Chạm' : 'Bấm'} vào một vùng của bạn để đặt quân.`
            : 'Đã đặt hết quân. Sang pha tấn công.';
    nextBtn.textContent = 'Sang Pha Tấn Công ➔';
    nextBtn.disabled = gameState.reinforcementsLeft > 0;
  } else if (gameState.phase === 'ATTACK') {
    attackCtrl.classList.remove('hidden');
    const diceSel = document.getElementById('dice-selector');
    const atkInfo = document.getElementById('attack-selection-info');

    const atkTargets = selectedTerritoryId
      ? getTerritoryMeta(selectedTerritoryId).neighbors.filter((n) => gameState.territories[n].owner !== currIdx)
      : [];
    const fromT = selectedTerritoryId ? gameState.territories[selectedTerritoryId].troops : 0;
    renderTargetChips('attack-targets', atkTargets, (id) => oddsBadge(fromT, gameState.territories[id].troops));
    if (!selectedTerritoryId) {
      atkInfo.textContent = `Chọn đảo của bạn (≥ 2 quân), hoặc ${isMobile() ? 'chạm' : 'bấm'} thẳng vào vùng địch để đánh.`;
      diceSel.classList.add('hidden');
    } else if (!targetTerritoryId) {
      atkInfo.textContent = atkTargets.length
        ? `Từ ${getTerritoryMeta(selectedTerritoryId).name} (${fromT}) đánh vào:`
        : `${getTerritoryMeta(selectedTerritoryId).name} không giáp vùng địch nào.`;
      diceSel.classList.add('hidden');
    } else {
      const fromTroops = gameState.territories[selectedTerritoryId].troops;
      const maxDice = Math.min(3, fromTroops - 1);
      selectedDiceCount = Math.min(selectedDiceCount, maxDice);
      const defTroops = gameState.territories[targetTerritoryId].troops;
      atkInfo.innerHTML = `${getTerritoryMeta(selectedTerritoryId).name} (${fromTroops}) ⚔️ ${getTerritoryMeta(targetTerritoryId).name} (${defTroops}) · Tỉ lệ chiếm ${oddsBadge(fromTroops, defTroops)}`;
      diceSel.classList.remove('hidden');
      document.querySelectorAll('.dice-btn').forEach((b) => {
        const d = parseInt(b.dataset.dice, 10);
        b.disabled = d > maxDice;
        b.classList.toggle('active', d === selectedDiceCount);
      });
    }
    instr.textContent = 'Pha Tấn Công: Đổ xúc xắc đánh chiếm đảo liền kề hoặc chuyển sang Điều Quân.';
    nextBtn.textContent = 'Sang Pha Điều Quân ➔';
  } else if (gameState.phase === 'FORTIFY') {
    fortifyCtrl.classList.remove('hidden');
    const sliderWrap = document.getElementById('fortify-slider-wrap');
    const fortInfo = document.getElementById('fortify-selection-info');

    const fortTargets = selectedTerritoryId
      ? [...getConnectedOwnedTerritories(gameState, selectedTerritoryId, currIdx)].filter((id) => id !== selectedTerritoryId)
      : [];
    renderTargetChips('fortify-targets', fortTargets, null);
    if (!selectedTerritoryId) {
      fortInfo.textContent = 'Chọn đảo nguồn (≥ 2 quân) hoặc kết thúc lượt.';
      sliderWrap.classList.add('hidden');
    } else if (!targetTerritoryId) {
      fortInfo.textContent = fortTargets.length
        ? `Từ ${getTerritoryMeta(selectedTerritoryId).name} (${gameState.territories[selectedTerritoryId].troops}) điều quân tới:`
        : `${getTerritoryMeta(selectedTerritoryId).name} không nối được tới vùng nào của bạn.`;
      sliderWrap.classList.add('hidden');
    } else {
      const maxMove = gameState.territories[selectedTerritoryId].troops - 1;
      const range = document.getElementById('fortify-range');
      range.min = 1;
      range.max = maxMove;
      range.value = Math.min(parseInt(range.value, 10) || 1, maxMove);
      document.getElementById('fortify-amount-val').textContent = range.value;
      fortInfo.textContent = `${getTerritoryMeta(selectedTerritoryId).name} ➔ ${getTerritoryMeta(targetTerritoryId).name}:`;
      sliderWrap.classList.remove('hidden');
    }
    instr.textContent = 'Pha Điều Quân: Di chuyển quân qua các đảo liên thông (1 lần mỗi lượt).';
    nextBtn.textContent = 'Kết Thúc Lượt ✔';
  }

  // Game Over check
  if (gameState.phase === 'GAME_OVER') {
    soundFX.playVictory();
    const winner = gameState.players[gameState.winnerIndex];
    document.getElementById('winner-title').textContent = `${winner.name} CHIẾN THẮNG!`;
    document.getElementById('winner-subtitle').textContent = `Đã chinh phục toàn bộ 5 châu lục (30 vùng đất) sau ${gameState.turn} lượt.`;
    document.getElementById('gameover-modal').classList.remove('hidden');
  }
}

// Pickable list of target territories in the action bar
function renderTargetChips(elId, ids, extra) {
  const el = document.getElementById(elId);
  el.innerHTML = '';
  el.classList.toggle('hidden', !ids.length);
  ids
    .slice()
    .sort((a, b) => gameState.territories[a].troops - gameState.territories[b].troops)
    .forEach((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `target-chip ${id === targetTerritoryId ? 'active' : ''}`;
      b.innerHTML = `${getTerritoryMeta(id).name} <span class="chip-troops">${gameState.territories[id].troops}</span>${extra ? extra(id) : ''}`;
      b.addEventListener('click', () => {
        soundFX.playClick();
        targetTerritoryId = id;
        scene3d.focusOnTerritory(id);
        refreshUI();
      });
      el.appendChild(b);
    });
}

function setPlaceAmount(n) {
  placeAmount = n;
  refreshUI();
}
document.getElementById('place-range').addEventListener('input', (e) => setPlaceAmount(parseInt(e.target.value, 10)));
document.getElementById('btn-place-minus').addEventListener('click', () => setPlaceAmount(Math.max(1, placeAmount - 1)));
document.getElementById('btn-place-plus').addEventListener('click', () => setPlaceAmount(placeAmount + 1));
document.getElementById('btn-place-all').addEventListener('click', () => setPlaceAmount(gameState.reinforcementsLeft));
document.getElementById('btn-execute-place').addEventListener('click', () => {
  if (!selectedTerritoryId || gameState.phase !== 'REINFORCE') return;
  const amount = Math.min(placeAmount, gameState.reinforcementsLeft);
  if (amount < 1) return;
  dispatchAction({ type: 'PLACE_TROOPS', territoryId: selectedTerritoryId, amount });
});

// ================== ACTION BUTTONS ==================
document.querySelectorAll('.dice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedDiceCount = parseInt(btn.dataset.dice, 10);
    refreshUI();
  });
});

document.getElementById('btn-execute-attack').addEventListener('click', () => {
  if (!selectedTerritoryId || !targetTerritoryId) return;
  dispatchAction({
    type: 'ATTACK',
    fromId: selectedTerritoryId,
    toId: targetTerritoryId,
    diceCount: selectedDiceCount,
  });
});

document.getElementById('btn-blitz-attack').addEventListener('click', () => {
  if (!selectedTerritoryId || !targetTerritoryId) return;
  dispatchAction({ type: 'BLITZ', fromId: selectedTerritoryId, toId: targetTerritoryId });
});

document.getElementById('fortify-range').addEventListener('input', (e) => {
  document.getElementById('fortify-amount-val').textContent = e.target.value;
});

document.getElementById('btn-execute-fortify').addEventListener('click', () => {
  if (!selectedTerritoryId || !targetTerritoryId) return;
  const amount = parseInt(document.getElementById('fortify-range').value, 10);
  dispatchAction({
    type: 'FORTIFY',
    fromId: selectedTerritoryId,
    toId: targetTerritoryId,
    amount,
  });
});

document.getElementById('btn-next-phase').addEventListener('click', () => {
  soundFX.playClick();
  selectedTerritoryId = null;
  targetTerritoryId = null;
  dispatchAction({ type: 'END_PHASE' });
});

// ================== MODALS ==================
function showDiceModal(ev) {
  const modal = document.getElementById('dice-modal');
  document.getElementById('atk-name').textContent = ev.atkName;
  document.getElementById('def-name').textContent = ev.defName;

  const atkRow = document.getElementById('atk-dice-row');
  const defRow = document.getElementById('def-dice-row');
  atkRow.innerHTML = ev.atkRolls.map((r) => `<div class="die-face atk">${r}</div>`).join('');
  defRow.innerHTML = ev.defRolls.map((r) => `<div class="die-face def">${r}</div>`).join('');

  document.getElementById('dice-outcome-text').textContent = ev.conquered
    ? `Chiếm đảo thành công! (Công -${ev.atkLosses}, Thủ -${ev.defLosses})`
    : `Kết quả: Bên công mất ${ev.atkLosses} quân, bên thủ mất ${ev.defLosses} quân.`;

  const conquestBox = document.getElementById('conquest-move-box');
  const closeBtn = document.getElementById('btn-close-dice');

  if (gameState.pendingConquest && isMyTurn()) {
    conquestBox.classList.remove('hidden');
    closeBtn.classList.add('hidden');
    const range = document.getElementById('conquest-range');
    range.min = gameState.pendingConquest.minTroops;
    range.max = gameState.pendingConquest.maxTroops;
    range.value = gameState.pendingConquest.maxTroops;
    document.getElementById('conquest-amount-val').textContent = range.value;
  } else {
    conquestBox.classList.add('hidden');
    closeBtn.classList.remove('hidden');
  }

  modal.classList.remove('hidden');
}

document.getElementById('conquest-range').addEventListener('input', (e) => {
  document.getElementById('conquest-amount-val').textContent = e.target.value;
});

document.getElementById('btn-confirm-conquest').addEventListener('click', () => {
  const amount = parseInt(document.getElementById('conquest-range').value, 10);
  document.getElementById('dice-modal').classList.add('hidden');
  dispatchAction({ type: 'CONFIRM_CONQUEST', amount });
});

document.getElementById('btn-close-dice').addEventListener('click', () => {
  document.getElementById('dice-modal').classList.add('hidden');
});

// Thẻ bài Risk
const CARD_INFO = {
  INFANTRY: { icon: '🪖', label: 'Bộ Binh' },
  CAVALRY: { icon: '🐎', label: 'Kỵ Binh' },
  ARTILLERY: { icon: '💣', label: 'Pháo Binh' },
  WILD: { icon: '⭐', label: 'Thẻ Vạn Năng' },
};

document.getElementById('btn-cards').addEventListener('click', () => {
  if (!gameState) return;
  selectedCardIndices.clear();
  renderCardsModal();
  document.getElementById('cards-modal').classList.remove('hidden');
});

function renderCardsModal() {
  const currPlayer = gameState.players[gameState.currentPlayerIndex];
  const fixed = gameState.cardMode === 'fixed';
  document.getElementById('next-trade-bonus').textContent = fixed
    ? 'cố định: 3 Bộ binh +4, 3 Kỵ binh +6, 3 Pháo binh +8, 3 loại khác nhau +10'
    : `+${getTradeBonus(gameState.tradeCount)}`;

  const grid = document.getElementById('cards-grid');
  grid.innerHTML = '';

  if (currPlayer.cards.length === 0) {
    grid.innerHTML = '<p class="hint-text" style="grid-column:1/-1;text-align:center;">Chưa có thẻ bài nào. Chiếm ít nhất 1 đảo mỗi lượt để nhận thẻ!</p>';
  } else {
    currPlayer.cards.forEach((c, idx) => {
      const info = CARD_INFO[c] || CARD_INFO.INFANTRY;
      const div = document.createElement('div');
      div.className = `risk-card ${selectedCardIndices.has(idx) ? 'selected' : ''}`;
      div.innerHTML = `<span class="card-icon">${info.icon}</span><strong>${info.label}</strong>`;
      div.addEventListener('click', () => {
        if (selectedCardIndices.has(idx)) selectedCardIndices.delete(idx);
        else if (selectedCardIndices.size < 3) selectedCardIndices.add(idx);
        renderCardsModal();
      });
      grid.appendChild(div);
    });
  }

  const tradeBtn = document.getElementById('btn-trade-cards');
  const chosen = Array.from(selectedCardIndices).map((i) => currPlayer.cards[i]);
  const valid =
    isMyTurn() &&
    gameState.phase === 'REINFORCE' &&
    selectedCardIndices.size === 3 &&
    isValidCardSet(chosen);
  tradeBtn.disabled = !valid;
  const bonus = fixed ? (valid ? getTradeBonus(0, chosen, 'fixed') : '?') : getTradeBonus(gameState.tradeCount);
  tradeBtn.textContent = `Đổi Bộ Thẻ (+${bonus} Quân)`;
}

document.getElementById('btn-trade-cards').addEventListener('click', () => {
  const indices = Array.from(selectedCardIndices);
  document.getElementById('cards-modal').classList.add('hidden');
  dispatchAction({ type: 'TRADE_CARDS', cardIndices: indices });
});

document.getElementById('btn-close-cards').addEventListener('click', () => {
  document.getElementById('cards-modal').classList.add('hidden');
});

// Cụm đảo
document.getElementById('btn-continents').addEventListener('click', () => {
  const list = document.getElementById('continents-list');
  list.innerHTML = '';
  // Whose holdings to count: this device's player online; offline the current human, else the first human
  let me = -1;
  if (gameState) {
    const ps = gameState.players;
    if (mode.startsWith('online')) me = ps.findIndex((p) => p.peerId === myPeerId);
    else me = ps[gameState.currentPlayerIndex].isBot ? ps.findIndex((p) => !p.isBot) : gameState.currentPlayerIndex;
  }
  CONTINENTS.forEach((c) => {
    const ids = TERRITORIES.filter((t) => t.continent === c.id).map((t) => t.id);
    const mine = gameState && me >= 0 ? ids.filter((id) => gameState.territories[id].owner === me).length : 0;
    const div = document.createElement('div');
    div.className = 'continent-item';
    div.tabIndex = 0;
    div.innerHTML = `
      <div>
        <span class="color-dot" style="background:${c.color};margin-right:6px;"></span>
        <strong>${c.name}</strong> <span style="color:#94a3b8;font-size:11.5px;">(${ids.length} vùng · bạn giữ ${mine}/${ids.length})</span>
      </div>
      <strong style="color:#fbbf24">+${c.bonus} quân/lượt</strong>
    `;
    // Hover / focus a row: glow that continent on the map and let the map show through the modal
    const on = () => {
      scene3d.setFocusIds(ids);
      document.getElementById('continents-modal').classList.add('peek');
    };
    const off = () => {
      scene3d.setFocusIds([]);
      document.getElementById('continents-modal').classList.remove('peek');
    };
    div.addEventListener('mouseenter', on);
    div.addEventListener('focus', on);
    div.addEventListener('mouseleave', off);
    div.addEventListener('blur', off);
    list.appendChild(div);
  });
  document.getElementById('continents-modal').classList.remove('hidden');
});

document.getElementById('btn-close-continents').addEventListener('click', () => {
  scene3d.setFocusIds([]);
  document.getElementById('continents-modal').classList.remove('peek');
  document.getElementById('continents-modal').classList.add('hidden');
});

// ================== DANH SÁCH ĐẢO & LIÊN KẾT ==================
function renderOwnedIslandsAndLinks(currIdx, myTurn) {
  const myOwned = TERRITORIES.filter((t) => gameState.territories[t.id].owner === currIdx);
  document.getElementById('owned-count').textContent = myOwned.length;

  const listEl = document.getElementById('owned-islands-list');
  listEl.innerHTML = '';

  myOwned.forEach((t) => {
    const tState = gameState.territories[t.id];
    const btn = document.createElement('button');
    btn.className = `owned-island-btn ${selectedTerritoryId === t.id ? 'selected' : ''}`;
    btn.innerHTML = `
      <span>${t.isGate ? '⛩️ ' : ''}${t.name}</span>
      <strong>⚔️${tState.troops}</strong>
    `;
    btn.addEventListener('click', () => {
      soundFX.playClick();
      scene3d.focusOnTerritory(t.id);
      if (myTurn) {
        onTerritoryClicked(t.id);
      } else {
        selectedTerritoryId = selectedTerritoryId === t.id ? null : t.id;
        targetTerritoryId = null;
        refreshUI();
      }
    });
    listEl.appendChild(btn);
  });

  // Panel liên kết đảo đang chọn
  const inspector = document.getElementById('links-inspector');
  const linksEl = document.getElementById('inspector-links');
  if (!selectedTerritoryId) {
    inspector.classList.add('hidden');
    return;
  }

  const selMeta = getTerritoryMeta(selectedTerritoryId);
  const selState = gameState.territories[selectedTerritoryId];
  inspector.classList.remove('hidden');
  document.getElementById('inspector-title').textContent = `Liên kết: ${selMeta.name}`;
  linksEl.innerHTML = '';

  selMeta.neighbors.forEach((nId) => {
    const nMeta = getTerritoryMeta(nId);
    const nState = gameState.territories[nId];
    const isEnemy = nState.owner !== currIdx;
    const nColor = PLAYER_COLORS[gameState.players[nState.owner].colorIndex].hex;

    const row = document.createElement('div');
    row.className = `link-row ${isEnemy ? 'enemy' : 'ally'}`;

    let actionHtml = '';
    if (myTurn && gameState.phase === 'ATTACK' && isEnemy && selState.troops >= 2) {
      const isTarget = targetTerritoryId === nId;
      actionHtml = `<div style="display:flex;align-items:center;gap:6px;">${oddsBadge(selState.troops, nState.troops)}<button class="btn-danger btn-sm" data-atk="${nId}">${isTarget ? '✓ Đã chọn' : '⚔️ Công'}</button></div>`;
    } else if (myTurn && gameState.phase === 'FORTIFY' && !isEnemy && selState.troops >= 2) {
      actionHtml = `<button class="btn-secondary btn-sm" data-fort="${nId}">🚚 Điều</button>`;
    }

    row.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;overflow:hidden;">
        <span class="color-dot" style="background:${nColor}"></span>
        <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${nMeta.isGate ? '⛩️ ' : ''}${nMeta.name} (${nState.troops})</span>
      </div>
      ${actionHtml}
    `;
    linksEl.appendChild(row);
  });

  linksEl.querySelectorAll('[data-atk]').forEach((b) => {
    b.addEventListener('click', () => {
      soundFX.playClick();
      targetTerritoryId = b.dataset.atk;
      refreshUI();
    });
  });

  linksEl.querySelectorAll('[data-fort]').forEach((b) => {
    b.addEventListener('click', () => {
      soundFX.playClick();
      targetTerritoryId = b.dataset.fort;
      refreshUI();
    });
  });
}

// ================== XEM MODEL 3D QUÂN CHỦNG ==================
const UNIT_DESCS = {
  hd2d_infantry: 'Bộ Binh — Hiệp sĩ kiếm khiên, đồn trú ở mọi vùng đất (1–3 quân).',
  hd2d_cavalry: 'Kỵ Binh — Hiệp sĩ cưỡi chiến mã, phi nước đại và đá hậu, xuất hiện từ 4 quân.',
  hd2d_artillery: 'Pháo Binh — Máy bắn đá cùng lính nạp đạn, ném đá vòng cung, xuất hiện từ 7 quân.',
  stack_barracks: 'Doanh Trại (Voxel Sprite-Stack 32 lớp) — Công trình đặt trên mỗi vùng đất.',
};

let unitShowcase = null;
document.getElementById('btn-units').addEventListener('click', () => {
  document.getElementById('units-modal').classList.remove('hidden');
  if (!unitShowcase) {
    unitShowcase = new UnitShowcase3D(document.getElementById('unit-preview-canvas'));
  }
  unitShowcase.resize();
  unitShowcase.showModel('hd2d_infantry');
});

document.querySelectorAll('.unit-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.unit-tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const key = btn.dataset.unit;
    document.getElementById('unit-preview-desc').textContent = UNIT_DESCS[key] || '';
    if (unitShowcase) unitShowcase.showModel(key);
  });
});

document.getElementById('btn-close-units').addEventListener('click', () => {
  if (unitShowcase) unitShowcase.active = false;
  document.getElementById('units-modal').classList.add('hidden');
});

// Help, Sound, Leave
document.getElementById('btn-help').addEventListener('click', () => {
  document.getElementById('help-modal').classList.remove('hidden');
});
document.getElementById('btn-lobby-rules').addEventListener('click', () => {
  document.getElementById('help-modal').classList.remove('hidden');
});

// Side panels can be collapsed to a slim tab; the choice is remembered between visits.
document.querySelectorAll('.panel-collapse-btn').forEach((btn) => {
  const panel = document.getElementById(btn.dataset.panel);
  const key = `skyrisk.collapsed.${btn.dataset.panel}`;
  const isLeft = btn.dataset.panel === 'players-panel';
  const apply = (collapsed) => {
    panel.classList.toggle('collapsed', collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.textContent = collapsed === isLeft ? '›' : '‹';
  };
  apply(localStorage.getItem(key) === '1');
  btn.addEventListener('click', () => {
    soundFX.playClick();
    const collapsed = !panel.classList.contains('collapsed');
    localStorage.setItem(key, collapsed ? '1' : '0');
    apply(collapsed);
  });
});

document.getElementById('btn-close-help').addEventListener('click', () => {
  document.getElementById('help-modal').classList.add('hidden');
});

document.getElementById('btn-sound').addEventListener('click', (e) => {
  const muted = soundFX.toggleMute();
  e.target.textContent = muted ? '🔇' : '🔊';
});

function returnToLobby() {
  setMapExpanded(false);
  clearTimeout(botTimer);
  clearInterval(turnTimerInterval);
  net.disconnect();
  gameState = null;
  document.getElementById('gameover-modal').classList.add('hidden');
  gameHud.classList.add('hidden');
  lobbyOverlay.classList.add('active');
  updateResumeButton();
}

document.getElementById('btn-leave-game').addEventListener('click', () => {
  if (confirm('Bạn muốn thoát trận và quay lại sảnh chính?')) {
    returnToLobby();
  }
});
document.getElementById('btn-play-again').addEventListener('click', returnToLobby);

// ================== BẢN ĐỒ PHẲNG 2D & NÚT ĐIỀU KHIỂN ==================
let showAllNames = false;
let sidePanelsHidden = false;
let battleFollowMode = true;
document.getElementById('btn-reset-cam').addEventListener('click', () => {
  soundFX.playClick();
  scene3d.resetCameraOverview();
});

document.getElementById('btn-cam-follow').addEventListener('click', (e) => {
  soundFX.playClick();
  battleFollowMode = !battleFollowMode;
  scene3d.setBattleFollowMode(battleFollowMode);
  e.currentTarget.innerHTML = battleFollowMode ? '🎥<span class="btn-label"> Theo Dõi</span>' : '🧭<span class="btn-label"> Tự Do</span>';
  e.currentTarget.style.borderColor = battleFollowMode ? '#fbbf24' : '';
});

document.getElementById('btn-toggle-hud').addEventListener('click', (e) => {
  soundFX.playClick();
  sidePanelsHidden = !sidePanelsHidden;
  document.querySelector('.players-panel').classList.toggle('hidden', sidePanelsHidden);
  document.querySelector('.log-panel').classList.toggle('hidden', sidePanelsHidden);
  document.getElementById('minimap-panel').classList.toggle('hidden', sidePanelsHidden);
  e.currentTarget.style.borderColor = sidePanelsHidden ? '#fbbf24' : '';
});

document.getElementById('btn-toggle-names').addEventListener('click', (e) => {
  soundFX.playClick();
  showAllNames = !showAllNames;
  scene3d.setShowAllNames(showAllNames);
  e.currentTarget.style.borderColor = showAllNames ? '#fbbf24' : '';
});

document.getElementById('btn-toggle-minimap').addEventListener('click', () => {
  const panel = document.getElementById('minimap-panel');
  // phones have no corner minimap: the button opens/closes the full 2D map
  if (isMobile()) {
    const open = !panel.classList.contains('expanded');
    if (open) closeMobileSheets();
    setMapExpanded(open);
    return;
  }
  if (!panel.classList.contains('hidden')) setMapExpanded(false);
  panel.classList.toggle('hidden');
});

// ---- Phone layout ----
const mobileQuery = window.matchMedia('(max-width: 820px), (max-height: 520px)');
function isMobile() { return mobileQuery.matches; }
function applyMobileLayout() {
  document.body.classList.toggle('is-mobile', isMobile());
  if (!isMobile()) closeMobileSheets();
}
mobileQuery.addEventListener('change', applyMobileLayout);
applyMobileLayout();

// 👥 / 📜 open the side panels as sheets, one at a time
function closeMobileSheets() {
  document.querySelectorAll('.m-open').forEach((p) => p.classList.remove('m-open'));
  document.querySelectorAll('#btn-m-players, #btn-m-log').forEach((b) => (b.style.borderColor = ''));
}
function toggleMobileSheet(panelId, btn) {
  const panel = document.getElementById(panelId);
  const open = !panel.classList.contains('m-open');
  closeMobileSheets();
  if (!open) return;
  setMapExpanded(false);
  panel.classList.remove('hidden', 'collapsed');
  panel.classList.add('m-open');
  btn.style.borderColor = '#fbbf24';
}
document.getElementById('btn-m-players').addEventListener('click', (e) => {
  soundFX.playClick();
  toggleMobileSheet('players-panel', e.currentTarget);
});
document.getElementById('btn-m-log').addEventListener('click', (e) => {
  soundFX.playClick();
  toggleMobileSheet('log-panel', e.currentTarget);
});
// on phones the panel's own ‹ › button closes the sheet
document.querySelectorAll('.panel-collapse-btn').forEach((btn) => btn.addEventListener('click', (e) => {
  if (!isMobile()) return;
  e.stopImmediatePropagation();
  closeMobileSheets();
}, true));

// the sheets and the big map sit between the top bar and the action bar
new ResizeObserver(() => {
  document.getElementById('game-hud').style.setProperty('--top-h', `${document.querySelector('.top-bar').getBoundingClientRect().bottom}px`);
}).observe(document.querySelector('.top-bar'));
document.getElementById('btn-close-minimap').addEventListener('click', () => {
  setMapExpanded(false);
  document.getElementById('minimap-panel').classList.add('hidden');
});

document.getElementById('btn-bot-speed').addEventListener('click', (e) => {
  soundFX.playClick();
  if (botSpeedMode === '1x') {
    botSpeedMode = '2x';
    e.target.textContent = '🤖 2x';
  } else if (botSpeedMode === '2x') {
    botSpeedMode = 'pause';
    e.target.textContent = '⏸️ Dừng';
  } else {
    botSpeedMode = '1x';
    e.target.textContent = '🤖 1x';
    scheduleBotIfNeeded();
  }
});

// 2D map view: zoom steps + pan center, applied through the SVG viewBox
const MAP_ZOOMS = [1, 1.6, 2.5, 4];
const mapView = { zi: 0, cx: 0, cz: 0, base: null, key: null };

function applyMapView() {
  const svg = document.getElementById('flat-map-svg');
  if (!svg || !mapView.base) return;
  const [bx, by, bw, bh] = mapView.base;
  const z = MAP_ZOOMS[mapView.zi];
  const w = bw / z, h = bh / z;
  mapView.cx = Math.min(bx + bw - w / 2, Math.max(bx + w / 2, mapView.cx));
  mapView.cz = Math.min(by + bh - h / 2, Math.max(by + h / 2, mapView.cz));
  svg.setAttribute('viewBox', `${mapView.cx - w / 2} ${mapView.cz - h / 2} ${w} ${h}`);
}

// SVG units per screen pixel (viewBox is letterboxed with "meet")
function mapUnitsPerPx() {
  const svg = document.getElementById('flat-map-svg');
  const [, , bw, bh] = mapView.base;
  const z = MAP_ZOOMS[mapView.zi];
  return Math.max(bw / z / svg.clientWidth, bh / z / svg.clientHeight);
}

function zoomMap(dir, px, py) {
  if (!mapView.base) return;
  const zi = Math.max(0, Math.min(MAP_ZOOMS.length - 1, mapView.zi + dir));
  if (zi === mapView.zi) return;
  const svg = document.getElementById('flat-map-svg');
  if (px != null) {
    // keep the point under the cursor in place
    const u0 = mapUnitsPerPx();
    const wx = mapView.cx + (px - svg.clientWidth / 2) * u0;
    const wz = mapView.cz + (py - svg.clientHeight / 2) * u0;
    mapView.zi = zi;
    const u1 = mapUnitsPerPx();
    mapView.cx = wx - (px - svg.clientWidth / 2) * u1;
    mapView.cz = wz - (py - svg.clientHeight / 2) * u1;
  } else {
    mapView.zi = zi;
  }
  if (gameState) renderFlatMinimap(gameState.currentPlayerIndex);
}

(function setupMapControls() {
  const svg = document.getElementById('flat-map-svg');
  const panel = document.getElementById('minimap-panel');
  let drag = null;
  let suppressClick = false;
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    zoomMap(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  // two fingers pinch through the zoom steps
  const touches = new Map();
  let pinch = null;
  const spread = () => {
    const [a, b] = [...touches.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  svg.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        pinch = spread().d;
        drag = null;
        suppressClick = true;
        return;
      }
    }
    if (e.button !== 0 || !mapView.base || pinch) return;
    drag = { x: e.clientX, y: e.clientY, cx: mapView.cx, cz: mapView.cz, moved: false, id: e.pointerId };
  });
  const dropTouch = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
  };
  svg.addEventListener('pointerup', dropTouch);
  svg.addEventListener('pointercancel', dropTouch);
  svg.addEventListener('pointermove', (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2) {
      const s = spread();
      const r = svg.getBoundingClientRect();
      if (s.d / pinch > 1.3 || s.d / pinch < 0.77) {
        zoomMap(s.d > pinch ? 1 : -1, s.x - r.left, s.y - r.top);
        pinch = s.d;
      }
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      svg.setPointerCapture(drag.id);
      svg.classList.add('dragging');
    }
    const u = mapUnitsPerPx();
    mapView.cx = drag.cx - dx * u;
    mapView.cz = drag.cz - dy * u;
    applyMapView();
  });
  const endDrag = () => {
    if (drag?.moved) suppressClick = true;
    drag = null;
    svg.classList.remove('dragging');
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  // a drag must not count as a click on the territory under the pointer
  svg.addEventListener('click', (e) => {
    if (suppressClick) {
      suppressClick = false;
      e.stopPropagation();
    }
  }, true);
  document.getElementById('btn-map-zoom-in').addEventListener('click', () => zoomMap(1));
  document.getElementById('btn-map-zoom-out').addEventListener('click', () => zoomMap(-1));
  document.getElementById('btn-map-expand').addEventListener('click', () => {
    soundFX.playClick();
    setMapExpanded(!panel.classList.contains('expanded'));
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel.classList.contains('expanded')) setMapExpanded(false);
  });
  // the big map stops above the action bar, whose height changes with the phase
  const hud = document.getElementById('game-hud');
  const bar = document.querySelector('.action-bar');
  new ResizeObserver(() => hud.style.setProperty('--action-h', `${bar.offsetHeight}px`)).observe(bar);
  window.addEventListener('resize', applyMapView);
})();

// Only one map runs at a time: the big 2D map pauses the 3D scene
function setMapExpanded(on) {
  const panel = document.getElementById('minimap-panel');
  if (on) panel.classList.remove('hidden');
  const btnMap = document.getElementById('btn-toggle-minimap');
  if (btnMap) btnMap.style.borderColor = on && isMobile() ? '#fbbf24' : '';
  if (panel.classList.contains('expanded') === on) return;
  panel.classList.toggle('expanded', on);
  scene3d.setPaused(on);
  const btn = document.getElementById('btn-map-expand');
  btn.textContent = on ? '🗗' : '⛶';
  btn.title = on ? 'Thu bản đồ 2D về góc' : 'Mở bản đồ 2D cỡ lớn và chơi trên đó';
  if (gameState) renderFlatMinimap(gameState.currentPlayerIndex);
}

// Recent action per territory on the 2D map (fight / reinforcement / march), shown as a glow
const mapFx = new Map();
function flashMapFx(ids, kind, ms) {
  const until = performance.now() + ms;
  ids.forEach((id) => mapFx.set(id, { kind, until }));
  setTimeout(() => gameState && renderFlatMinimap(gameState.currentPlayerIndex), ms + 30);
}

// Land area of each territory in map units², for sizing the 2D markers
const areaCache = new Map();
function territoryArea(mapId, shapes, id) {
  const key = `${mapId}|${id}`;
  if (!areaCache.has(key)) {
    const ring = (f) => {
      let a = 0;
      for (let i = 0; i < f.length; i += 2) {
        const j = (i + 2) % f.length;
        a += f[i] * f[j + 1] - f[j] * f[i + 1];
      }
      return Math.abs(a) / 2;
    };
    const g = shapes[id];
    areaCache.set(key, g ? g.shapes.reduce((a, sh) => a + ring(sh.outer) - sh.holes.reduce((h, r) => h + ring(r), 0), 0) : 0);
  }
  return areaCache.get(key);
}

// Maps without real borders (Quần Đảo Bay): split each continent outline into
// one cell per territory, nearest-island style (hull clipped by bisectors)
const cellCache = new Map();
function continentCells() {
  if (cellCache.has(ACTIVE_MAP_ID)) return cellCache.get(ACTIVE_MAP_ID);
  // keep the side of the a–b bisector that holds a
  const clip = (poly, a, b) => {
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, dx = b[0] - a[0], dz = b[1] - a[1];
    const side = (p) => (p[0] - mx) * dx + (p[1] - mz) * dz;
    const out = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const sp = side(p), sq = side(q);
      if (sp <= 0) out.push(p);
      if ((sp < 0) !== (sq < 0) && sp !== sq) {
        const t = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    return out;
  };
  const cells = {};
  for (const t of TERRITORIES) {
    const cont = CONTINENTS.find((c) => c.id === t.continent);
    const me = [t.pos[0], t.pos[2]];
    let poly = cont?.hull ? cont.hull.map((p) => [...p]) : [];
    for (const o of TERRITORIES) {
      if (o !== t && o.continent === t.continent && poly.length) poly = clip(poly, me, [o.pos[0], o.pos[2]]);
    }
    if (poly.length < 3) {
      // island outside its continent outline: small octagon around it
      poly = Array.from({ length: 8 }, (_, i) => [me[0] + 3 * Math.cos(i * Math.PI / 4), me[1] + 3 * Math.sin(i * Math.PI / 4)]);
    }
    cells[t.id] = { shapes: [{ outer: poly.flat(), holes: [] }] };
  }
  cellCache.set(ACTIVE_MAP_ID, cells);
  return cells;
}

function renderFlatMinimap(currIdx) {
  const svg = document.getElementById('flat-map-svg');
  if (!svg || !gameState) return;
  const titleEl = document.getElementById('minimap-title');
  if (titleEl) titleEl.textContent = `🗺️ ${MAPS[ACTIVE_MAP_ID]?.name || 'Bản Đồ Phẳng'}`;
  const ns = 'http://www.w3.org/2000/svg';
  svg.innerHTML = '';

  const byId = new Map(TERRITORIES.map((t) => [t.id, t]));
  const geo = MAPS[ACTIVE_MAP_ID]?.geo;
  // Map địa lý thật lớn hơn khung 100 đơn vị gốc → phóng chấm/chữ theo tỉ lệ
  const k = geo ? (geo.bounds[1] - geo.bounds[0]) / 100 : 1;
  const expanded = document.getElementById('minimap-panel').classList.contains('expanded');
  // Small corner map: just each player's colour per territory, no number markers
  const compact = !expanded;
  const shapes = geo ? geo.territories : continentCells();
  const ringPath = (flat) => {
    let d = '';
    for (let i = 0; i < flat.length; i += 2) d += `${i ? 'L' : 'M'}${flat[i]},${flat[i + 1]}`;
    return d + 'Z';
  };
  if (geo) {
    const [x0, x1, z0, z1] = geo.bounds;
    mapView.base = [x0 - 2, z0 - 2, x1 - x0 + 4, z1 - z0 + 4];
    for (const s of geo.neutral) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', ringPath(s.outer) + s.holes.map(ringPath).join(''));
      path.setAttribute('fill', '#94a3b8');
      path.setAttribute('fill-opacity', '0.25');
      svg.appendChild(path);
    }
  } else {
    mapView.base = [-50, -42, 100, 86];
  }
  {
    // Every map: each territory filled with its owner's colour. Selection, targets and the
    // current fight / reinforcement are outlined and drawn last so they sit on top.
    const contColor = new Map(CONTINENTS.map((c) => [c.id, c.color]));
    const now = performance.now();
    const top = [];
    for (const t of TERRITORIES) {
      const g = shapes[t.id];
      if (!g) continue;
      const tState = gameState.territories[t.id];
      const fx = mapFx.get(t.id);
      const fxKind = fx && fx.until > now ? fx.kind : null;
      const mark = t.id === selectedTerritoryId || t.id === targetTerritoryId
        ? '#fde047'
        : lastHighlighted.has(t.id) ? (gameState.phase === 'FORTIFY' ? '#38bdf8' : '#f87171') : null;
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', g.shapes.map((sh) => ringPath(sh.outer) + sh.holes.map(ringPath).join('')).join(''));
      path.setAttribute('fill-rule', 'evenodd');
      path.setAttribute('class', `minimap-node${fxKind ? ` fx-${fxKind}` : ''}`);
      path.setAttribute('fill', PLAYER_COLORS[gameState.players[tState.owner].colorIndex].hex);
      path.setAttribute('fill-opacity', compact ? '0.9' : '0.78');
      path.setAttribute('stroke', mark || (compact ? '#0b1626' : contColor.get(t.continent)));
      path.setAttribute('stroke-width', mark ? '2.4' : compact ? '0.6' : '1.4');
      path.setAttribute('vector-effect', 'non-scaling-stroke');
      path.setAttribute('stroke-linejoin', 'round');
      const tip = document.createElementNS(ns, 'title');
      tip.textContent = `${t.name}: ${tState.troops} quân`;
      path.appendChild(tip);
      path.addEventListener('click', () => {
        scene3d.focusOnTerritory(t.id);
        onTerritoryClicked(t.id);
      });
      if (mark || fxKind) top.push(path);
      else svg.appendChild(path);
    }
    top.forEach((p) => svg.appendChild(p));
  }
  if (mapView.key !== ACTIVE_MAP_ID) {
    // new map: back to the full view
    mapView.key = ACTIVE_MAP_ID;
    mapView.zi = 0;
    mapView.cx = mapView.base[0] + mapView.base[2] / 2;
    mapView.cz = mapView.base[1] + mapView.base[3] / 2;
  }
  applyMapView();
  // Marker size is set in screen pixels (r ≈ 2.7·ks), growing a little with zoom
  const markerPx = (expanded ? 11 : 7.5) * Math.pow(MAP_ZOOMS[mapView.zi], 0.35);
  const ks = svg.clientWidth ? (markerPx / 2.7) * mapUnitsPerPx() : k;
  const showNames = expanded || mapView.zi >= 2;

  // 1. Vẽ nền 5 đại lục tự nhiên bất đối xứng (polygon + sông) trên bản đồ phẳng 2D
  for (const cont of geo ? [] : CONTINENTS) {
    if (cont.river && cont.river.length >= 2) {
      const rLine = document.createElementNS(ns, 'polyline');
      rLine.setAttribute('points', cont.river.map(([x, z]) => `${x},${z}`).join(' '));
      rLine.setAttribute('fill', 'none');
      rLine.setAttribute('stroke', '#38bdf8');
      rLine.setAttribute('stroke-opacity', '0.7');
      rLine.setAttribute('stroke-width', '0.9');
      svg.appendChild(rLine);
    }
  }

  // 2. Vẽ 7 cầu Cửa Ngõ màu vàng nối giữa 5 đại lục
  const landLinks = new Set((geo?.landAdjacency || []).map((p) => [...p].sort().join("|")));
  const links = geo
    ? TERRITORIES.flatMap((t) => t.neighbors.filter((n) => t.id < n && !landLinks.has([t.id, n].sort().join('|'))).map((n) => [t.id, n]))
    : GATE_BRIDGES;
  for (const [aId, bId] of links) {
    const a = byId.get(aId);
    const b = byId.get(bId);
    if (!a || !b) continue;
    if (geo && Math.abs(a.pos[0] - b.pos[0]) > (geo.bounds[1] - geo.bounds[0]) / 2) continue; // nối vòng qua mép
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', a.pos[0]);
    line.setAttribute('y1', a.pos[2]);
    line.setAttribute('x2', b.pos[0]);
    line.setAttribute('y2', b.pos[2]);
    const kind = geo ? scene3d.geoLinkKinds?.get([aId, bId].sort().join('|')) ?? 'sea' : 'gate';
    line.setAttribute('stroke', kind === 'sea' ? '#f8fafc' : kind === 'land' ? '#a16207' : '#fbbf24');
    line.setAttribute('stroke-width', String(1.4 * (geo ? 0.6 * ks : 1)));
    if (kind === 'sea') {
      // Sea crossing: dotted wake + a tiny sail at the midpoint
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('stroke-dasharray', `0 ${1.6 * ks}`);
      svg.appendChild(line);
      const mx = (a.pos[0] + b.pos[0]) / 2, mz = (a.pos[2] + b.pos[2]) / 2, s = 1.6 * ks;
      const sail = document.createElementNS(ns, 'path');
      sail.setAttribute('d', `M${mx - s},${mz + s * 0.35}L${mx + s},${mz + s * 0.35}L${mx + s * 0.6},${mz + s * 0.8}L${mx - s * 0.6},${mz + s * 0.8}Z M${mx - s * 0.1},${mz + s * 0.25}L${mx - s * 0.1},${mz - s * 1.1}L${mx + s * 0.8},${mz + s * 0.2}Z`);
      sail.setAttribute('fill', '#f8fafc');
      sail.setAttribute('stroke', '#1e3a5f');
      sail.setAttribute('stroke-width', String(0.2 * ks));
      svg.appendChild(sail);
      continue;
    }
    line.setAttribute('stroke-dasharray', `${2 * ks} ${1.2 * ks}`);
    svg.appendChild(line);
  }

  // 3. Vẽ mũi tên Tấn công (đỏ) hoặc Điều quân (xanh) trên bản đồ phẳng
  const arrowPair =
    selectedTerritoryId && targetTerritoryId
      ? { fromId: selectedTerritoryId, toId: targetTerritoryId, kind: gameState.phase === 'FORTIFY' ? 'fortify' : 'attack' }
      : activeBotActionArrow;

  if (arrowPair) {
    const a = byId.get(arrowPair.fromId);
    const b = byId.get(arrowPair.toId);
    if (a && b) {
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', a.pos[0]);
      line.setAttribute('y1', a.pos[2]);
      line.setAttribute('x2', b.pos[0]);
      line.setAttribute('y2', b.pos[2]);
      const col = arrowPair.kind === 'attack' ? '#ef4444' : '#38bdf8';
      line.setAttribute('stroke', col);
      line.setAttribute('stroke-width', expanded ? '4' : '2.5');
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('class', 'map-arrow');
      svg.appendChild(line);
      // arrow head at the target
      const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2], L = Math.hypot(dx, dz) || 1;
      const ux = dx / L, uz = dz / L, hs = (expanded ? 14 : 8) * (svg.clientWidth ? mapUnitsPerPx() : 0.3);
      const head = document.createElementNS(ns, 'path');
      head.setAttribute('d', `M${b.pos[0]},${b.pos[2]}L${b.pos[0] - ux * hs - uz * hs * 0.55},${b.pos[2] - uz * hs + ux * hs * 0.55}L${b.pos[0] - ux * hs + uz * hs * 0.55},${b.pos[2] - uz * hs - ux * hs * 0.55}Z`);
      head.setAttribute('fill', col);
      head.setAttribute('class', 'map-arrow');
      svg.appendChild(head);
    }
  }

  // 4. Big map: troop count written inside each territory, sized by its land area
  const upp = svg.clientWidth ? mapUnitsPerPx() : 0.3;
  for (const t of compact ? [] : TERRITORIES) {
    const tState = gameState.territories[t.id];
    const areaPx = territoryArea(ACTIVE_MAP_ID, shapes, t.id) / (upp * upp);
    const fPx = Math.max(9, Math.min(20, 0.3 * Math.sqrt(areaPx)));
    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('class', 'map-troops');
    txt.setAttribute('x', t.pos[0]);
    txt.setAttribute('y', t.pos[2] + fPx * 0.36 * upp);
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('fill', t.id === selectedTerritoryId ? '#fde047' : '#ffffff');
    txt.setAttribute('font-size', String(fPx * upp));
    txt.setAttribute('stroke-width', String(fPx * 0.24 * upp));
    txt.textContent = String(tState.troops);
    svg.appendChild(txt);
    if (showNames && (mapView.zi >= 2 || fPx >= 13)) {
      const name = document.createElementNS(ns, 'text');
      name.setAttribute('class', 'minimap-name');
      name.setAttribute('x', t.pos[0]);
      name.setAttribute('y', t.pos[2] + (fPx * 0.36 + 10) * upp);
      name.setAttribute('text-anchor', 'middle');
      name.setAttribute('fill', '#e2e8f0');
      name.setAttribute('font-size', String(8.5 * upp));
      name.setAttribute('stroke-width', String(2.2 * upp));
      name.textContent = t.name;
      svg.appendChild(name);
    }
  }
}

function showToast(msg) {
  const el = document.getElementById('action-instruction');
  el.textContent = `⚠️ ${msg}`;
}
