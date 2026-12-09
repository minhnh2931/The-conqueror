import { TERRITORIES, CONTINENTS } from './mapData.js';
import { getTerritoryMeta, isValidCardSet, getConnectedOwnedTerritories, conquestChance } from './gameEngine.js';

export const BOT_LEVELS = { easy: 'Dễ', normal: 'Vừa', hard: 'Khó' };

function findValidCardIndices(cards) {
  if (cards.length < 3) return null;
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      for (let k = j + 1; k < cards.length; k++) {
        if (isValidCardSet([cards[i], cards[j], cards[k]])) {
          return [i, j, k];
        }
      }
    }
  }
  return null;
}

/**
 * Trả về 1 hành động tiếp theo cho AI Bot dựa trên state hiện tại
 */
export function computeNextBotAction(state, botIndex) {
  const bot = state.players[botIndex];
  if (!bot || bot.eliminated || state.currentPlayerIndex !== botIndex) return null;
  const level = bot.botLevel || 'normal';
  if (level === 'easy') return easyAction(state, botIndex);
  if (level === 'hard') return hardAction(state, botIndex);
  return normalAction(state, botIndex);
}

function normalAction(state, botIndex) {
  const bot = state.players[botIndex];

  if (state.pendingConquest) {
    return {
      type: 'CONFIRM_CONQUEST',
      amount: Math.max(
        state.pendingConquest.minTroops,
        Math.floor(state.pendingConquest.maxTroops * 0.75)
      ),
    };
  }

  // 1. Pha Tăng Viện
  if (state.phase === 'REINFORCE') {
    const cardSet = findValidCardIndices(bot.cards);
    if (cardSet && (bot.cards.length >= 5 || Math.random() < 0.7)) {
      return { type: 'TRADE_CARDS', cardIndices: cardSet };
    }

    if (state.reinforcementsLeft > 0) {
      const owned = Object.keys(state.territories).filter(
        (id) => state.territories[id].owner === botIndex
      );
      // Ưu tiên đặt quân ở đảo biên giới giáp địch mạnh hoặc địch yếu để tấn công
      let bestId = owned[0];
      let bestScore = -999;

      for (const id of owned) {
        const meta = getTerritoryMeta(id);
        const enemyNeighbors = meta.neighbors.filter(
          (nId) => state.territories[nId].owner !== botIndex
        );
        if (enemyNeighbors.length === 0) continue;

        const minEnemy = Math.min(...enemyNeighbors.map((nId) => state.territories[nId].troops));
        const myTroops = state.territories[id].troops;
        const score = enemyNeighbors.length * 2 + (myTroops - minEnemy);
        if (score > bestScore) {
          bestScore = score;
          bestId = id;
        }
      }

      const amount = Math.min(state.reinforcementsLeft, Math.max(1, Math.ceil(state.reinforcementsLeft / 2)));
      return { type: 'PLACE_TROOPS', territoryId: bestId, amount };
    }

    return { type: 'END_PHASE' };
  }

  // 2. Pha Tấn Công
  if (state.phase === 'ATTACK') {
    let bestAttack = null;
    let bestAdvantage = 0;

    for (const t of TERRITORIES) {
      const from = state.territories[t.id];
      if (from.owner !== botIndex || from.troops < 3) continue;

      for (const nId of t.neighbors) {
        const to = state.territories[nId];
        if (to.owner === botIndex) continue;

        const adv = from.troops - to.troops;
        // Đánh khi có lợi thế rõ rệt (hoặc >= 2 quân hơn khi chưa chiếm được đảo nào trong lượt)
        const threshold = state.conqueredThisTurn ? 2 : 1;
        if (adv >= threshold && adv > bestAdvantage) {
          bestAdvantage = adv;
          bestAttack = {
            type: 'ATTACK',
            fromId: t.id,
            toId: nId,
            diceCount: Math.min(3, from.troops - 1),
          };
        }
      }
    }

    if (bestAttack) return bestAttack;
    return { type: 'END_PHASE' };
  }

  // 3. Pha Điều Quân
  if (state.phase === 'FORTIFY') {
    const owned = Object.keys(state.territories).filter(
      (id) => state.territories[id].owner === botIndex
    );

    // Tìm đảo nội địa (không giáp địch) có >= 2 quân để chuyển ra biên giới
    for (const fromId of owned) {
      const from = state.territories[fromId];
      if (from.troops < 2) continue;

      const meta = getTerritoryMeta(fromId);
      const isInterior = meta.neighbors.every((nId) => state.territories[nId].owner === botIndex);
      if (!isInterior) continue;

      const connected = getConnectedOwnedTerritories(state, fromId, botIndex);
      for (const toId of connected) {
        const toMeta = getTerritoryMeta(toId);
        const isBorder = toMeta.neighbors.some((nId) => state.territories[nId].owner !== botIndex);
        if (isBorder) {
          return {
            type: 'FORTIFY',
            fromId,
            toId,
            amount: from.troops - 1,
          };
        }
      }
    }

    return { type: 'END_PHASE' };
  }

  return null;
}

// ---------- Shared helpers ----------
const ownedBy = (state, idx) => Object.keys(state.territories).filter((id) => state.territories[id].owner === idx);
const enemyNeighbors = (state, id, idx) => getTerritoryMeta(id).neighbors.filter((n) => state.territories[n].owner !== idx);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------- Easy: scattered placement, timid and short attacks, rarely fortifies ----------
function easyAction(state, botIndex) {
  const bot = state.players[botIndex];
  if (state.pendingConquest) return { type: 'CONFIRM_CONQUEST', amount: state.pendingConquest.minTroops };

  if (state.phase === 'REINFORCE') {
    const cardSet = findValidCardIndices(bot.cards);
    if (cardSet && bot.cards.length >= 5) return { type: 'TRADE_CARDS', cardIndices: cardSet };
    if (state.reinforcementsLeft > 0) {
      const owned = ownedBy(state, botIndex);
      const border = owned.filter((id) => enemyNeighbors(state, id, botIndex).length);
      return { type: 'PLACE_TROOPS', territoryId: pick(border.length ? border : owned), amount: Math.ceil(state.reinforcementsLeft / 2) };
    }
    return { type: 'END_PHASE' };
  }

  if (state.phase === 'ATTACK') {
    // Stops early: each extra attack after a conquest only happens half the time
    if (state.conqueredThisTurn && Math.random() < 0.3) return { type: 'END_PHASE' };
    const options = [];
    for (const t of TERRITORIES) {
      const from = state.territories[t.id];
      if (from.owner !== botIndex || from.troops < 3) continue;
      for (const nId of t.neighbors) {
        const to = state.territories[nId];
        if (to.owner !== botIndex && from.troops - to.troops >= 2) {
          options.push({ type: 'ATTACK', fromId: t.id, toId: nId, diceCount: Math.min(2, from.troops - 1) });
        }
      }
    }
    return options.length ? pick(options) : { type: 'END_PHASE' };
  }

  return { type: 'END_PHASE' };
}

// ---------- Hard: plays for continents, weighs odds, guards borders ----------
function continentPlan(state, botIndex) {
  // Score each continent by how close the bot is to owning it and how cheap the rest is
  let best = null;
  for (const c of CONTINENTS) {
    const ids = TERRITORIES.filter((t) => t.continent === c.id).map((t) => t.id);
    const mine = ids.filter((id) => state.territories[id].owner === botIndex).length;
    const enemyTroops = ids.reduce((s, id) => s + (state.territories[id].owner === botIndex ? 0 : state.territories[id].troops), 0);
    if (mine === ids.length) continue;
    const score = (c.bonus * (mine + 1)) / ids.length / (1 + enemyTroops * 0.15);
    if (!best || score > best.score) best = { id: c.id, score };
  }
  return best?.id ?? null;
}

const continentOf = (id) => getTerritoryMeta(id).continent;

function completesContinent(state, botIndex, toId) {
  const cid = continentOf(toId);
  return TERRITORIES.every((t) => t.continent !== cid || t.id === toId || state.territories[t.id].owner === botIndex);
}

function breaksEnemyContinent(state, toId) {
  const owner = state.territories[toId].owner;
  const cid = continentOf(toId);
  return TERRITORIES.every((t) => t.continent !== cid || state.territories[t.id].owner === owner);
}

// Enemy troops pressing on a territory minus what sits there
const threat = (state, id, idx) =>
  enemyNeighbors(state, id, idx).reduce((s, n) => s + state.territories[n].troops, 0) - state.territories[id].troops;

function hardAction(state, botIndex) {
  const bot = state.players[botIndex];
  const owned = ownedBy(state, botIndex);
  const target = continentPlan(state, botIndex);

  if (state.pendingConquest) {
    const { fromId, minTroops, maxTroops } = state.pendingConquest;
    // Leave nothing behind when the source no longer touches an enemy
    const others = enemyNeighbors(state, fromId, botIndex).filter((n) => n !== state.pendingConquest.toId);
    const amount = others.length ? Math.max(minTroops, Math.floor(maxTroops * 0.6)) : maxTroops;
    return { type: 'CONFIRM_CONQUEST', amount };
  }

  if (state.phase === 'REINFORCE') {
    const cardSet = findValidCardIndices(bot.cards);
    if (cardSet) return { type: 'TRADE_CARDS', cardIndices: cardSet };
    if (state.reinforcementsLeft > 0) {
      let bestId = owned[0];
      let bestScore = -Infinity;
      for (const id of owned) {
        const enemies = enemyNeighbors(state, id, botIndex);
        if (!enemies.length) continue;
        // Scale-free scoring: odds of the best follow-up attack, plus guarding a continent already owned
        const own = state.territories[id].troops + state.reinforcementsLeft;
        let score = 0;
        for (const n of enemies) {
          let value = 1;
          if (continentOf(n) === target) value += 1.5;
          if (completesContinent(state, botIndex, n)) value += 3;
          if (breaksEnemyContinent(state, n)) value += 2;
          score = Math.max(score, conquestChance(own, state.territories[n].troops) * value);
        }
        const cid = continentOf(id);
        const heldCont = TERRITORIES.every((t) => t.continent !== cid || state.territories[t.id].owner === botIndex);
        if (heldCont) score += 1.5 + Math.min(2, Math.max(0, threat(state, id, botIndex)) / (own + 1));
        if (score > bestScore) {
          bestScore = score;
          bestId = id;
        }
      }
      return { type: 'PLACE_TROOPS', territoryId: bestId, amount: state.reinforcementsLeft };
    }
    return { type: 'END_PHASE' };
  }

  if (state.phase === 'ATTACK') {
    let best = null;
    for (const t of TERRITORIES) {
      const from = state.territories[t.id];
      if (from.owner !== botIndex || from.troops < 2) continue;
      for (const nId of t.neighbors) {
        const to = state.territories[nId];
        if (to.owner === botIndex) continue;
        const p = conquestChance(from.troops, to.troops);
        let value = 1;
        if (continentOf(nId) === target) value += 1.5;
        if (completesContinent(state, botIndex, nId)) value += 3;
        if (breaksEnemyContinent(state, nId)) value += 2;
        if (ownedBy(state, to.owner).length === 1) value += 4; // knock a player out
        const need = value >= 4 ? 0.45 : state.conqueredThisTurn ? 0.7 : 0.55;
        if (p < need) continue;
        const score = p * value;
        if (!best || score > best.score) {
          best = { score, action: { type: 'ATTACK', fromId: t.id, toId: nId, diceCount: Math.min(3, from.troops - 1) } };
        }
      }
    }
    return best ? best.action : { type: 'END_PHASE' };
  }

  if (state.phase === 'FORTIFY') {
    // Move the biggest idle stack to the most threatened reachable border
    let best = null;
    for (const fromId of owned) {
      const from = state.territories[fromId];
      if (from.troops < 3 || enemyNeighbors(state, fromId, botIndex).length) continue;
      for (const toId of getConnectedOwnedTerritories(state, fromId, botIndex)) {
        if (!enemyNeighbors(state, toId, botIndex).length) continue;
        const score = from.troops + threat(state, toId, botIndex);
        if (!best || score > best.score) best = { score, action: { type: 'FORTIFY', fromId, toId, amount: from.troops - 1 } };
      }
    }
    return best ? best.action : { type: 'END_PHASE' };
  }

  return null;
}
