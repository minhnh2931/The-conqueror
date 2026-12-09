import { TERRITORIES, CONTINENTS, ACTIVE_MAP_ID, MAPS } from './mapData.js';

export const CARD_TYPES = ['INFANTRY', 'CAVALRY', 'ARTILLERY'];
const TRADE_BONUSES = [4, 6, 8, 10, 12, 15];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Exact per-roll outcome odds: [P(def loses all), P(split 1-1), P(atk loses all)] keyed by `${atkDice}${defDice}`
const ROLL_ODDS = {
  32: [2890 / 7776, 2611 / 7776, 2275 / 7776],
  31: [855 / 1296, 0, 441 / 1296],
  22: [295 / 1296, 420 / 1296, 581 / 1296],
  21: [125 / 216, 0, 91 / 216],
  12: [55 / 216, 0, 161 / 216],
  11: [15 / 36, 0, 21 / 36],
};
const chanceMemo = new Map();

// Chance to conquer when attacking with max dice until the target falls or only 1 troop is left.
// Filled bottom-up (no recursion) so huge stacks cannot overflow the call stack.
export function conquestChance(atkTroops, defTroops) {
  if (defTroops <= 0) return 1;
  if (atkTroops <= 1) return 0;
  const A = Math.min(atkTroops, 400);
  const D = Math.min(defTroops, 400);
  const key = A * 1000 + D;
  if (chanceMemo.has(key)) return chanceMemo.get(key);
  const P = Array.from({ length: A + 1 }, () => new Float64Array(D + 1));
  for (let a = 0; a <= A; a++) {
    P[a][0] = 1;
    for (let d = 1; d <= D; d++) {
      if (a <= 1) continue; // stays 0
      const ad = Math.min(3, a - 1);
      const dd = Math.min(2, d);
      const [win, split, lose] = ROLL_ODDS[`${ad}${dd}`];
      const lost = Math.min(ad, dd);
      P[a][d] =
        win * P[a][Math.max(0, d - lost)] +
        (split ? split * P[a - 1][d - 1] : 0) +
        lose * P[Math.max(0, a - lost)][d];
    }
  }
  const p = P[A][D];
  if (chanceMemo.size > 5000) chanceMemo.clear();
  chanceMemo.set(key, p);
  return p;
}

export function getTerritoryMeta(id) {
  return TERRITORIES.find((t) => t.id === id);
}

export function getTradeBonus(tradeCount) {
  if (tradeCount < TRADE_BONUSES.length) return TRADE_BONUSES[tradeCount];
  return 15 + (tradeCount - TRADE_BONUSES.length + 1) * 5;
}

export function isValidCardSet(cards) {
  if (!cards || cards.length !== 3) return false;
  const wilds = cards.filter((c) => c === 'WILD').length;
  if (wilds >= 1) return true;
  const unique = new Set(cards);
  return unique.size === 1 || unique.size === 3;
}

export function createInitialGameState(playerConfigs) {
  // playerConfigs: [{ id, name, colorIndex, isBot, peerId }]
  const players = playerConfigs.map((p, idx) => ({
    index: idx,
    id: p.id,
    name: p.name,
    colorIndex: p.colorIndex ?? idx,
    isBot: !!p.isBot,
    botLevel: p.isBot ? p.botLevel || 'normal' : null,
    peerId: p.peerId || null,
    cards: [],
    eliminated: false,
  }));

  const shuffledIds = shuffle(TERRITORIES.map((t) => t.id));
  const territories = {};
  shuffledIds.forEach((id, i) => {
    const ownerIdx = i % players.length;
    territories[id] = { owner: ownerIdx, troops: 1 };
  });

  // Phân bổ quân ban đầu đông đảo cho bản đồ 30 vùng (5 châu lục)
  const startingTroopsByCount = { 2: 48, 3: 42, 4: 36, 5: 32, 6: 28 };
  const totalStart = startingTroopsByCount[players.length] || 20;

  players.forEach((p, idx) => {
    const owned = Object.keys(territories).filter((id) => territories[id].owner === idx);
    let remaining = Math.max(0, totalStart - owned.length);
    while (remaining > 0) {
      const pick = owned[Math.floor(Math.random() * owned.length)];
      territories[pick].troops += 1;
      remaining--;
    }
  });

  const mapInfo = MAPS[ACTIVE_MAP_ID] || MAPS.sky;
  const state = {
    mapId: ACTIVE_MAP_ID,
    turn: 1,
    currentPlayerIndex: 0,
    phase: 'REINFORCE', // REINFORCE | ATTACK | FORTIFY | GAME_OVER
    reinforcementsLeft: 0,
    tradeCount: 0,
    conqueredThisTurn: false,
    pendingConquest: null, // { fromId, toId, minTroops, maxTroops }
    winnerIndex: null,
    players,
    territories,
    logs: [
      { type: 'info', text: `Trận chiến bắt đầu trên ${mapInfo.name} (${TERRITORIES.length} vùng đất)!` },
    ],
  };

  state.reinforcementsLeft = calculateReinforcements(state, 0);
  return state;
}

export function calculateReinforcements(state, playerIndex) {
  const ownedIds = Object.keys(state.territories).filter(
    (id) => state.territories[id].owner === playerIndex
  );
  if (ownedIds.length === 0) return 0;

  let base = Math.max(5, Math.floor(ownedIds.length / 2));
  for (const cont of CONTINENTS) {
    const contTerrs = TERRITORIES.filter((t) => t.continent === cont.id);
    if (contTerrs.every((t) => state.territories[t.id].owner === playerIndex)) {
      base += cont.bonus;
    }
  }
  return base;
}

export function getConnectedOwnedTerritories(state, startId, playerIndex) {
  const visited = new Set([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const curr = queue.shift();
    const meta = getTerritoryMeta(curr);
    if (!meta) continue;
    for (const nId of meta.neighbors) {
      if (!visited.has(nId) && state.territories[nId].owner === playerIndex) {
        visited.add(nId);
        queue.push(nId);
      }
    }
  }
  visited.delete(startId);
  return visited;
}

function addLog(state, text, type = 'info') {
  state.logs.unshift({ type, text });
  if (state.logs.length > 40) state.logs.length = 40;
}

function drawRandomCard() {
  if (Math.random() < 0.08) return 'WILD';
  return CARD_TYPES[Math.floor(Math.random() * CARD_TYPES.length)];
}

export function applyGameAction(state, playerIndex, action) {
  if (state.phase === 'GAME_OVER') return { ok: false, error: 'Trận đấu đã kết thúc.' };
  if (playerIndex !== state.currentPlayerIndex) {
    return { ok: false, error: 'Chưa tới lượt của bạn.' };
  }

  const player = state.players[playerIndex];

  if (action.type === 'PLACE_TROOPS') {
    if (state.phase !== 'REINFORCE') return { ok: false, error: 'Không phải pha Tăng Viện.' };
    if (player.cards.length >= 5) {
      return { ok: false, error: 'Bạn có từ 5 thẻ trở lên, hãy đổi thẻ trước!' };
    }
    const t = state.territories[action.territoryId];
    if (!t || t.owner !== playerIndex) return { ok: false, error: 'Đảo không thuộc quyền bạn.' };

    const amount = Math.min(action.amount || 1, state.reinforcementsLeft);
    if (amount <= 0) return { ok: false, error: 'Đã hết quân tăng viện.' };

    t.troops += amount;
    state.reinforcementsLeft -= amount;
    addLog(state, `${player.name} tăng +${amount} quân tại ${getTerritoryMeta(action.territoryId).name}.`, 'reinforce');

    if (state.reinforcementsLeft === 0) {
      state.phase = 'ATTACK';
    }
    return { ok: true, event: { type: 'PLACE', territoryId: action.territoryId, amount } };
  }

  if (action.type === 'TRADE_CARDS') {
    if (state.phase !== 'REINFORCE') return { ok: false, error: 'Chỉ đổi thẻ ở pha Tăng Viện.' };
    const indices = [...action.cardIndices].sort((a, b) => b - a);
    if (indices.length !== 3) return { ok: false, error: 'Cần chọn đúng 3 thẻ.' };
    const chosen = indices.map((i) => player.cards[i]);
    if (!isValidCardSet(chosen)) return { ok: false, error: 'Bộ 3 thẻ không hợp lệ.' };

    indices.forEach((i) => player.cards.splice(i, 1));
    const bonus = getTradeBonus(state.tradeCount);
    state.tradeCount += 1;
    state.reinforcementsLeft += bonus;
    addLog(state, `${player.name} đổi bộ thẻ nhận +${bonus} quân tăng viện!`, 'conquest');
    return { ok: true };
  }

  if (action.type === 'ATTACK') {
    if (state.phase !== 'ATTACK') return { ok: false, error: 'Không phải pha Tấn Công.' };
    if (state.pendingConquest) return { ok: false, error: 'Hãy điều quân vào đảo vừa chiếm.' };

    const from = state.territories[action.fromId];
    const to = state.territories[action.toId];
    const fromMeta = getTerritoryMeta(action.fromId);
    const toMeta = getTerritoryMeta(action.toId);

    if (!from || !to || from.owner !== playerIndex || to.owner === playerIndex) {
      return { ok: false, error: 'Mục tiêu tấn công không hợp lệ.' };
    }
    if (!fromMeta.neighbors.includes(action.toId)) {
      return { ok: false, error: 'Hai đảo không nối cầu với nhau.' };
    }
    if (from.troops < 2) {
      return { ok: false, error: 'Cần ít nhất 2 quân để tấn công.' };
    }

    const atkDiceCount = Math.min(3, Math.max(1, action.diceCount || 3), from.troops - 1);
    const defDiceCount = Math.min(2, to.troops);

    const atkRolls = Array.from({ length: atkDiceCount }, () => 1 + Math.floor(Math.random() * 6)).sort((a, b) => b - a);
    const defRolls = Array.from({ length: defDiceCount }, () => 1 + Math.floor(Math.random() * 6)).sort((a, b) => b - a);

    let atkLosses = 0;
    let defLosses = 0;
    const pairs = Math.min(atkRolls.length, defRolls.length);
    for (let i = 0; i < pairs; i++) {
      if (atkRolls[i] > defRolls[i]) defLosses++;
      else atkLosses++;
    }

    from.troops -= atkLosses;
    to.troops -= defLosses;

    const defPlayer = state.players[to.owner];
    let conquered = false;

    if (to.troops <= 0) {
      conquered = true;
      const oldOwnerIdx = to.owner;
      to.owner = playerIndex;
      to.troops = 0;
      state.conqueredThisTurn = true;

      const minMove = Math.min(atkDiceCount, from.troops - 1);
      const maxMove = from.troops - 1;

      if (minMove === maxMove) {
        from.troops -= minMove;
        to.troops = minMove;
      } else {
        state.pendingConquest = {
          fromId: action.fromId,
          toId: action.toId,
          minTroops: Math.max(1, minMove),
          maxTroops: maxMove,
        };
      }

      addLog(
        state,
        `${player.name} đánh bại ${defPlayer.name} và chiếm ${toMeta.name}!`,
        'conquest'
      );

      // Kiểm tra loại người chơi
      const oldStillHas = Object.values(state.territories).some((t) => t.owner === oldOwnerIdx);
      if (!oldStillHas) {
        state.players[oldOwnerIdx].eliminated = true;
        if (state.players[oldOwnerIdx].cards.length > 0) {
          player.cards.push(...state.players[oldOwnerIdx].cards);
          state.players[oldOwnerIdx].cards = [];
        }
        addLog(state, `${state.players[oldOwnerIdx].name} đã bị loại khỏi cuộc chơi!`, 'conquest');
      }

      // Kiểm tra chiến thắng toàn bản đồ
      const alive = state.players.filter((p) => !p.eliminated);
      if (alive.length === 1) {
        if (state.pendingConquest) {
          from.troops -= state.pendingConquest.minTroops;
          to.troops = state.pendingConquest.minTroops;
          state.pendingConquest = null;
        }
        state.phase = 'GAME_OVER';
        state.winnerIndex = playerIndex;
        addLog(state, `👑 ${player.name} đã thống trị toàn bộ Quần Đảo Bay!`, 'conquest');
      }
    } else {
      addLog(
        state,
        `${player.name} (${fromMeta.name}) ⚔️ ${defPlayer.name} (${toMeta.name}): Công -${atkLosses}, Thủ -${defLosses}.`,
        'combat'
      );
    }

    return {
      ok: true,
      event: {
        type: 'ATTACK_RESULT',
        fromId: action.fromId,
        toId: action.toId,
        atkName: player.name,
        defName: defPlayer.name,
        defOwnerIndex: state.players.indexOf(defPlayer), // chủ cũ của vùng bị đánh (trước khi bị chiếm)
        atkRolls,
        defRolls,
        atkLosses,
        defLosses,
        conquered,
      },
    };
  }

  if (action.type === 'CONFIRM_CONQUEST') {
    const pc = state.pendingConquest;
    if (!pc) return { ok: false, error: 'Không có giao tranh chờ đóng quân.' };
    const amount = Math.max(pc.minTroops, Math.min(pc.maxTroops, action.amount));
    state.territories[pc.fromId].troops -= amount;
    state.territories[pc.toId].troops = amount;
    state.pendingConquest = null;
    return { ok: true };
  }

  if (action.type === 'FORTIFY') {
    if (state.phase !== 'FORTIFY') return { ok: false, error: 'Không phải pha Điều Quân.' };
    const from = state.territories[action.fromId];
    const to = state.territories[action.toId];
    if (!from || !to || from.owner !== playerIndex || to.owner !== playerIndex) {
      return { ok: false, error: 'Hai đảo phải thuộc quyền của bạn.' };
    }
    const connected = getConnectedOwnedTerritories(state, action.fromId, playerIndex);
    if (!connected.has(action.toId)) {
      return { ok: false, error: 'Hai đảo không có đường nối liên thông.' };
    }
    const amount = Math.max(1, Math.min(from.troops - 1, action.amount));
    if (from.troops < 2) return { ok: false, error: 'Đảo nguồn cần ít nhất 2 quân.' };

    from.troops -= amount;
    to.troops += amount;
    const fromName = getTerritoryMeta(action.fromId).name;
    const toName = getTerritoryMeta(action.toId).name;
    addLog(
      state,
      `${player.name} điều ${amount} quân từ ${fromName} ➔ ${toName}.`,
      'fortify'
    );

    _advanceTurn(state);
    return {
      ok: true,
      event: {
        type: 'FORTIFY_RESULT',
        fromId: action.fromId,
        toId: action.toId,
        playerName: player.name,
        amount,
      },
    };
  }

  if (action.type === 'END_PHASE') {
    if (state.pendingConquest) return { ok: false, error: 'Hãy đóng quân vào đảo mới chiếm trước.' };
    if (state.phase === 'REINFORCE') {
      if (state.reinforcementsLeft > 0) {
        return { ok: false, error: 'Hãy đặt hết quân tăng viện trước.' };
      }
      state.phase = 'ATTACK';
      return { ok: true };
    }
    if (state.phase === 'ATTACK') {
      state.phase = 'FORTIFY';
      return { ok: true };
    }
    if (state.phase === 'FORTIFY') {
      _advanceTurn(state);
      return { ok: true, event: { type: 'TURN_CHANGE' } };
    }
  }

  return { ok: false, error: 'Hành động không hợp lệ.' };
}

function _advanceTurn(state) {
  const currPlayer = state.players[state.currentPlayerIndex];
  if (state.conqueredThisTurn && !currPlayer.eliminated) {
    currPlayer.cards.push(drawRandomCard());
    addLog(state, `${currPlayer.name} nhận 1 Thẻ Bài Chiến Thuật.`);
  }
  state.conqueredThisTurn = false;

  let next = (state.currentPlayerIndex + 1) % state.players.length;
  while (state.players[next].eliminated) {
    next = (next + 1) % state.players.length;
  }
  if (next <= state.currentPlayerIndex) {
    state.turn += 1;
  }

  state.currentPlayerIndex = next;
  state.phase = 'REINFORCE';
  state.reinforcementsLeft = calculateReinforcements(state, next);
  addLog(state, `--- Lượt của ${state.players[next].name} (+${state.reinforcementsLeft} quân) ---`);
}
