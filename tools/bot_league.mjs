// Bot difficulty check: node tools/bot_league.mjs <mapId> <games> <lvl,lvl,lvl,lvl>
import { loadMapGeo, setActiveMap } from '../js/mapData.js';
import { createInitialGameState, applyGameAction } from '../js/gameEngine.js';
import { computeNextBotAction } from '../js/ai.js';
const [mapId = 'world', N = 100, lineup = 'hard,normal,normal,easy'] = process.argv.slice(2);
await loadMapGeo(mapId);
setActiveMap(mapId);
const levels = lineup.split(',');
const wins = {}, seats = {};
let draws = 0, turns = 0;
for (let g = 0; g < +N; g++) {
  const order = levels.map((_, i) => levels[(i + g) % levels.length]); // rotate seats
  const s = createInitialGameState(order.map((lv, i) => ({ id: 'b' + i, name: lv + i, isBot: true, botLevel: lv })), { cardMode: process.env.CARDS || 'escalating' });
  let steps = 0;
  while (s.phase !== 'GAME_OVER' && s.turn < 300 && steps++ < 300000) {
    const a = computeNextBotAction(s, s.currentPlayerIndex);
    if (!a) break;
    if (!applyGameAction(s, s.currentPlayerIndex, a).ok) applyGameAction(s, s.currentPlayerIndex, { type: 'END_PHASE' });
  }
  order.forEach((lv) => (seats[lv] = (seats[lv] || 0) + 1));
  if (s.phase === 'GAME_OVER') { const lv = order[s.winnerIndex]; wins[lv] = (wins[lv] || 0) + 1; turns += s.turn; } else draws++;
}
const done = N - draws;
console.log(mapId, lineup, 'games', N, 'unfinished', draws, 'avgTurns', (turns / Math.max(1, done)).toFixed(1));
for (const lv of Object.keys(seats)) console.log(' ', lv.padEnd(7), 'win rate per bot', ((100 * (wins[lv] || 0)) / seats[lv]).toFixed(1) + '%', '(fair ' + (100 / levels.length).toFixed(0) + '%)');
