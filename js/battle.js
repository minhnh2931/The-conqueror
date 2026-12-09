import * as THREE from 'three';

// Điều phối 1 trận giao tranh có thời lượng: tung xúc xắc 3D → hai đạo quân xông vào → đấu tay đôi
// theo hàng → lính ngã rải rác đúng số quân mất → bên thắng ở lại ăn mừng, bên thua rút chạy.
// Kết quả đã do xúc xắc quyết định (gameEngine); ở đây chỉ diễn lại cho đẹp.

// Mốc thời gian (giây) ở tốc độ 1x
const T = {
  diceLand: 1.0, // xúc xắc chạm đất
  diceCompare: 1.25, // bắt đầu so từng cặp
  spawn: 0.35, // hai đạo quân xuất phát
  engage: 1.0, // thời gian xông tới điểm chạm trán
  deathsFrom: 2.3, // khoảng thời gian lính lần lượt ngã
  deathsTo: 4.4,
  resolve: 4.75, // phân thắng bại: bên thắng ăn mừng, bên thua rút
  diceFade: 5.6,
  end: 6.1,
};

// Mặt xúc xắc theo thứ tự vật liệu của BoxGeometry: +X, -X, +Y, -Y, +Z, -Z (mặt đối diện cộng = 7)
const FACE_VALUES = [2, 5, 1, 6, 3, 4];
// Quaternion đưa mặt có giá trị v lên trên (+Y)
const UP_QUAT = {
  1: new THREE.Quaternion(),
  6: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI),
  2: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2),
  5: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2),
  3: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
  4: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2),
};
const PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

const faceTexCache = new Map();
function faceTexture(value, bodyHex) {
  const key = `${value}_${bodyHex}`;
  if (faceTexCache.has(key)) return faceTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const col = new THREE.Color(bodyHex);
  g.fillStyle = '#' + col.getHexString();
  g.fillRect(0, 0, 128, 128);
  // viền tối nhẹ cho cạnh xúc xắc
  g.strokeStyle = 'rgba(0,0,0,0.28)';
  g.lineWidth = 10;
  g.strokeRect(0, 0, 128, 128);
  const light = col.getHSL({}).l > 0.6;
  g.fillStyle = light ? '#1e293b' : '#ffffff';
  for (const [x, y] of PIPS[value]) {
    g.beginPath();
    g.arc(x * 128, y * 128, value === 1 ? 15 : 11.5, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceTexCache.set(key, tex);
  return tex;
}

function makeDie(bodyHex, size) {
  const mats = FACE_VALUES.map(
    (v) => new THREE.MeshStandardMaterial({ map: faceTexture(v, bodyHex), roughness: 0.35, metalness: 0.05 })
  );
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mats);
  mesh.castShadow = true;
  return mesh;
}

const easeOut = (t) => 1 - (1 - t) ** 3;

export class BattleDirector {
  /** @param {import('./scene3d.js').IslandScene3D} world */
  constructor(world) {
    this.world = world;
    this.battles = [];
  }

  /**
   * Bắt đầu trận. Trả về thời lượng (ms) để game chờ trước khi đi nước tiếp.
   * outcome: { atkRolls, defRolls, atkLosses, defLosses, conquered, atkTroopsBefore, defTroopsBefore }
   */
  start(fromId, toId, atkColor, defColor, outcome, speed = 1) {
    const w = this.world;
    const au = w.animUnits;
    const A = w.islandMeshes.get(fromId);
    const D = w.islandMeshes.get(toId);
    if (!A || !D || !au || !au.isReady()) return 0;

    const k = 1 / speed; // hệ số thời gian
    const b = {
      t: 0, k, events: [], dice: [], units: [], fromId, toId,
      ground: w._groundFnBetween(A, D),
    };
    const at = (sec, fn) => b.events.push({ at: sec * k, fn });

    const pA = new THREE.Vector3(A.centroid.x, 0, A.centroid.z);
    const pD = new THREE.Vector3(D.centroid.x, 0, D.centroid.z);
    const mid = pA.clone().add(pD).multiplyScalar(0.5);
    const dir = pD.clone().sub(pA).normalize();
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);

    const atkRolls = outcome.atkRolls?.length ? outcome.atkRolls : [1 + Math.floor(Math.random() * 6)];
    const defRolls = outcome.defRolls?.length ? outcome.defRolls : [1 + Math.floor(Math.random() * 6)];
    const atkLosses = outcome.atkLosses ?? 0;
    const defLosses = outcome.defLosses ?? 0;
    const conquered = !!outcome.conquered;
    // Bên thắng: chiếm đất → công; nếu không thì bên mất ít hơn; hoà → cả hai lùi về thế thủ
    const winner = conquered || defLosses > atkLosses ? 'atk' : atkLosses > defLosses ? 'def' : 'draw';

    // Giữ nguyên số quân/màu cũ trên huy hiệu tới khi trận kết thúc
    w.holdTerritories([fromId, toId]);
    const badgeTick = (item, before) => {
      let shown = before;
      return () => {
        shown = Math.max(0, shown - 1);
        item.troopBadgeEl.textContent = String(shown);
        item.troopBadgeEl.classList.remove('pop-gain');
        void item.troopBadgeEl.offsetWidth;
        item.troopBadgeEl.classList.add('pop-gain');
      };
    };
    const atkBefore = outcome.atkTroopsBefore ?? Number(A.troopBadgeEl.textContent);
    const defBefore = outcome.defTroopsBefore ?? Number(D.troopBadgeEl.textContent);
    const tickAtk = badgeTick(A, atkBefore);
    const tickDef = badgeTick(D, defBefore);

    // ---------- 1) Xúc xắc 3D ----------
    // big geo boards are viewed from further away: scale the 3D dice up so they stay readable
    const ds = (b.ds = w.overviewDist ? THREE.MathUtils.clamp(w.overviewDist / 70, 1, 2.4) : 1);
    const dieSize = 0.46 * ds;
    const diceBase = mid.clone().addScaledVector(perp, 2.9 + (ds - 1) * 1.2);
    const placeDice = (rolls, side, color) =>
      rolls.map((v, j) => {
        const mesh = makeDie(color, dieSize);
        const land = diceBase.clone().addScaledVector(perp, j * 0.62 * ds).addScaledVector(dir, side * 0.42 * ds);
        const from = land.clone().addScaledVector(dir, side * 1.6 * ds);
        const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
        const die = {
          mesh, value: v, land, from, side,
          finalQ: yaw.multiply(UP_QUAT[v].clone()),
          spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          spin: 14 + Math.random() * 8,
          delay: j * 0.08 * k,
          state: 'roll',
        };
        mesh.position.copy(from);
        w.scene.add(mesh);
        b.dice.push(die);
        return die;
      });
    const atkDice = placeDice(atkRolls, -1, atkColor);
    const defDice = placeDice(defRolls, 1, 0xf8fafc);
    for (const d of defDice) {
      // xúc xắc bên thủ: thân trắng, viền màu phe
      d.mesh.material.forEach((m) => m.emissive.setHex(defColor).multiplyScalar(0.08));
    }

    // So từng cặp: viên thắng sáng vàng nhấp nháy, viên thua tối đi
    const pairs = Math.min(atkDice.length, defDice.length);
    for (let j = 0; j < pairs; j++) {
      at(T.diceCompare + j * 0.4, () => {
        const a = atkDice[j];
        const d = defDice[j];
        const atkWins = a.value > d.value;
        const [win, lose] = atkWins ? [a, d] : [d, a];
        win.state = 'win';
        lose.state = 'lose';
        lose.mesh.material.forEach((m) => m.color.setScalar(0.45));
        const p = win.mesh.position.clone();
        w._spawnBurst(p.add(new THREE.Vector3(0, 0.3, 0)), 0xfacc15);
        if (w.pixelVfx) w.pixelVfx.spawn('slash', lose.mesh.position.clone().add(new THREE.Vector3(0, 0.4, 0)));
      });
    }
    // Xúc xắc thừa (không có cặp) mờ đi
    for (const d of [...atkDice.slice(pairs), ...defDice.slice(pairs)]) {
      at(T.diceCompare + pairs * 0.4, () => d.mesh.material.forEach((m) => m.color.setScalar(0.7)));
    }
    at(T.diceFade, () => b.dice.forEach((d) => (d.state = 'fade')));

    // ---------- 2) Hai đạo quân ----------
    const nA = Math.min(4, atkRolls.length + 1);
    const nD = Math.min(4, defRolls.length + 1);
    const typesA = w._squadTypes(A, nA, atkBefore);
    const typesD = w._squadTypes(D, nD, defBefore);
    const lanes = Math.max(nA, nD);
    const laneOff = (i, n) => (i - (n - 1) / 2) * (lanes > 3 ? 0.85 : 1.0);

    const deadA = Math.min(nA, atkLosses);
    const deadD = conquered ? nD : Math.min(nD, defLosses);
    // Thời điểm từng lính ngã (rải đều trong khoảng giao chiến, xen kẽ hai bên)
    const deathTimes = (count, phase) =>
      Array.from({ length: count }, (_, i) => T.deathsFrom + ((i + phase) / Math.max(1, count)) * (T.deathsTo - T.deathsFrom) * 0.92);

    const squads = [
      { n: nA, types: typesA, variant: 'knight', color: atkColor, home: pA, side: -1, dead: deadA, times: deathTimes(deadA, 0), tick: tickAtk, wins: winner === 'atk' },
      { n: nD, types: typesD, variant: 'barbarian', color: defColor, home: pD, side: 1, dead: deadD, times: deathTimes(deadD, 0.5), tick: tickDef, wins: winner === 'def' },
    ];

    for (const sq of squads) {
      // Bộ binh ngã trước, kỵ/pháo sau
      const order = sq.types.map((_, i) => i).sort((x, y) => (sq.types[x] === 'infantry' ? 0 : 1) - (sq.types[y] === 'infantry' ? 0 : 1));
      sq.types.forEach((type, i) => {
        const lane = laneOff(i, sq.n);
        const start = sq.home.clone().addScaledVector(perp, lane);
        const foe = sq.side < 0 ? pD : pA;
        const u = au.spawn(type === 'infantry' ? sq.variant : type, sq.color, start, foe);
        if (!u) return;
        u.groundFn = b.ground;
        b.units.push(u);
        const facing = mid.clone().addScaledVector(perp, lane);

        if (type === 'artillery') {
          au.schedule(u, (T.spawn + 0.2) * k, () => au.startAttack(u, foe.clone().addScaledVector(perp, lane * 0.4)));
        } else {
          const meet = mid.clone().addScaledVector(dir, sq.side * 0.42).addScaledVector(perp, lane);
          const speed = start.distanceTo(meet) / (T.engage * k);
          au.schedule(u, (T.spawn + i * 0.07) * k, () => au.moveTo(u, meet, speed, 'run', () => au.startAttack(u, facing)));
          // Thỉnh thoảng trúng đòn rồi đánh tiếp
          const hits = 1 + Math.floor(Math.random() * 2);
          for (let h = 0; h < hits; h++) {
            au.schedule(u, (T.deathsFrom - 0.5 + Math.random() * 2.2) * k, () => {
              if (!u.dead && u.state === 'attack') au.setState(u, 'hit');
            });
          }
        }

        const deathIdx = order.indexOf(i);
        if (deathIdx < sq.dead) {
          au.schedule(u, sq.times[deathIdx] * k, () => {
            au.die(u);
            sq.tick();
          });
        } else {
          // Người sống sót: thắng thì ăn mừng tại chỗ, thua thì rút về, hoà thì lùi lại thế thủ
          au.schedule(u, (T.resolve + i * 0.1) * k, () => {
            if (u.dead) return;
            if (sq.wins) au.cheer(u);
            else if (winner === 'draw') au.setState(u, 'guard');
            else au.moveTo(u, start, start.distanceTo(u.root.position) / (1.0 * k) + 0.01, 'run', () => au.remove(u, 0.3));
          });
        }
        au.schedule(u, T.end * k, () => au.remove(u));
      });
    }

    // Hiệu ứng: lửa ở đất bị chiếm / chớp sáng khi phân thắng bại
    at(T.resolve, () => {
      const target = winner === 'atk' ? D : A;
      if (w.pixelVfx && conquered) w.pixelVfx.spawn('fire', new THREE.Vector3(target.centroid.x, target.group.position.y + 1.1, target.centroid.z));
      w.spotlightAction?.(winner === 'def' ? fromId : toId, winner === 'atk' ? 0xfacc15 : 0x38bdf8, false, false);
    });
    at(T.end - 0.2, () => w.releaseTerritories([fromId, toId]));

    this.battles.push(b);
    return T.end * k * 1000;
  }

  update(dt) {
    for (let i = this.battles.length - 1; i >= 0; i--) {
      const b = this.battles[i];
      b.t += dt;
      for (let e = b.events.length - 1; e >= 0; e--) {
        if (b.t >= b.events[e].at) b.events.splice(e, 1)[0].fn();
      }
      const landT = T.diceLand * b.k;
      for (const d of b.dice) {
        const t = Math.max(0, b.t - d.delay);
        const m = d.mesh;
        const gy = b.ground(d.land.x, d.land.z) + 0.23 * (b.ds || 1);
        if (t < landT) {
          // bay vòng cung từ phía phe mình rồi rơi xuống, lăn tròn, xoay dần về mặt đã gieo
          const u = t / landT;
          m.position.lerpVectors(d.from, d.land, easeOut(u));
          m.position.y = gy + (Math.sin(Math.min(1, u * 1.15) * Math.PI) * 2.2 + (1 - u) * 0.6) * (b.ds || 1);
          const spinQ = new THREE.Quaternion().setFromAxisAngle(d.spinAxis, d.spin * (1 - u) * (1 - u) * 1.5);
          m.quaternion.copy(spinQ.multiply(d.finalQ.clone()));
          m.quaternion.slerp(d.finalQ, Math.max(0, (u - 0.55) / 0.45));
        } else {
          // nảy nhẹ sau khi chạm đất
          const s = t - landT;
          m.position.copy(d.land);
          m.position.y = gy + Math.abs(Math.sin(s * 14)) * 0.12 * Math.exp(-s * 6);
          m.quaternion.copy(d.finalQ);
          if (d.state === 'win') m.position.y += 0.1 + Math.sin(b.t * 9) * 0.05;
          if (d.state === 'win') m.material.forEach((mt) => mt.emissive.setHex(0xfacc15).multiplyScalar(0.25 + 0.2 * Math.sin(b.t * 9)));
        }
        if (d.state === 'fade') {
          m.scale.multiplyScalar(Math.max(0, 1 - dt * 5));
        }
      }
      if (b.t >= T.end * b.k + 0.3) {
        for (const d of b.dice) {
          d.mesh.parent?.remove(d.mesh);
          d.mesh.geometry.dispose();
          d.mesh.material.forEach((m) => m.dispose());
        }
        this.battles.splice(i, 1);
      }
    }
  }

  /** Huỷ mọi trận đang diễn (khi dựng lại bản đồ). */
  clear() {
    for (const b of this.battles) for (const d of b.dice) d.mesh.parent?.remove(d.mesh);
    this.battles = [];
  }
}
