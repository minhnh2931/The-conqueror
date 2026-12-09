import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 3 quân chủng có hoạt ảnh (dùng khi xông trận / hành quân):
//  - infantry  (Bộ Binh):   KayKit Knight / Barbarian (CC0, Kay Lousberg) — ~75 clip có sẵn
//  - cavalry   (Kỵ Binh):   ngựa horse.glb (có xương, 13 clip) + Knight cưỡi (chân ngồi, thân trên chém riêng)
//  - artillery (Pháo Binh): máy bắn đá catapult.glb + lính Barbarian nạp đạn, đạn đá bay vòng cung
// Trạng thái chung: idle | walk | run | attack | guard | hit | die | cheer

const ASSETS = {
  knight: { url: 'assets/kaykit/characters/Knight.glb', type: 'char', height: 1.15,
    hide: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword'], cape: 'Knight_Cape' },
  barbarian: { url: 'assets/kaykit/characters/Barbarian.glb', type: 'char', height: 1.15,
    hide: ['1H_Axe_Offhand', '2H_Axe', 'Mug'], cape: 'Barbarian_Cape' },
  horse: { url: 'assets/models/horse.glb', type: 'animal', height: 1.3 },
  catapult: { url: 'assets/models/catapult.glb', type: 'static', height: 1.25 },
};

const ATTACKS = {
  knight: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Stab'],
  barbarian: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Slice_Diagonal'],
};
const CHAR_CLIPS = { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', guard: 'Blocking', hit: 'Hit_A', cheer: 'Cheer' };
const HORSE_CLIPS = { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: ['Attack_Kick', 'Attack_Headbutt'], hit: 'Idle_HitReact_Left',
  die: 'Death', cheer: 'Idle_2', guard: 'Idle_Headlow' };

// Vị trí yên ngựa / chỗ đứng lính pháo so với gốc unit (đã hiệu chỉnh bằng ảnh chụp)
export const RIG_TUNING = {
  horseYaw: 0, // horse.glb đã nhìn về +Z
  // Tư thế Sit_Chair đẩy hông ra sau ~0.46 và cao ~0.2 so với gốc → bù để hông nằm giữa lưng ngựa (z≈-0.05, y≈0.88)
  seat: new THREE.Vector3(0, 0.68, 0.41),
  riderScale: 0.9,
  catapultYaw: Math.PI, // gầu ném của catapult.glb nằm ở +Z (phía sau) → xoay để bắn về +Z
  crewOffset: new THREE.Vector3(0.85, 0, -0.4),
};

const LOWER_BONE = /^(root|hips|upperleg|lowerleg|foot|toes|kneeIK|heelIK|IK-|control-)/;
const ONCE = /Attack|Death|Hit|Cheer|Throw|Interact|Block_Hit|Spellcast_Shoot/;

export const UNIT_TYPES = ['infantry', 'cavalry', 'artillery'];

/**
 * Gộp thân (6 SkinnedMesh chung xương) + vũ khí/khiên/mũ (mesh cứng gắn vào xương) thành 1 SkinnedMesh
 * → mỗi lính chỉ còn 2 lệnh vẽ (thân + áo choàng nhuộm màu phe) thay vì ~10. Mesh cứng được gán
 * trọng số 1 vào xương cha của nó, toạ độ đổi sang không gian bind:
 *   v' = BM⁻¹ · IB⁻¹ · boneWorld⁻¹ · BM · SW⁻¹ · MW · v
 */
function mergeCharacter(root, capeName) {
  root.updateMatrixWorld(true);
  const skinned = [];
  const rigid = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isSkinnedMesh) skinned.push(o);
    else if (o.name !== capeName) rigid.push(o);
  });
  if (skinned.length === 0) return;
  const base = skinned[0];
  const sk = base.skeleton;
  if (!skinned.every((m) => m.skeleton === sk && m.material.map === base.material.map && m.bindMatrix.equals(base.bindMatrix) && m.matrixWorld.equals(base.matrixWorld))) return;
  if (!rigid.every((m) => m.material.map === base.material.map)) return;

  const IdxArr = base.geometry.attributes.skinIndex.array.constructor;
  const geos = skinned.map((m) => {
    const g = m.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  const swInv = base.matrixWorld.clone().invert();
  for (const m of rigid) {
    let bone = m.parent;
    while (bone && !bone.isBone) bone = bone.parent;
    const bi = sk.bones.indexOf(bone);
    if (bi < 0) return; // không gộp được thì giữ nguyên
    const xf = new THREE.Matrix4()
      .copy(base.bindMatrixInverse)
      .multiply(sk.boneInverses[bi].clone().invert())
      .multiply(bone.matrixWorld.clone().invert())
      .multiply(base.bindMatrix)
      .multiply(swInv)
      .multiply(m.matrixWorld);
    const g = m.geometry.clone();
    g.applyMatrix4(xf);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count;
    const idx = new IdxArr(n * 4);
    const w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      idx[i * 4] = bi;
      w[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    geos.push(g);
  }
  // Đồng nhất kiểu mảng skinWeight (glTF có thể lưu dạng chuẩn hoá Uint8/Uint16)
  for (const g of geos) {
    const sw = g.attributes.skinWeight;
    if (!(sw.array instanceof Float32Array)) {
      const f = new Float32Array(sw.count * 4);
      for (let i = 0; i < sw.count; i++) for (let c = 0; c < 4; c++) f[i * 4 + c] = sw.getComponent(i, c);
      g.setAttribute('skinWeight', new THREE.BufferAttribute(f, 4));
    }
    if (!g.index) return;
  }
  const merged = mergeGeometries(geos, false);
  if (!merged) return;
  const mesh = new THREE.SkinnedMesh(merged, base.material);
  mesh.name = 'merged_body';
  mesh.position.copy(base.position);
  mesh.quaternion.copy(base.quaternion);
  mesh.scale.copy(base.scale);
  base.parent.add(mesh);
  mesh.bind(sk, base.bindMatrix);
  for (const m of [...skinned, ...rigid]) m.parent.remove(m);
}

export class AnimatedUnitManager {
  constructor(scene) {
    this.scene = scene;
    this.templates = {};
    this.units = [];
    this.projectiles = [];
    this.onReady = null;
    const loader = new GLTFLoader();

    for (const [key, def] of Object.entries(ASSETS)) {
      loader.load(
        def.url,
        (gltf) => {
          const root = gltf.scene;
          for (const n of def.hide || []) {
            const o = root.getObjectByName(n);
            if (o) o.parent.remove(o);
          }
          if (def.type === 'char') mergeCharacter(root, def.cape);
          const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
          root.scale.multiplyScalar(size.y > 1e-4 ? def.height / size.y : 1);
          const box = new THREE.Box3().setFromObject(root);
          const c = box.getCenter(new THREE.Vector3());
          root.position.set(-c.x, -box.min.y, -c.z);
          root.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.frustumCulled = false; // SkinnedMesh co giãn theo xương → tránh bị cắt mất khi đang chạy
            }
          });
          const wrap = new THREE.Group();
          wrap.add(root);
          const clips = new Map();
          for (const a of gltf.animations) if (!a.name.includes('|')) clips.set(a.name, a);
          if (def.type === 'char') {
            // Tách clip thân trên / thân dưới để lính cưỡi ngựa vừa ngồi vừa chém
            for (const a of gltf.animations) {
              const bone = (t) => t.name.split('.').slice(0, -1).join('.');
              clips.set(`${a.name}|upper`, new THREE.AnimationClip(`${a.name}|upper`, a.duration, a.tracks.filter((t) => !LOWER_BONE.test(bone(t)))));
              clips.set(`${a.name}|lower`, new THREE.AnimationClip(`${a.name}|lower`, a.duration, a.tracks.filter((t) => LOWER_BONE.test(bone(t)))));
            }
          }
          this.templates[key] = { scene: wrap, clips, skinned: def.type !== 'static' };
          this._loaded(key);
        },
        undefined,
        (err) => {
          console.warn(`Animated unit load err (${key}):`, err);
          if (this.onError) this.onError(key, def.url, err);
        }
      );
    }
  }

  _loaded() {
    const total = Object.keys(ASSETS).length;
    const done = Object.keys(this.templates).length;
    if (this.onProgress) this.onProgress(done, total);
    if (this.onReady && this.isReady()) this.onReady();
  }

  /** type: infantry|cavalry|artillery (hoặc 'knight'/'barbarian' = bộ binh kiểu đó). */
  isReady(type) {
    const need = {
      infantry: ['knight', 'barbarian'], knight: ['knight'], barbarian: ['barbarian'],
      cavalry: ['knight', 'horse'], artillery: ['barbarian', 'catapult'],
    };
    const keys = type ? need[type] || [type] : Object.keys(ASSETS);
    return keys.every((k) => this.templates[k]);
  }

  /**
   * Tạo 1 đơn vị. opts.parent: gắn vào group khác (lính đồn trú), opts.variant: 'knight'|'barbarian' cho bộ binh.
   */
  spawn(type, teamColorHex, pos, lookAt, opts = {}) {
    if (type === 'knight' || type === 'barbarian') {
      opts = { ...opts, variant: type };
      type = 'infantry';
    }
    if (!this.isReady(type === 'infantry' ? opts.variant || 'knight' : type)) return null;

    const root = new THREE.Group();
    const body = new THREE.Group(); // nhận chuyển động thủ tục (lắc, chồm, đổ)
    root.add(body);
    const u = {
      type, root, body, parts: {}, state: '', stateTime: 0, time: 0, color: teamColorHex,
      move: null, events: [], groundFn: null, removing: 0, dead: false,
      attackTarget: null, fireTimer: 0, recoil: 0, garrison: !!opts.garrison,
    };

    if (type === 'infantry') {
      const v = opts.variant || 'knight';
      u.parts.main = this._makePart(v, teamColorHex, body);
    } else if (type === 'cavalry') {
      u.parts.mount = this._makePart('horse', teamColorHex, body);
      u.parts.mount.obj.rotation.y = RIG_TUNING.horseYaw;
      const rider = this._makePart('knight', teamColorHex, body);
      rider.obj.position.copy(RIG_TUNING.seat);
      rider.obj.scale.multiplyScalar(RIG_TUNING.riderScale);
      rider.seated = true;
      u.parts.rider = rider;
    } else if (type === 'artillery') {
      const cat = this.templates.catapult.scene.clone();
      cat.rotation.y = RIG_TUNING.catapultYaw;
      u.catapult = cat;
      body.add(cat);
      const crew = this._makePart('barbarian', teamColorHex, body);
      crew.obj.position.copy(RIG_TUNING.crewOffset);
      u.parts.crew = crew;
    }

    const r = type === 'infantry' ? 0.32 : 0.55;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.72, r, 24),
      new THREE.MeshBasicMaterial({ color: teamColorHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    root.add(ring);
    u.ring = ring;

    root.position.copy(pos);
    if (lookAt) this._face(root, lookAt);
    (opts.parent || this.scene).add(root);
    this.setState(u, 'idle');
    // Lệch pha hoạt ảnh để cả đội không cử động y hệt nhau
    for (const p of Object.values(u.parts)) p.mixer.update(Math.random() * 2);
    this.units.push(u);
    return u;
  }

  _makePart(key, teamColorHex, parent) {
    const tpl = this.templates[key];
    const obj = tpl.skinned ? SkeletonUtils.clone(tpl.scene) : tpl.scene.clone();
    const capeName = ASSETS[key].cape;
    if (capeName) {
      const cape = obj.getObjectByName(capeName);
      cape?.traverse((c) => {
        if (c.isMesh) {
          c.material = c.material.clone();
          c.material.color.setHex(teamColorHex);
        }
      });
    }
    parent.add(obj);
    const part = { key, obj, mixer: new THREE.AnimationMixer(obj), clips: tpl.clips, layers: {}, seated: false };
    part.mixer.addEventListener('finished', (e) => this._onFinished(part, e.action));
    return part;
  }

  _play(part, clipName, layer = 'full', { fade = 0.18, timeScale = 1, once } = {}) {
    const name = layer === 'full' ? clipName : `${clipName}|${layer}`;
    const clip = part.clips.get(name);
    if (!clip) return null;
    const action = part.mixer.clipAction(clip);
    const isOnce = once ?? ONCE.test(clipName);
    action.reset();
    action.setLoop(isOnce ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = isOnce;
    action.timeScale = timeScale;
    action.userData = { clipName, layer };
    const prev = part.layers[layer];
    if (prev && prev !== action) action.crossFadeFrom(prev, fade, false);
    action.play();
    part.layers[layer] = action;
    return action;
  }

  // Phát clip cho 1 nhân vật: đứng thì toàn thân, đang cưỡi thì chân luôn ngồi + thân trên theo clip.
  _playChar(part, clipName, opts) {
    if (!part) return;
    if (part.seated) {
      if (!part.layers.lower) this._play(part, 'Sit_Chair_Idle', 'lower', { once: false });
      this._play(part, clipName, 'upper', opts);
    } else {
      this._play(part, clipName, 'full', opts);
    }
  }

  _onFinished(part, action) {
    const u = this.units.find((x) => Object.values(x.parts).includes(part));
    if (!u || u.dead) return;
    const { clipName } = action.userData || {};
    if (u.state === 'attack') {
      if (part.key === 'knight' || part.key === 'barbarian') {
        if (u.type !== 'artillery') this._playChar(part, this._randAttack(part.key), { fade: 0.08, timeScale: 1.25 });
      } else if (part.key === 'horse') {
        this._play(part, this._pick(HORSE_CLIPS.attack), 'full', { fade: 0.1 });
      }
    } else if (u.state === 'hit' && /Hit/.test(clipName || '')) {
      this.setState(u, u.prevState && u.prevState !== 'hit' ? u.prevState : 'idle');
    }
  }

  /** Đổi trạng thái hoạt ảnh của cả đơn vị. */
  setState(u, state) {
    if (u.dead && state !== 'die') return;
    if (state === 'hit') u.prevState = u.state;
    u.state = state;
    u.stateTime = 0;
    const { main, mount, rider, crew } = u.parts;
    const charClip = (key) => (state === 'attack' ? this._randAttack(key) : state === 'die' ? this._pick(['Death_A', 'Death_B']) : CHAR_CLIPS[state]);

    if (main) this._playChar(main, charClip(main.key), { fade: state === 'attack' ? 0.08 : 0.18, timeScale: state === 'attack' ? 1.25 : 1 });
    if (mount) {
      const hc = state === 'attack' ? this._pick(HORSE_CLIPS.attack) : HORSE_CLIPS[state];
      this._play(mount, hc, 'full');
      if (state === 'die') {
        rider.mixer.stopAllAction(); // bỏ tư thế ngồi, ngã khỏi yên
        rider.layers = {};
        this._play(rider, 'Death_A', 'full');
      }
      else this._playChar(rider, state === 'walk' || state === 'run' ? 'Idle' : charClip('knight'));
    }
    if (crew) {
      const cc = state === 'attack' ? 'Interact' : charClip('barbarian');
      this._playChar(crew, cc, {});
      if (state === 'attack') u.fireTimer = 0.35;
    }
    if (state === 'die') {
      u.dead = true;
      u.move = null;
      u.ring.visible = false;
    }
  }

  /** Di chuyển tới target. gait: 'walk' | 'run'. */
  moveTo(u, target, speed, gait = 'run', onArrive = null) {
    if (u.dead) return;
    u.move = { target: target.clone(), speed, onArrive };
    this._face(u.root, target);
    if (u.state !== gait) this.setState(u, gait);
  }

  /** Tấn công liên tục về phía target cho tới khi đổi trạng thái. */
  startAttack(u, target) {
    if (u.dead) return;
    if (target) {
      this._face(u.root, target);
      u.attackTarget = target.clone();
    }
    this.setState(u, 'attack');
  }

  die(u) { this.setState(u, 'die'); }
  cheer(u) { if (!u.dead) { u.move = null; this.setState(u, 'cheer'); } }

  schedule(u, at, fn) { u.events.push({ at, fn }); }

  /** Thu nhỏ rồi xoá. */
  remove(u, duration = 0.45) {
    u.removing = duration;
    u.removeTotal = duration;
  }

  /** Xoá ngay (dùng khi dựng lại lính đồn trú). */
  dispose(u) {
    u.root.parent?.remove(u.root);
    for (const p of Object.values(u.parts)) p.mixer.stopAllAction();
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
  }

  clear() {
    for (const u of [...this.units]) this.dispose(u);
    for (const p of this.projectiles) p.mesh.parent?.remove(p.mesh);
    this.projectiles = [];
  }

  update(dt) {
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      u.time += dt;
      u.stateTime += dt;
      for (const p of Object.values(u.parts)) p.mixer.update(dt);

      for (let k = u.events.length - 1; k >= 0; k--) {
        if (u.time >= u.events[k].at) u.events.splice(k, 1)[0].fn(u);
      }

      if (u.move) {
        const p = u.root.position;
        const dx = u.move.target.x - p.x;
        const dz = u.move.target.z - p.z;
        const dist = Math.hypot(dx, dz);
        const step = u.move.speed * dt;
        if (dist <= step) {
          p.x = u.move.target.x;
          p.z = u.move.target.z;
          const cb = u.move.onArrive;
          u.move = null;
          if (cb) cb(u);
          else this.setState(u, 'idle');
        } else {
          p.x += (dx / dist) * step;
          p.z += (dz / dist) * step;
        }
      }
      if (u.groundFn) u.root.position.y = u.groundFn(u.root.position.x, u.root.position.z);

      this._procedural(u, dt);

      if (u.removing > 0) {
        u.removing -= dt;
        u.root.scale.setScalar(Math.max(0.001, u.removing / u.removeTotal));
        if (u.removing <= 0) this.dispose(u);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt / pr.dur;
      if (pr.t >= 1) {
        pr.mesh.parent?.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        if (this.onImpact) this.onImpact(pr.end.clone());
      } else {
        pr.mesh.position.lerpVectors(pr.start, pr.end, pr.t);
        pr.mesh.position.y += Math.sin(pr.t * Math.PI) * pr.arc;
        pr.mesh.rotation.x += dt * 9;
      }
    }
  }

  // Chuyển động thủ tục cho máy bắn đá (không có xương)
  _procedural(u, dt) {
    const t = u.stateTime;
    if (u.type === 'artillery') {
      if (u.state === 'attack' && !u.dead) {
        u.fireTimer -= dt;
        if (u.fireTimer <= 0) {
          u.fireTimer = 1.7;
          u.recoil = 1;
          this._playChar(u.parts.crew, 'Interact', {});
          this._fireRock(u);
        }
      }
      u.recoil = Math.max(0, u.recoil - dt * 3);
      const kick = Math.sin(u.recoil * Math.PI) * 0.16;
      u.body.rotation.x = u.dead ? Math.min(0.9, t * 1.6) : -kick;
      u.body.position.y = u.dead ? -Math.min(0.25, t * 0.3) : 0;
      if (u.dead) u.body.rotation.z = Math.min(0.5, t);
    }
  }

  _fireRock(u) {
    const scene = this.scene;
    const start = new THREE.Vector3(0, 1.1, 0.3);
    u.root.localToWorld(start);
    let end = u.attackTarget;
    if (!end) {
      end = new THREE.Vector3(0, 0, 4);
      u.root.localToWorld(end);
    } else {
      end = end.clone();
      end.y = u.root.getWorldPosition(new THREE.Vector3()).y;
    }
    const mesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.12, 0),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9, flatShading: true })
    );
    mesh.castShadow = true;
    mesh.position.copy(start);
    scene.add(mesh);
    const dist = start.distanceTo(end);
    this.projectiles.push({ mesh, start, end, t: 0, dur: 0.5 + dist * 0.06, arc: 0.8 + dist * 0.25 });
  }

  _randAttack(key) { return this._pick(ATTACKS[key] || ATTACKS.knight); }
  _pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  _face(obj, target) {
    const wp = obj.parent ? obj.getWorldPosition(new THREE.Vector3()) : obj.position;
    const dx = target.x - wp.x;
    const dz = target.z - wp.z;
    if (dx * dx + dz * dz > 1e-6) obj.rotation.y = Math.atan2(dx, dz);
  }
}
