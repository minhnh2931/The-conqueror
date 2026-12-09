// Bot self-play stats per continent: node tools/bot_selfplay.mjs <mapId> [games]
import { loadMapGeo, setActiveMap, CONTINENTS, TERRITORIES } from '../js/mapData.js';
import { createInitialGameState, applyGameAction } from '../js/gameEngine.js';
import { computeNextBotAction } from '../js/ai.js';
const mapId = process.argv[2], N = +process.argv[3] || 200;
await loadMapGeo(mapId);
setActiveMap(mapId);
const conts = CONTINENTS.map(c => ({ ...c, ids: TERRITORIES.filter(t => t.continent === c.id).map(t => t.id) }));
const st = Object.fromEntries(conts.map(c => [c.id, { held: 0, caps: 0, keptTurns: 0, winnerHeld: 0 }]));
let lens = [], unfinished = 0, samples = 0;
for (let g = 0; g < N; g++) {
  const s = createInitialGameState([0,1,2,3].map(i => ({ id: 'b'+i, name: 'B'+i, isBot: true })));
  const owner = {}; const since = {};
  let steps = 0, lastTurnKey = -1;
  while (s.phase !== 'GAME_OVER' && s.turn < 300 && steps < 200000) {
    const a = computeNextBotAction(s, s.currentPlayerIndex);
    if (!a) break;
    const r = applyGameAction(s, s.currentPlayerIndex, a); steps++;
    if (!r.ok) { applyGameAction(s, s.currentPlayerIndex, { type: 'END_PHASE' }); }
    const key = s.turn * 10 + s.currentPlayerIndex;
    if (key !== lastTurnKey) {
      lastTurnKey = key; samples++;
      for (const c of conts) {
        const o = s.territories[c.ids[0]].owner;
        const full = c.ids.every(id => s.territories[id].owner === o) ? o : -1;
        if (full >= 0) st[c.id].held++;
        if (full !== owner[c.id]) {
          if (owner[c.id] >= 0 && owner[c.id] !== undefined) st[c.id].keptTurns += samples - since[c.id];
          if (full >= 0) { st[c.id].caps++; since[c.id] = samples; }
          owner[c.id] = full;
        }
      }
    }
  }
  if (s.phase === 'GAME_OVER') lens.push(s.turn); else unfinished++;
  for (const c of conts) if (owner[c.id] === s.winnerIndex && s.winnerIndex != null) st[c.id].winnerHeld++;
}
lens.sort((a,b)=>a-b);
console.log(mapId, 'games', N, 'unfinished', unfinished, 'medianTurns', lens[lens.length>>1]);
for (const c of conts) { const x = st[c.id]; console.log(c.id.padEnd(10), 'n', String(c.ids.length).padStart(2), 'bonus', c.bonus, 'held%', (100*x.held/samples).toFixed(1).padStart(5), 'caps/game', (x.caps/N).toFixed(2), 'avgKeep', x.caps ? (x.keptTurns/x.caps).toFixed(1) : '-'); }
