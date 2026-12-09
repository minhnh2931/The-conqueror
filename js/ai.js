import { TERRITORIES } from './mapData.js';
import { getTerritoryMeta, isValidCardSet, getConnectedOwnedTerritories } from './gameEngine.js';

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
