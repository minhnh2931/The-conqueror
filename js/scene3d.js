import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONTINENTS, TERRITORIES, GATE_BRIDGES, PLAYER_COLORS, MAPS, ACTIVE_MAP_ID } from './mapData.js';
import { PixelVfxManager } from './pixelVfx.js';
import { AnimatedUnitManager } from './animatedUnits.js';
import { buildSpriteStackTemplate } from './spriteStack.js';
import { BattleDirector } from './battle.js';
import { TerrainFx } from './terrainFx.js';

const MODEL_PATHS = {
  centurion: 'assets/models/centurion.glb',
  knight: 'assets/models/knight.glb',
  horse: 'assets/models/horse.glb',
  catapult: 'assets/models/catapult.glb',
  gate: 'assets/models/gate.glb',
  castle: 'assets/models/castle.glb',
  mountain: 'assets/models/mountain.glb',
  palm: 'assets/models/palm_tree.glb',
  pine: 'assets/models/pine.glb',
};

// Nhà cửa, thành trì, địa hình low-poly từ KayKit Medieval Hexagon (CC0 — Kay Lousberg).
// Giá trị = kích thước lớn nhất (rộng/cao/sâu) sau khi co giãn.
const KK = 'assets/kaykit/medieval/';
const KAYKIT_PROPS = {
  kk_castle: ['building_castle_blue', 1.9],
  kk_home_a: ['building_home_A_blue', 0.95],
  kk_home_b: ['building_home_B_red', 1.0],
  kk_windmill: ['building_windmill_blue', 1.5],
  kk_church: ['building_church_red', 1.3],
  kk_tower: ['building_tower_A_red', 1.35],
  kk_well: ['building_well_blue', 0.6],
  kk_barracks: ['building_barracks_red', 1.25],
  kk_destroyed: ['building_destroyed', 0.9],
  kk_wall: ['wall_straight', 1.15],
  kk_wall_gate: ['wall_straight_gate', 1.15],
  kk_trees_large: ['trees_A_large', 1.35],
  kk_trees_b: ['trees_B_medium', 1.15],
  kk_tree_single: ['tree_single_A', 0.95],
  kk_mountain_a: ['mountain_A_grass_trees', 1.9],
  kk_mountain_b: ['mountain_B', 1.7],
  kk_mountain_c: ['mountain_C', 1.7],
  kk_hills: ['hills_A_trees', 1.6],
  kk_rock_a: ['rock_single_A', 0.5],
  kk_rock_c: ['rock_single_C', 0.55],
  kk_tent: ['tent', 0.7],
  kk_barrel: ['barrel', 0.3],
  kk_crate: ['crate_A_big', 0.35],
  kk_weaponrack: ['weaponrack', 0.5],
  kk_lumber: ['resource_lumber', 0.45],
};
const KAYKIT_FIT = {};
for (const [key, [file, fit]] of Object.entries(KAYKIT_PROPS)) {
  MODEL_PATHS[key] = `${KK}${file}.gltf`;
  KAYKIT_FIT[key] = fit;
}

// Bố cục khu dân cư / địa hình theo từng biome (ô đầu tiên là công trình chính).
const BIOME_KAYKIT = {
  // 3 chi tiết mỗi vùng là đủ: thoáng, không chen chúc
  forest: ['kk_barracks', 'kk_trees_large', 'kk_home_a'],
  coral: ['kk_home_b', 'palm', 'kk_tent'],
  frost: ['kk_tower', 'kk_mountain_a', 'kk_tree_single'],
  volcano: ['kk_destroyed', 'kk_mountain_c', 'kk_rock_a'],
  wind: ['kk_windmill', 'kk_hills', 'kk_trees_b'],
  aether: ['kk_church', 'kk_castle', 'kk_tree_single'],
};

const STACK_PATHS = {
  stack_tree: 'assets/stacks/tree_slices.png',
  stack_mountain: 'assets/stacks/mountain_slices.png',
  stack_barracks: 'assets/stacks/barracks_slices.png',
  stack_river_bridge: 'assets/stacks/river_bridge_slices.png',
  stack_soldier: 'assets/stacks/soldier_slices.png',
};

// Quân chủng lính đồn trú theo số quân (tối đa 2 con để màn hình gọn).
function garrisonTypes(troops) {
  if (troops >= 10) return ['artillery', 'cavalry'];
  if (troops >= 7) return ['artillery', 'infantry'];
  if (troops >= 4) return ['cavalry'];
  return ['infantry'];
}

const HD2D_UNIT_SPECS = {
  infantry:  { scale: 1.85, yOff: 0.92 },
  cavalry:   { scale: 2.15, yOff: 1.05 },
  artillery: { scale: 2.05, yOff: 0.96 },
};


const BIOME_PALETTE = {
  coral: { top: 0xfde08d, rock: 0x9c7b5c },
  frost: { top: 0xf1f5f9, rock: 0x64748b },
  forest: { top: 0x52c46b, rock: 0x7a593d },
  volcano: { top: 0x64748b, rock: 0x334155 },
  wind: { top: 0xd9d86a, rock: 0x8c8275 },
  aether: { top: 0xc4b5fd, rock: 0x6d4aad },
};

// Làm mượt đường bờ biển tự nhiên (vịnh, bán đảo) từ các điểm hull bất đối xứng
function buildContinentPolygon(cont) {
  const pts2d = cont.hull.map(([x, z]) => new THREE.Vector2(x, z));
  pts2d.push(pts2d[0].clone());
  const curve = new THREE.SplineCurve(pts2d);
  const sampled = curve.getPoints(44);
  sampled.pop();
  return sampled.map((p) => ({ x: p.x, z: p.y }));
}

// Tạo chiến binh 3D phong cách chibi Clash of Clans (có mũ giáp, khiên và tay kiếm vung chém)
function createClashWarrior(teamColorHex) {
  const g = new THREE.Group();
  const teamMat = new THREE.MeshStandardMaterial({ color: teamColorHex, roughness: 0.4, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6, flatShading: true });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.25 });

  // Thân áo giáp
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.52, 7), teamMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  g.add(torso);

  // Đầu chibi + mũ giáp có mào
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), skinMat);
  head.position.y = 0.74;
  g.add(head);

  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), teamMat);
  helm.position.y = 0.77;
  g.add(helm);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.34), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  crest.position.set(0, 1.0, 0);
  g.add(crest);

  // Khiên tròn bên trái
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 8), teamMat);
  shield.rotation.x = Math.PI / 2;
  shield.position.set(-0.3, 0.42, 0.14);
  g.add(shield);

  // Tay cầm kiếm bên phải (xoay khi chém!)
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.28, 0.48, 0.06);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.12), steelMat);
  blade.position.set(0, 0.26, 0.12);
  blade.rotation.x = 0.35;
  swordPivot.add(blade);
  g.add(swordPivot);

  g.userData.swordPivot = swordPivot;
  return g;
}

// Cắt đa giác theo nửa mặt phẳng (Sutherland-Hodgman) để chia Voronoi khít nhau
function clipPolygonHalfPlane(poly, ax, az, nx, nz) {
  const out = [];
  if (poly.length === 0) return out;
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const currDist = (curr.x - ax) * nx + (curr.z - az) * nz;
    const prevDist = (prev.x - ax) * nx + (prev.z - az) * nz;
    const currIn = currDist <= 0;
    const prevIn = prevDist <= 0;

    if (currIn !== prevIn) {
      const t = prevDist / (prevDist - currDist);
      out.push({
        x: prev.x + (curr.x - prev.x) * t,
        z: prev.z + (curr.z - prev.z) * t,
      });
    }
    if (currIn) out.push(curr);
  }
  return out;
}

function polygonCentroid(poly) {
  let sx = 0, sz = 0;
  for (const p of poly) {
    sx += p.x;
    sz += p.z;
  }
  return { x: sx / (poly.length || 1), z: sz / (poly.length || 1) };
}

// ---------- Bản đồ địa lý thật (đa giác phẳng [x0,z0,x1,z1,...] sinh bởi tools/build_geo_maps.py)
const GEO_TOP = 0.76; // mặt đất, trùng mặt trên của đảo cũ (props / lính đứng ở 0.76–0.8)
const GEO_SEA_Y = -0.45;

function flatToV2(flat, ox, oz) {
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i] - ox, flat[i + 1] - oz));
  return pts;
}

function geoShapes(shapes, ox = 0, oz = 0) {
  return shapes.map((s) => {
    const shape = new THREE.Shape(flatToV2(s.outer, ox, oz));
    for (const h of s.holes) shape.holes.push(new THREE.Path(flatToV2(h, ox, oz)));
    return shape;
  });
}

function insidePoly(pts, x, z) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > z) !== (b.y > z) && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function distToPolyEdge(pts, x, z) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j].x, az = pts[j].y, bx = pts[i].x, bz = pts[i].y;
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

// Dải viền màu phe chạy sát mép trong của mọi vòng đa giác (đa giác lõm vẫn đúng, không co về tâm)
function insetRibbonGeometry(rings, width) {
  const verts = [];
  for (const pts of rings) {
    const n = pts.length;
    if (n < 3) continue;
    let area = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      area += a.x * b.y - b.x * a.y;
    }
    const sgn = area > 0 ? 1 : -1; // hướng pháp tuyến vào trong
    const inner = pts.map((p, i) => {
      const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
      let e1x = p.x - prev.x, e1z = p.y - prev.y, e2x = next.x - p.x, e2z = next.y - p.y;
      const l1 = Math.hypot(e1x, e1z) || 1, l2 = Math.hypot(e2x, e2z) || 1;
      e1x /= l1; e1z /= l1; e2x /= l2; e2z /= l2;
      let nx = -(e1z + e2z) * sgn, nz = (e1x + e2x) * sgn;
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl; nz /= nl;
      const cosHalf = Math.max(0.35, nx * -e1z * sgn + nz * e1x * sgn);
      const w = Math.min(width / cosHalf, width * 2.2);
      return { x: p.x + nx * w, z: p.y + nz * w };
    });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const o1 = pts[i], o2 = pts[j], i1 = inner[i], i2 = inner[j];
      verts.push(i1.x, 0, i1.z, o1.x, 0, o1.y, i2.x, 0, i2.z);
      verts.push(o1.x, 0, o1.y, o2.x, 0, o2.y, i2.x, 0, i2.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// Dải phẳng chạy theo đường gấp khúc (sông)
function stripGeometry(flat, width, y) {
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  const pos = [], idx = [];
  pts.forEach(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    let dx = bx - ax, dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    const taper = Math.min(1, 0.35 + i / Math.max(1, pts.length - 1)); // thượng nguồn nhỏ, hạ nguồn to
    const hw = (width * taper) / 2;
    pos.push(x - (dz / l) * hw, y, z + (dx / l) * hw, x + (dz / l) * hw, y, z - (dx / l) * hw);
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function hash01(k) {
  const v = Math.sin(k * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

export class IslandScene3D {
  constructor(container, labelsLayer, onTerritoryClick) {
    this.container = container;
    this.labelsLayer = labelsLayer;
    this.onTerritoryClick = onTerritoryClick;

    this.islandMeshes = new Map();
    this.continentGroups = new Map();
    this.gateBridgeObjects = [];
    this.clouds = [];
    this.particles = [];
    this.projectiles = [];
    this.tacticalArrows = [];
    this.skirmishActors = [];
    this.marchingSquads = [];
    this.shieldWaves = [];
    this.clashTimers = new Map(); // id -> remaining seconds
    this.clashTotal = new Map(); // id -> full clash length, for the rise/fall easing
    this.modelTemplates = {};
    this.hd2dTextures = {}; // unitKey -> { front, right, back, left }
    this.hd2dSprites = []; // [{ sprite, unitKey, facingYaw }]
    this._lastSyncedState = null;

    this.hoveredId = null;
    this.selectedId = null;
    this.highlightedIds = new Set();
    this.focusIds = new Set(); // territories of a continent the player is inspecting in the bonus list
    this.showAllNames = false;
    this.battleFollowMode = true;
    this.desiredTarget = null;
    this.desiredCamPos = null;
    this.keysPressed = new Set();
    this.spotlightTimer = 0;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };

    this._initRenderer();
    this.pixelVfx = new PixelVfxManager(this.scene);
    this.animUnits = new AnimatedUnitManager(this.scene);
    this.animUnits.onImpact = (pos) => this._spawnBurst(pos.add(new THREE.Vector3(0, 0.3, 0)), 0xa8a29e);
    this.battle = new BattleDirector(this);
    this.heldIds = new Set(); // vùng đang giao tranh: giữ số quân/màu cũ tới khi trận kết thúc
    this.terrainFx = new TerrainFx(this.scene);
    this.propSpots = new Map(); // vị trí nhà/cây/núi đã đặt, để cỏ & đồi tránh ra // vân đất, cỏ, đồi, vách đá, thời tiết, sông/thác/cầu
    this._initLights();
    this._initEnvironment();
    this._buildContinentsAndTerritories();
    this._buildGateBridges();
    this._buildContinentLabels();
    this._preloadModels();
    this._bindEvents();

    this.clock = new THREE.Clock();
    this._animate();
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.0038);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.5, 340);
    this.camera.position.set(0, 68, 66);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    // Pan trực tiếp trên mặt phẳng bản đồ (trái/phải/tiến/lùi mượt mà bằng chuột phải hoặc WASD/Phím mũi tên)
    this.controls.screenSpacePanning = false;
    this.controls.panSpeed = 1.45;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.minPolarAngle = 0.15;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 135;
    this.controls.target.set(0, 1, 2);

    // Chùm đèn Spotlight 3D chiếu thẳng xuống hành động người chơi / trận chiến
    const beamGeo = new THREE.CylinderGeometry(1.1, 3.6, 26, 20, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.spotlightBeam = new THREE.Mesh(beamGeo, beamMat);
    this.spotlightBeam.visible = false;
    this.scene.add(this.spotlightBeam);

    const haloGeo = new THREE.RingGeometry(2.6, 3.5, 28);
    haloGeo.rotateX(-Math.PI / 2);
    this.spotlightHalo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.spotlightHalo.visible = false;
    this.scene.add(this.spotlightHalo);
  }

  // Tall phone screens see less of the board sideways: back the camera off further
  _aspectFit() {
    const a = this.camera.aspect || 1.6;
    return a < 1.55 ? THREE.MathUtils.clamp((1.55 / a) ** 0.85, 1, 2.8) : 1;
  }

  _fitMaxDistance() {
    const f = this._aspectFit();
    this.controls.maxDistance = (this.geoMode ? this.overviewDist * 1.35 : 135) * f;
    this.camera.far = (this.geoMode ? this.boardSpan * 3 : 340) * f;
    this.camera.updateProjectionMatrix();
  }

  resetCameraOverview() {
    const f = this._aspectFit();
    if (this.geoMode) {
      const L = this.overviewDist * f;
      this.desiredTarget = new THREE.Vector3(0, 1, L * 0.06);
      this.desiredCamPos = new THREE.Vector3(0, L * 0.8, L * 0.62);
      return;
    }
    this.desiredTarget = new THREE.Vector3(0, 1, 2);
    this.desiredCamPos = new THREE.Vector3(0, 68 * f, 66 * f);
  }

  setBattleFollowMode(enabled) {
    this.battleFollowMode = enabled;
    if (!enabled) {
      this.desiredTarget = null;
      this.desiredCamPos = null;
    }
  }

  // Spotlight hành động người chơi / Bot: chiếu cột sáng + tự động lia & zoom nhẹ nếu đang bật Chế Độ Theo Dõi
  spotlightAction(territoryId, colorHex = 0xfef08a, zoomCloser = false, moveCamera = true, size = 1) {
    const item = this.islandMeshes.get(territoryId);
    if (!item) return;
    // big geo boards are watched from further away: widen the beam with the board
    this.spotlightScale = size * this._viewScale();
    this.spotlightBeam.scale.set(this.spotlightScale, 1 + (size - 1) * 0.4, this.spotlightScale);

    this.spotlightBeam.position.set(item.centroid.x, item.baseY + 13.5, item.centroid.z);
    this.spotlightBeam.material.color.setHex(colorHex);
    this.spotlightBeam.visible = true;

    this.spotlightHalo.position.set(item.centroid.x, item.baseY + 0.9, item.centroid.z);
    this.spotlightHalo.material.color.setHex(colorHex);
    this.spotlightHalo.visible = true;
    this.spotlightTimer = 2.2;

    if (this.battleFollowMode && moveCamera) {
      this.desiredTarget = new THREE.Vector3(item.centroid.x, item.baseY, item.centroid.z);
      if (zoomCloser) {
        const offset = this.camera.position.clone().sub(this.controls.target);
        const targetDist = Math.min(offset.length(), 42);
        offset.normalize().multiplyScalar(Math.max(28, targetDist));
        this.desiredCamPos = this.desiredTarget.clone().add(offset);
      } else {
        this.desiredCamPos = null;
      }
    }
  }

  // 1 on the sky map, up to 2.4 on the large real-world boards
  _viewScale() {
    return this.overviewDist ? THREE.MathUtils.clamp(this.overviewDist / 70, 1, 2.4) : 1;
  }

  // Follow-mode framing for a two-territory action (attack / fortify): aim at the midpoint and
  // pull back far enough that both territories sit inside the free middle of the screen.
  framePair(fromId, toId) {
    if (!this.battleFollowMode) return;
    const a = this.islandMeshes.get(fromId), b = this.islandMeshes.get(toId);
    if (!a || !b) return;
    const mid = new THREE.Vector3((a.centroid.x + b.centroid.x) / 2, a.baseY, (a.centroid.z + b.centroid.z) / 2);
    const sep = Math.hypot(a.centroid.x - b.centroid.x, a.centroid.z - b.centroid.z);
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    // both seats plus their surroundings should span ~45% of the width (side panels cover the rest)
    const need = (sep + 10) / (2 * Math.tan(hfov / 2) * 0.45);
    const minD = this.overviewDist ? this.overviewDist * 0.34 : 36;
    const maxD = this.overviewDist ? this.overviewDist * 0.95 : 95;
    const dist = THREE.MathUtils.clamp(need, minD, maxD);
    const off = this.camera.position.clone().sub(this.controls.target);
    const az = Math.atan2(off.x, off.z);
    const elev = THREE.MathUtils.degToRad(52);
    this.desiredTarget = mid;
    this.desiredCamPos = mid.clone().add(new THREE.Vector3(
      Math.sin(az) * Math.cos(elev) * dist, Math.sin(elev) * dist, Math.cos(az) * Math.cos(elev) * dist));
  }

  // Dựng lại toàn bộ bản đồ 3D khi người chơi đổi Map (Quần Đảo Bay / Thế Giới / Tam Quốc)
  rebuildMap() {
    this.clearTacticalArrows();
    for (const grp of this.continentGroups.values()) this.scene.remove(grp);
    this.continentGroups.clear();

    for (const item of this.islandMeshes.values()) {
      this.scene.remove(item.group);
      if (item.labelEl) item.labelEl.remove();
    }
    this.islandMeshes.clear();

    for (const gb of this.gateBridgeObjects) this.scene.remove(gb.group);
    this.gateBridgeObjects = [];
    this.hd2dSprites = [];
    this.clashTimers.clear();
    if (this.animUnits) this.animUnits.clear();
    if (this.battle) this.battle.clear();
    this.heldIds.clear();
    this.terrainFx.clear();

    this._buildContinentsAndTerritories();
    this._buildGateBridges();
    this._buildContinentLabels();

    if (this.modelTemplates.gate) this._refreshLoadedModels('gate');
    this._refreshLoadedModels('stack_barracks');
    this.resetCameraOverview();
  }

  // Big continent names shown only when the camera is far out, where territory names are hidden
  _buildContinentLabels() {
    for (const l of this.continentLabels || []) l.el.remove();
    this.continentLabels = [];
    for (const c of CONTINENTS) {
      const items = [...this.islandMeshes.values()].filter((it) => it.data.continent === c.id);
      if (!items.length) continue;
      // anchor between the average point and the member territory nearest to it, so the label sits on land
      const avg = items.reduce((v, it) => v.add(new THREE.Vector3(it.centroid.x, 0, it.centroid.z)), new THREE.Vector3()).divideScalar(items.length);
      const dist = (it) => Math.hypot(it.centroid.x - avg.x, it.centroid.z - avg.z);
      const anchor = items.reduce((b, it) => (dist(it) < dist(b) ? it : b));
      const pos = new THREE.Vector3((anchor.centroid.x + avg.x) / 2, anchor.baseY, (anchor.centroid.z + avg.z) / 2);
      const el = document.createElement('div');
      el.className = 'continent-label';
      el.innerHTML = `<span class="continent-label-name">${c.name.split('(')[0].trim()}</span><span class="continent-label-bonus">+${c.bonus}</span>`;
      el.style.setProperty('--cont-color', c.color);
      this.labelsLayer.appendChild(el);
      this.continentLabels.push({ el, pos });
    }
  }

  focusOnTerritory(territoryId) {
    const item = this.islandMeshes.get(territoryId);
    if (!item) return;
    this.desiredTarget = new THREE.Vector3(item.centroid.x, item.baseY, item.centroid.z);
  }

  setShowAllNames(flag) {
    this.showAllNames = flag;
  }

  _initLights() {
    this.scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x94a3b8, 1.15));

    const sun = (this.sun = new THREE.DirectionalLight(0xfffbeb, 1.75));
    sun.position.set(35, 58, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 160;
    const d = 52;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.55);
    rim.position.set(-40, 22, -30);
    this.scene.add(rim);
  }

  _initEnvironment() {
    const seaGeo = new THREE.PlaneGeometry(280, 280, 48, 48);
    seaGeo.rotateX(-Math.PI / 2);
    this.seaBasePositions = seaGeo.attributes.position.array.slice();
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.28,
      metalness: 0.18,
      flatShading: true,
    });
    this.seaMesh = new THREE.Mesh(seaGeo, seaMat);
    this.seaMesh.position.y = -8.5;
    this.seaMesh.receiveShadow = true;
    this.scene.add(this.seaMesh);

    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      flatShading: true,
      transparent: true,
      opacity: 0.82,
    });

    for (let i = 0; i < 20; i++) {
      const cloud = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6 + Math.random() * 1.2, 0), cloudMat);
        m.position.set((p - 1) * 1.9, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.1);
        m.scale.set(1.3, 0.5, 0.9);
        cloud.add(m);
      }
      cloud.position.set((Math.random() - 0.5) * 105, -5.5 + Math.random() * 2, (Math.random() - 0.5) * 95);
      cloud.userData.speed = 0.3 + Math.random() * 0.4;
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }
  }

  _buildContinentsAndTerritories() {
    const geo = MAPS[ACTIVE_MAP_ID]?.geo;
    this._applyBoardMode(geo);
    this.ferryBoats = [];
    if (geo) return this._buildGeoBoard(geo);
    CONTINENTS.forEach((cont) => {
      const contPoly = buildContinentPolygon(cont);
      const contCenter = polygonCentroid(contPoly);
      const contGroup = new THREE.Group();
      const palette = BIOME_PALETTE[cont.biome] || BIOME_PALETTE.forest;

      // 1. Khối đá đáy khổng lồ liền mạch cho toàn bộ đại lục
      const baseShape = new THREE.Shape(contPoly.map((p) => new THREE.Vector2(p.x, p.z)));
      const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
        depth: 1.5,
        bevelEnabled: true,
        bevelThickness: 0.35,
        bevelSize: 0.35,
        bevelSegments: 2,
      });
      baseGeo.rotateX(Math.PI / 2);
      const baseMat = new THREE.MeshStandardMaterial({
        color: palette.rock,
        roughness: 0.92,
        flatShading: true,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = cont.y + 0.1;
      baseMesh.receiveShadow = true;
      baseMesh.castShadow = true;
      contGroup.add(baseMesh);

      // Phần chóp đá nhọn lơ lửng bên dưới toàn đại lục
      const underGeo = this._buildContinentUnderside(contPoly, contCenter.x, contCenter.z, 7.8);
      const underMesh = new THREE.Mesh(underGeo, baseMat);
      underMesh.position.y = cont.y - 1.3;
      underMesh.castShadow = true;
      contGroup.add(underMesh);

      // Vách đá lởm chởm quanh mép + thời tiết theo vùng
      this.terrainFx.decorateContinent(cont, contPoly, contGroup, palette.rock);

      // Dòng sông có nước chảy, cầu gỗ, thác đổ khỏi mép đảo (nếu có)
      if (cont.river && cont.river.length >= 2) this.terrainFx.buildRiver(cont, contPoly, contGroup);

      this.scene.add(contGroup);
      this.continentGroups.set(cont.id, contGroup);

      // 2. Chia mặt trên đại lục thành các vùng đất Voronoi khít nhau (bất đối xứng 5/7/6/8/4 vùng)
      const contTerrs = TERRITORIES.filter((t) => t.continent === cont.id);

      contTerrs.forEach((t) => {
        let cell = contPoly.map((p) => ({ x: p.x, z: p.z }));
        for (const other of contTerrs) {
          if (other.id === t.id) continue;
          const mx = (t.pos[0] + other.pos[0]) * 0.5;
          const mz = (t.pos[2] + other.pos[2]) * 0.5;
          const nx = other.pos[0] - t.pos[0];
          const nz = other.pos[2] - t.pos[2];
          cell = clipPolygonHalfPlane(cell, mx, mz, nx, nz);
        }

        if (cell.length < 3) return;
        const centroid = polygonCentroid(cell);

        const localPts = cell.map(
          (p) => new THREE.Vector2((p.x - centroid.x) * 0.96, (p.z - centroid.z) * 0.96)
        );

        const group = new THREE.Group();
        group.position.set(centroid.x, cont.y, centroid.z);

        const tPalette = BIOME_PALETTE[t.biome] || palette;
        const shape = new THREE.Shape(localPts);
        const topGeo = new THREE.ExtrudeGeometry(shape, {
          depth: 0.55,
          bevelEnabled: true,
          bevelThickness: 0.14,
          bevelSize: 0.1,
          bevelSegments: 1,
        });
        topGeo.rotateX(Math.PI / 2);

        const topMat = new THREE.MeshStandardMaterial({
          color: tPalette.top,
          roughness: 0.78,
          flatShading: true,
        });
        const topMesh = new THREE.Mesh(topGeo, topMat);
        topMesh.position.y = 0.62;
        topMesh.castShadow = true;
        topMesh.receiveShadow = true;
        topMesh.userData.territoryId = t.id;
        group.add(topMesh);

        // Viền ranh giới màu phe chạy sát theo đa giác Voronoi
        const borderMesh = this._buildBorderRibbon(localPts);
        borderMesh.position.y = 0.78;
        group.add(borderMesh);

        // Nhóm props địa hình (núi, cây, lâu đài)
        const propsGroup = new THREE.Group();
        group.add(propsGroup);
        this._addBiomeProps(propsGroup, t, localPts);

        // Nhóm quân lính 3D
        const troopsGroup = new THREE.Group();
        troopsGroup.position.y = 0.8;
        group.add(troopsGroup);

        // Hitbox khớp chính xác vùng đất
        const hitGeo = new THREE.ExtrudeGeometry(shape, { depth: 2.0, bevelEnabled: false });
        hitGeo.rotateX(Math.PI / 2);
        const hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
        hitMesh.position.y = 1.6;
        hitMesh.userData.territoryId = t.id;
        group.add(hitMesh);

        this.scene.add(group);

        // Nhãn 2D tối giản (chỉ hiện số quân gọn gàng, tên hiện khi hover/chọn/bật)
        const labelEl = document.createElement('div');
        labelEl.className = 'island-label';
        labelEl.innerHTML = `
          <div class="island-troop-badge">1</div>
          <div class="island-label-name hidden">${t.name}</div>
        `;
        this.labelsLayer.appendChild(labelEl);

        this.islandMeshes.set(t.id, {
          data: t,
          group,
          centroid,
          localPts,
          hitMesh,
          topMesh,
          baseColor: tPalette.top,
          borderMesh,
          propsGroup,
          troopsGroup,
          labelEl,
          troopBadgeEl: labelEl.querySelector('.island-troop-badge'),
          nameEl: labelEl.querySelector('.island-label-name'),
          baseY: cont.y,
        });
        // Vân mặt đất, cỏ/hoa/đá nhỏ, đồi gợn, núi nhô
        this.terrainFx.decorateTerritory(this.islandMeshes.get(t.id), t.biome, this.propSpots.get(t.id));
      });
    });
  }

  // Chuyển chế độ: đảo bay (map gốc) ↔ bàn cờ liền trên biển thật (map địa lý)
  _applyBoardMode(geo) {
    this.geoMode = !!geo;
    const [x0, x1, z0, z1] = geo ? geo.bounds : [-58, 58, -52, 52];
    this.panBounds = { x0, x1, z0, z1 };
    const span = Math.max(x1 - x0, z1 - z0);
    this.boardSpan = geo ? span : null;
    // khoảng lùi camera để thấy trọn bàn cờ (bản đồ ngang 2:1 hay vuông đều vừa khung)
    this.overviewDist = geo ? Math.max((x1 - x0) * 0.9, (z1 - z0) * 1.22) : null;
    this.seaMesh.position.y = geo ? GEO_SEA_Y : -8.5;
    this.seaAmp = geo ? 0.05 : 0.35;
    this.seaMesh.material.color.setHex(geo ? 0x2b8fd6 : 0x0ea5e9);
    const seaSize = geo ? (span * 3.2) / 280 : 1;
    this.seaMesh.scale.set(seaSize, 1, seaSize);
    for (const c of this.clouds) c.visible = !geo;
    this.scene.fog.density = geo ? 0.0014 : 0.0038;
    this._fitMaxDistance();
    if (this.sun) {
      const d = geo ? span * 0.6 : 52;
      const sc = this.sun.shadow.camera;
      sc.left = -d; sc.right = d; sc.top = d; sc.bottom = -d;
      sc.near = geo ? 1 : 10;
      sc.far = geo ? span * 2.2 : 160;
      sc.updateProjectionMatrix();
      const size = geo ? 4096 : 2048;
      if (this.sun.shadow.mapSize.x !== size) {
        this.sun.shadow.mapSize.set(size, size);
        if (this.sun.shadow.map) {
          this.sun.shadow.map.dispose();
          this.sun.shadow.map = null;
        }
      }
    }
  }

  // Bàn cờ địa lý thật: đất liền là các vùng ghép khít theo biên giới thật, nằm trên mặt biển
  _buildGeoBoard(geo) {
    const board = new THREE.Group();
    this.scene.add(board);
    this.continentGroups.set('__geo_board', board);
    this.geoLandRings = [];

    // Thềm nước nông quanh bờ
    const shelf = new THREE.Mesh(
      new THREE.ShapeGeometry(geoShapes(geo.shelf), 1),
      new THREE.MeshStandardMaterial({ color: 0x7fd3ee, roughness: 0.4, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    shelf.geometry.rotateX(Math.PI / 2);
    shelf.position.y = GEO_SEA_Y + 0.12;
    board.add(shelf);

    // Đất ngoài cuộc (không thuộc vùng nào: Tây Tạng, Mông Cổ, Triều Tiên...)
    if (geo.neutral.length) {
      const g = new THREE.ExtrudeGeometry(geoShapes(geo.neutral), { depth: 1.5, bevelEnabled: false });
      g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6b675c, roughness: 1, flatShading: true }));
      m.position.y = GEO_TOP - 0.16;
      m.receiveShadow = true;
      board.add(m);
      for (const s of geo.neutral) this.geoLandRings.push(flatToV2(s.outer, 0, 0));
    }

    const contById = new Map(CONTINENTS.map((c) => [c.id, c]));
    const parchment = new THREE.Color(0xf3ead2);
    TERRITORIES.forEach((t, index) => {
      const g = geo.territories[t.id];
      if (!g) return;
      const cont = contById.get(t.continent);
      const [px, pz] = g.pos;
      const group = new THREE.Group();
      group.position.set(px, cont.y, pz);

      const shapes = geoShapes(g.shapes, px, pz);
      const rings = g.shapes.map((s) => flatToV2(s.outer, px, pz));
      for (const s of g.shapes) this.geoLandRings.push(flatToV2(s.outer, 0, 0));
      const localPts = rings[g.main] || rings[0];

      // Màu đất theo châu lục (như bàn cờ Risk), mỗi vùng lệch sáng/tối một chút để dễ phân biệt
      const color = new THREE.Color(cont.color).lerp(parchment, 0.42).offsetHSL(0, -0.05, ((index % 3) - 1) * 0.035);
      const topGeo = new THREE.ExtrudeGeometry(shapes, { depth: 1.7, bevelEnabled: false });
      topGeo.rotateX(Math.PI / 2);
      const topMesh = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true }));
      topMesh.position.y = GEO_TOP;
      topMesh.castShadow = true;
      topMesh.receiveShadow = true;
      topMesh.userData.territoryId = t.id;
      group.add(topMesh);

      const borderMesh = new THREE.Mesh(
        insetRibbonGeometry(rings, 0.3),
        new THREE.MeshBasicMaterial({ color: 0x94a3b8, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      borderMesh.position.y = GEO_TOP + 0.02;
      group.add(borderMesh);

      const propsGroup = new THREE.Group();
      group.add(propsGroup);
      const troopsGroup = new THREE.Group();
      troopsGroup.position.y = 0.8;
      // vùng hẹp (Anh, Nhật, Xích Bích...) thu nhỏ đồn trú để không tràn ra biển / sang vùng bên
      troopsGroup.scale.setScalar(Math.max(0.55, Math.min(1, (g.room || 2.2) / 2.2)));
      group.add(troopsGroup);

      const hitGeo = new THREE.ExtrudeGeometry(shapes, { depth: 2.0, bevelEnabled: false });
      hitGeo.rotateX(Math.PI / 2);
      const hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
      hitMesh.position.y = GEO_TOP + 1.0;
      hitMesh.userData.territoryId = t.id;
      group.add(hitMesh);
      this.scene.add(group);

      const labelEl = document.createElement('div');
      labelEl.className = 'island-label';
      labelEl.innerHTML = `
          <div class="island-troop-badge">1</div>
          <div class="island-label-name hidden">${t.name}</div>
        `;
      this.labelsLayer.appendChild(labelEl);

      this.islandMeshes.set(t.id, {
        data: t,
        group,
        centroid: { x: px, z: pz },
        localPts,
        hitMesh,
        topMesh,
        baseColor: color.getHex(),
        borderMesh,
        propsGroup,
        troopsGroup,
        labelEl,
        troopBadgeEl: labelEl.querySelector('.island-troop-badge'),
        nameEl: labelEl.querySelector('.island-label-name'),
        baseY: cont.y,
      });
    });

    // Sông thật (Natural Earth) — props tránh đặt đè lên sông
    const riverMat = new THREE.MeshStandardMaterial({ color: 0x3aa0e6, roughness: 0.3, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 });
    const riverW = ACTIVE_MAP_ID === 'three_kingdoms' ? 0.55 : 0.4;
    this.terrainFx.riverSamples = this.terrainFx.riverSamples || [];
    for (const line of geo.rivers) {
      board.add(new THREE.Mesh(stripGeometry(line, riverW, GEO_TOP + 0.025), riverMat));
      for (let i = 0; i < line.length; i += 2) this.terrainFx.riverSamples.push({ x: line[i], z: line[i + 1] });
    }

    // Dãy núi thật (Himalaya, Andes, Tần Lĩnh...) — chừa chỗ cho lính ở tâm vùng
    this._buildGeoMountains(geo, board);

    // Props + cỏ / đồi sau khi biết chỗ sông, núi
    for (const item of this.islandMeshes.values()) {
      this._addBiomeProps(item.propsGroup, item.data, item.localPts);
      this.terrainFx.decorateTerritory(item, item.data.biome, this.propSpots.get(item.data.id));
    }
  }

  // Mountain ranges as long, curved ridge meshes following the real range lines.
  // geo.mountains holds points sampled along each range; consecutive close points form one chain.
  _buildGeoMountains(geo, board) {
    const spacing = ACTIVE_MAP_ID === 'three_kingdoms' ? 2.8 : 3.2;
    const chains = [];
    let cur = null;
    for (const [x, z] of geo.mountains) {
      const last = cur?.[cur.length - 1];
      if (last && Math.hypot(x - last.x, z - last.z) <= spacing * 1.5) cur.push(new THREE.Vector3(x, 0, z));
      else chains.push((cur = [new THREE.Vector3(x, 0, z)]));
    }
    const seats = TERRITORIES.map((t) => [t.pos[0], t.pos[2]]);
    const seatGap = (x, z) => {
      let d = Infinity;
      for (const [sx, sz] of seats) d = Math.min(d, Math.hypot(x - sx, z - sz));
      const t = Math.min(1, Math.max(0, (d - 2.4) / 1.6));
      return t * t * (3 - 2 * t);
    };
    const rock = new THREE.Color(0xa8946f), rockDark = new THREE.Color(0x857257);
    const snow = new THREE.Color(0xf4f7fb), foot = new THREE.Color(0xb9ab86);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: THREE.DoubleSide });
    const baseY = GEO_TOP - 0.05;

    chains.forEach((pts, ci) => {
      if (pts.length === 1) {
        // lone massif: short ridge in a random direction
        const a = hash01(ci * 5.3) * Math.PI;
        const p = pts[0];
        pts = [p.clone().add(new THREE.Vector3(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4)), p.clone().sub(new THREE.Vector3(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4))];
      }
      // extend both ends a little so the ridge tapers past the first/last sample
      const e0 = pts[0].clone().sub(pts[1]).setLength(1.2).add(pts[0]);
      const n = pts.length;
      const e1 = pts[n - 1].clone().sub(pts[n - 2]).setLength(1.2).add(pts[n - 1]);
      const curve = new THREE.CatmullRomCurve3([e0, ...pts, e1], false, 'centripetal');
      const len = curve.getLength();
      const steps = Math.max(6, Math.round(len / 0.45));
      const pos = [], col = [];
      let prev = null;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const c = curve.getPointAt(u);
        const tan = curve.getTangentAt(u);
        const nx = -tan.z, nz = tan.x;
        const taper = Math.pow(Math.sin(Math.PI * u), 0.45);
        const d = u * len;
        // irregular crest: two slow waves + per-sample jitter, so peaks and saddles are uneven
        const wave = 0.62 + 0.22 * Math.sin(d * 0.42 + ci * 1.7) + 0.16 * Math.sin(d * 1.13 + ci * 3.1);
        const h = 1.55 * taper * (wave + (hash01(ci * 31 + i) - 0.5) * 0.22) * seatGap(c.x, c.z);
        const w = (0.9 + h * 0.85) * (0.85 + 0.3 * hash01(ci * 13 + i * 0.5));
        const skew = (hash01(ci * 17 + i) - 0.5) * 0.45 * w;
        const prof = [[-w, 0], [-0.62 * w, 0.28], [-0.3 * w + skew * 0.3, 0.7], [skew, 1], [0.32 * w + skew * 0.3, 0.66], [0.6 * w, 0.26], [w, 0]];
        const sec = prof.map(([o, f], k) => {
          const y = baseY + h * f;
          let color;
          if (f === 0) color = foot;
          else if (h * f > 1.05) color = snow;
          else color = (k < 3 ? rock : rockDark).clone().lerp(foot, f < 0.3 ? 0.5 : 0);
          return { x: c.x + nx * o, y, z: c.z + nz * o, color };
        });
        if (prev) {
          for (let k = 0; k < sec.length - 1; k++) {
            const a = prev[k], b = prev[k + 1], cc = sec[k], d = sec[k + 1];
            for (const v of [a, cc, b, b, cc, d]) {
              pos.push(v.x, v.y, v.z);
              col.push(v.color.r, v.color.g, v.color.b);
            }
          }
        }
        prev = sec;
        if (i % 2 === 0 && h > 0.3) this.terrainFx.riverSamples.push({ x: c.x, z: c.z }, { x: c.x + nx * w * 0.7, z: c.z + nz * w * 0.7 }, { x: c.x - nx * w * 0.7, z: c.z - nz * w * 0.7 });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      board.add(mesh);
    });
  }

  _geoIsLand(x, z) {
    return (this.geoLandRings || []).some((r) => insidePoly(r, x, z));
  }

  // Đường biển / đường hành quân nét đứt cho hai vùng nối nhau nhưng không chung biên giới
  _buildSeaLanes() {
    const geo = MAPS[ACTIVE_MAP_ID].geo;
    const board = this.continentGroups.get('__geo_board');
    const land = new Set(geo.landAdjacency.map((p) => [...p].sort().join("|")));
    const width = this.panBounds.x1 - this.panBounds.x0;
    const seaMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    const roadMat = new THREE.MeshBasicMaterial({ color: 0x7c5a2b, transparent: true, opacity: 0.85 });
    const dashGeo = new THREE.BoxGeometry(0.75, 0.05, 0.22);
    const dotGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10);
    const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a2b });
    const sailMat = new THREE.MeshLambertMaterial({ color: 0xfff6e0, side: THREE.DoubleSide });
    const flagMat = new THREE.MeshBasicMaterial({ color: 0xd63b2f, side: THREE.DoubleSide });
    this.ferryBoats = [];
    this.geoLinkKinds = new Map();
    const inView = (x) => x >= this.panBounds.x0 - 4 && x <= this.panBounds.x1 + 4;

    // Wooden jetty on the coast, pointing out to sea along `yaw`.
    const addPier = (x, z, yaw) => {
      const pier = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.5), wood);
      deck.position.set(0.55, GEO_TOP - 0.1, 0);
      pier.add(deck);
      for (const px of [0.15, 1.2]) for (const pz of [-0.2, 0.2]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 6), wood);
        post.position.set(px, GEO_TOP - 0.55, pz);
        pier.add(post);
      }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), wood);
      pole.position.set(1.2, GEO_TOP + 0.45, 0.2);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.28), flagMat);
      flag.position.set(1.42, GEO_TOP + 0.86, 0.2);
      pier.add(pole, flag);
      pier.position.set(x, 0, z);
      pier.rotation.y = yaw;
      board.add(pier);
    };

    // Small sailing boat; bobs on the waves in update().
    const addBoat = (x, z, yaw) => {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.25, 0.35, 4, 1), wood);
      hull.scale.set(2.2, 1, 0.75);
      boat.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), wood);
      mast.position.y = 0.85;
      const sailGeo = new THREE.BufferGeometry();
      sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([0.05, 0.25, 0, 0.05, 1.55, 0, 0.85, 0.3, 0], 3));
      sailGeo.computeVertexNormals();
      const sail = new THREE.Mesh(sailGeo, sailMat);
      boat.add(mast, sail);
      boat.position.set(x, GEO_SEA_Y + 0.2, z);
      boat.rotation.y = yaw;
      boat.scale.setScalar(1.7);
      boat.userData.baseY = GEO_SEA_Y + 0.2;
      boat.userData.phase = hash01(x * 13.1 + z * 7.7) * 6.28;
      board.add(boat);
      this.ferryBoats.push(boat);
    };

    // Sea crossing: piers where the route leaves/reaches land, dotted wake, boat in the middle.
    // Route fully over land (no sea): brown dashed road as before.
    const drawLine = (ax, az, bx, bz, skipA, skipB, linkKey) => {
      const len = Math.hypot(bx - ax, bz - az);
      const yaw = -Math.atan2(bz - az, bx - ax);
      const samples = [];
      for (let d = skipA; d <= len - skipB; d += 0.5) {
        const x = ax + ((bx - ax) * d) / len, z = az + ((bz - az) * d) / len;
        samples.push({ d, x, z, land: this._geoIsLand(x, z) });
      }
      const firstSea = samples.findIndex((s) => !s.land);
      if (linkKey) this.geoLinkKinds.set(linkKey, firstSea < 0 ? 'land' : 'sea');
      if (firstSea < 0) {
        for (let i = 0; i < samples.length; i += 3) {
          const s = samples[i];
          if (!inView(s.x)) continue;
          const dash = new THREE.Mesh(dashGeo, roadMat);
          dash.position.set(s.x, GEO_TOP + 0.06, s.z);
          dash.rotation.y = yaw;
          board.add(dash);
        }
        return;
      }
      let lastSea = samples.length - 1;
      while (lastSea > firstSea && samples[lastSea].land) lastSea--;
      const reachesB = lastSea < samples.length - 1;
      const sea = samples.slice(firstSea, lastSea + 1);
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      if (firstSea > 0 && inView(sea[0].x)) addPier(sea[0].x - ux * 0.6, sea[0].z - uz * 0.6, yaw);
      const end = sea[sea.length - 1];
      if (reachesB && inView(end.x)) addPier(end.x + ux * 0.6, end.z + uz * 0.6, yaw + Math.PI);
      for (let i = 2; i < sea.length - 1; i += 2) {
        const s = sea[i];
        if (!inView(s.x) || s.land) continue;
        const dot = new THREE.Mesh(dotGeo, seaMat);
        dot.position.set(s.x, GEO_SEA_Y + 0.16, s.z);
        board.add(dot);
      }
      const mid = sea[Math.floor(sea.length / 2)];
      if (mid && inView(mid.x)) addBoat(mid.x, mid.z, yaw);
    };
    const seen = new Set();
    for (const t of TERRITORIES) {
      for (const nId of t.neighbors) {
        const key = [t.id, nId].sort().join('|');
        if (seen.has(key) || land.has(key)) continue;
        seen.add(key);
        const n = TERRITORIES.find((x) => x.id === nId);
        if (!n) continue;
        const [ax, , az] = t.pos;
        const [bx, , bz] = n.pos;
        if (Math.abs(bx - ax) > width / 2) {
          // nối vòng qua mép bản đồ (Alaska – Siberia)
          const shift = bx > ax ? -width - 8 : width + 8;
          drawLine(ax, az, bx + shift, bz, 2.8, 0, key);
          drawLine(bx, bz, ax - shift, az, 2.8, 0);
        } else {
          drawLine(ax, az, bx, bz, 2.8, 2.8, key);
        }
      }
    }
  }

  _buildContinentUnderside(poly, cx, cz, depth) {
    const n = poly.length;
    const verts = [];
    for (let i = 0; i < n; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % n];
      const m1x = cx + (p1.x - cx) * 0.72;
      const m1z = cz + (p1.z - cz) * 0.72;
      const m2x = cx + (p2.x - cx) * 0.72;
      const m2z = cz + (p2.z - cz) * 0.72;

      verts.push(p1.x, 0, p1.z, p2.x, 0, p2.z, m1x, -depth * 0.45, m1z);
      verts.push(p2.x, 0, p2.z, m2x, -depth * 0.45, m2z, m1x, -depth * 0.45, m1z);
      verts.push(m1x, -depth * 0.45, m1z, m2x, -depth * 0.45, m2z, cx, -depth, cz);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  _buildBorderRibbon(localPts) {
    const n = localPts.length;
    const verts = [];
    for (let i = 0; i < n; i++) {
      const p1 = localPts[i];
      const p2 = localPts[(i + 1) % n];
      const i1x = p1.x * 0.91, i1z = p1.y * 0.91;
      const o1x = p1.x * 1.0, o1z = p1.y * 1.0;
      const i2x = p2.x * 0.91, i2z = p2.y * 0.91;
      const o2x = p2.x * 1.0, o2z = p2.y * 1.0;

      verts.push(i1x, 0, i1z, o1x, 0, o1z, i2x, 0, i2z);
      verts.push(o1x, 0, o1z, o2x, 0, o2z, i2x, 0, i2z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
  }

  // Chỉ dựng 7 cầu Cửa Ngõ lớn nối giữa 5 đại lục, có đặt cổng gate.glb ngay giữa cầu!
  _buildGateBridges() {
    if (this.geoMode) return this._buildSeaLanes();
    for (const [aId, bId] of GATE_BRIDGES) {
      const itemA = this.islandMeshes.get(aId);
      const itemB = this.islandMeshes.get(bId);
      if (!itemA || !itemB) continue;

      const p1 = new THREE.Vector3(itemA.centroid.x, itemA.baseY + 0.5, itemA.centroid.z);
      const p2 = new THREE.Vector3(itemB.centroid.x, itemB.baseY + 0.5, itemB.centroid.z);
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      mid.y += 1.9;

      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const group = new THREE.Group();

      // Mặt cầu đá rộng + lan can vàng nổi bật
      const segments = 14;
      const dist = p1.distanceTo(p2);
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7, flatShading: true });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, roughness: 0.4 });

      for (let s = 2; s < segments - 2; s++) {
        const u = (s + 0.5) / segments;
        const pt = curve.getPoint(u);
        const tan = curve.getTangent(u);
        const segLen = (dist / segments) * 1.15;

        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, segLen), stoneMat);
        deck.position.copy(pt);
        deck.lookAt(pt.clone().add(tan));
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);
      }

      const railGeo = new THREE.TubeGeometry(curve, 18, 0.14, 6, false);
      const railMesh = new THREE.Mesh(railGeo, goldMat);
      railMesh.position.y = 0.25;
      group.add(railMesh);
      this.terrainFx.decorateGateBridge(group, curve);

      // Holder cho cổng ải gate.glb ở chính giữa cầu
      const gateHolder = new THREE.Group();
      const midPt = curve.getPoint(0.5);
      const midTan = curve.getTangent(0.5);
      gateHolder.position.copy(midPt);
      gateHolder.position.y += 0.2;
      gateHolder.lookAt(midPt.clone().add(midTan));
      group.add(gateHolder);

      this.scene.add(group);
      this.gateBridgeObjects.push({ group, gateHolder, a: aId, b: bId });
    }
  }

  _preloadModels() {
    const loader = new GLTFLoader();
    const targetHeights = {
      centurion: 1.35,
      knight: 1.5,
      horse: 1.4,
      catapult: 1.25,
      gate: 2.1,
      castle: 1.5,
      mountain: 1.4,
      palm: 1.45,
      pine: 1.4,
    };

    Object.entries(MODEL_PATHS).forEach(([key, url]) => {
      loader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          box.getSize(size);
          const fitDim = KAYKIT_FIT[key] ? Math.max(size.x, size.y, size.z) : size.y;
          const scale = fitDim > 0.001 ? (KAYKIT_FIT[key] || targetHeights[key] || 1.2) / fitDim : 1;
          root.scale.setScalar(scale);

          const box2 = new THREE.Box3().setFromObject(root);
          const center2 = new THREE.Vector3();
          box2.getCenter(center2);
          root.position.set(-center2.x, -box2.min.y, -center2.z);

          const wrapper = new THREE.Group();
          wrapper.add(root);
          wrapper.traverse((c) => {
            if (c.isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });

          this.modelTemplates[key] = wrapper;
          this._refreshLoadedModels(key);
        },
        undefined,
        (err) => console.warn(`Model load err (${key}):`, err)
      );
    });

    // Tải 5 asset Sprite-Stack (tạo từ repo danielwh2/sprite-stacking)
    const texLoader = new THREE.TextureLoader();
    const stackSpecs = {
      stack_tree: { foot: 1.5, h: 1.55, slices: 32 },
      stack_mountain: { foot: 2.1, h: 1.75, slices: 32 },
      stack_barracks: { foot: 1.75, h: 1.5, slices: 32 },
      stack_river_bridge: { foot: 1.8, h: 0.9, slices: 32 },
      stack_soldier: { foot: 1.05, h: 1.25, slices: 32 },
    };
    Object.entries(STACK_PATHS).forEach(([key, url]) => {
      texLoader.load(
        url,
        (tex) => {
          const sp = stackSpecs[key] || { foot: 1.4, h: 1.3, slices: 32 };
          this.modelTemplates[key] = buildSpriteStackTemplate(tex, sp.slices, sp.foot, sp.h);
          this._refreshLoadedModels(key);
        },
        undefined,
        (err) => console.warn(`Stack load err (${key}):`, err)
      );
    });

    // Tải 3 quân chủng HD-2D 4 góc xoay (Bộ Binh, Kỵ Binh, Pháo Binh)
    Object.keys(HD2D_UNIT_SPECS).forEach((unitKey) => {
      this.hd2dTextures[unitKey] = {};
      ['front', 'right', 'back', 'left'].forEach((dir) => {
        texLoader.load(`assets/units/turnaround/${unitKey}_${dir}.png`, (t) => {
          t.magFilter = THREE.NearestFilter;
          t.minFilter = THREE.NearestFilter;
          t.colorSpace = THREE.SRGBColorSpace;
          this.hd2dTextures[unitKey][dir] = t;
          if (dir === 'front') this._refreshLoadedModels(`hd2d_${unitKey}`);
        });
      });
    });
  }

  _refreshLoadedModels(key) {
    if (key === 'gate') {
      for (const gb of this.gateBridgeObjects) {
        while (gb.gateHolder.children.length > 0) gb.gateHolder.remove(gb.gateHolder.children[0]);
        gb.gateHolder.add(this.modelTemplates.gate.clone());
      }
      return;
    }

    for (const item of this.islandMeshes.values()) {
      if (['castle', 'mountain', 'palm', 'pine', 'stack_tree', 'stack_mountain', 'stack_barracks', 'stack_river_bridge'].includes(key) || (key.startsWith('kk_') && !key.startsWith('kk_wall'))) {
        this._addBiomeProps(item.propsGroup, item.data, item.localPts);
      }
      if (key.startsWith('kk_wall') || key === 'kk_tower' || key === 'kk_castle') {
        if (this._lastSyncedState) {
          const tState = this._lastSyncedState.territories[item.data.id];
          if (tState) {
            const owner = this._lastSyncedState.players[tState.owner];
            this._rebuildTroopMeshes(item, PLAYER_COLORS[owner?.colorIndex ?? 0]?.three ?? 0x94a3b8, tState.troops);
          }
        }
      }
      if ((['centurion', 'knight', 'horse', 'catapult', 'stack_soldier'].includes(key) || key.startsWith('hd2d_') || key.startsWith('unit_')) && this._lastSyncedState) {
        const tState = this._lastSyncedState.territories[item.data.id];
        if (tState) {
          const owner = this._lastSyncedState.players[tState.owner];
          const colorThree = PLAYER_COLORS[owner?.colorIndex ?? 0]?.three ?? 0x94a3b8;
          this._rebuildTroopMeshes(item, colorThree, tState.troops);
        }
      }
    }
  }

  _addBiomeProps(group, territory, localPts) {
    while (group.children.length > 0) group.remove(group.children[0]);
    if (!localPts || localPts.length < 3) return;

    const kkLayout = BIOME_KAYKIT[territory.biome];
    const propCount = kkLayout ? kkLayout.length : 3;
    const step = Math.max(1, Math.floor(localPts.length / propCount));
    // Chỗ trống: tránh lính ở tâm, tường thành phía sau, sông/cầu và các chi tiết khác
    const taken = [
      { x: 0, z: 0, r: 1.25 },
      { x: 0, z: -1.7, r: 1.15 },
    ];
    const spots = [];
    const ox = group.parent ? group.parent.position.x : 0;
    const oz = group.parent ? group.parent.position.z : 0;
    const pickSpot = (i, rad) => {
      const n = localPts.length;
      for (let shift = 0; shift < n; shift++) {
        const pt = localPts[(i * step + shift) % n];
        for (const sc of [0.62, 0.5, 0.72, 0.4]) {
          const x = pt.x * sc, z = pt.y * sc;
          if (Math.hypot(x, z) * 1.0 > Math.hypot(pt.x, pt.y) - rad * 0.6) continue; // không tràn mép
          if (this.geoMode && (!insidePoly(localPts, x, z) || distToPolyEdge(localPts, x, z) < rad + 0.35)) continue;
          if (!taken.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + rad)) continue;
          if (this.terrainFx.isBlocked(ox + x, oz + z, rad)) continue;
          return [x, z];
        }
      }
      return null;
    };
    for (let i = 0; i < propCount; i++) {

      let tplKey = null;
      if (i === 0 && this.modelTemplates.stack_barracks) {
        tplKey = 'stack_barracks'; // Doanh trại Sprite-Stack trên mỗi vùng!
      } else if (territory.biome === 'coral') {
        tplKey = i === 1 && this.modelTemplates.stack_river_bridge ? 'stack_river_bridge' : 'palm';
      } else if (territory.biome === 'forest') {
        tplKey = i % 2 === 1 && this.modelTemplates.stack_tree ? 'stack_tree' : 'pine';
      } else if (territory.biome === 'frost') {
        tplKey = i === 1 && this.modelTemplates.stack_mountain ? 'stack_mountain' : i === 2 ? 'mountain' : 'pine';
      } else if (territory.biome === 'volcano') {
        tplKey = i < 3 ? 'mountain' : null;
      } else if (territory.biome === 'wind') {
        tplKey = i === 1 && this.modelTemplates.stack_mountain ? 'stack_mountain' : 'stack_tree';
      } else if (territory.biome === 'aether') {
        tplKey = i === 1 ? 'castle' : 'stack_tree';
      }

      // Ưu tiên model KayKit nếu đã tải xong, không thì giữ model cũ
      const kkKey = kkLayout && kkLayout[i];
      if (kkKey && this.modelTemplates[kkKey]) tplKey = kkKey;

      // Chọn chỗ theo layout (không phụ thuộc model đã tải xong chưa) → vị trí cố định, cỏ/đồi tránh đúng chỗ
      const big = /mountain|castle|hills|church|windmill|barracks|tower/.test(kkKey || tplKey || '');
      const rad = big ? 0.75 : 0.5;
      const spot = pickSpot(i, rad);
      if (!spot) continue; // không còn chỗ thoáng → bỏ, đỡ chồng lấn
      const [px, pz] = spot;
      taken.push({ x: px, z: pz, r: rad });
      spots.push({ x: px, z: pz, r: rad });

      if (tplKey && this.modelTemplates[tplKey]) {
        const clone = this.modelTemplates[tplKey].clone();
        clone.position.set(px, 0.76, pz);
        clone.rotation.y = i * 1.9;
        if (tplKey === 'mountain') clone.scale.setScalar(1.15 + (i % 2) * 0.35);
        if (territory.biome === 'volcano' && (tplKey === 'mountain' || tplKey === 'kk_mountain_c')) {
          clone.traverse((c) => {
            if (c.isMesh && c.material) {
              c.material = c.material.clone();
              c.material.color.setHex(0x334155);
            }
          });
        }
        group.add(clone);
      }
    }

    // Hồ dung nham phát sáng cho vùng núi lửa
    if (territory.biome === 'volcano') {
      const lava = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.95, 0.08, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      const sp = pickSpot(1, 0.9);
      if (sp) {
        lava.position.set(sp[0], 0.78, sp[1]);
        spots.push({ x: sp[0], z: sp[1], r: 0.9 });
        group.add(lava);
      }
    }
    this.propSpots.set(territory.id, spots);
  }

  _rebuildTroopMeshes(item, ownerColorHex, troops) {
    while (item.troopsGroup.children.length > 0) {
      item.troopsGroup.remove(item.troopsGroup.children[0]);
    }
    this.hd2dSprites = this.hd2dSprites.filter((e) => e.territoryId !== item.data.id);

    const baseMat = new THREE.MeshStandardMaterial({
      color: ownerColorHex,
      roughness: 0.35,
      metalness: 0.2,
      flatShading: true,
    });

    // Lính đồn trú: voxel pixel 2.5D tĩnh (nhẹ), tối đa 2 con mỗi vùng. Model 3D có hoạt ảnh chỉ dùng khi xông trận.
    // 1-3 quân: Bộ Binh | 4-6: Kỵ Binh | 7-9: Pháo Binh + Bộ Binh | 10+: Pháo Binh + Kỵ Binh
    const unitTypes = garrisonTypes(troops);
    const unitCount = unitTypes.length;
    const layouts = {
      1: [[0, 0]],
      2: [[-0.6, 0.1], [0.6, -0.1]],
    };
    const offsets = layouts[unitCount];

    // Thành luỹ lớn dần theo số quân: 6+ quân dựng tường đá có cổng, 10+ quân thêm tháp canh, 15+ quân thành pháo đài.
    if (troops >= 6 && this.modelTemplates.kk_wall && this.modelTemplates.kk_wall_gate) {
      const wallR = 1.55;
      const segs = troops >= 10 ? [-1.1, -0.55, 0, 0.55, 1.1] : [-0.55, 0, 0.55];
      segs.forEach((ang, k) => {
        const a = Math.PI + ang; // vòng cung phía sau đội hình
        const tpl = k === Math.floor(segs.length / 2) ? this.modelTemplates.kk_wall_gate : this.modelTemplates.kk_wall;
        const w = tpl.clone();
        w.position.set(Math.sin(a) * wallR, 0, Math.cos(a) * wallR);
        w.rotation.y = a; // tường dài theo trục X → tiếp tuyến vòng cung
        w.scale.setScalar(0.75);
        item.troopsGroup.add(w);
      });
      const keepKey = troops >= 15 ? 'kk_castle' : troops >= 10 ? 'kk_tower' : null;
      if (keepKey && this.modelTemplates[keepKey]) {
        const keep = this.modelTemplates[keepKey].clone();
        keep.position.set(0, 0, -wallR - 0.55);
        keep.scale.setScalar(keepKey === 'kk_castle' ? 0.8 : 0.85);
        item.troopsGroup.add(keep);
      }
    }

    offsets.forEach(([ox, oz], idx) => {
      const unitKey = unitTypes[idx];
      const spec = HD2D_UNIT_SPECS[unitKey];
      const discR = unitKey === 'infantry' ? 0.42 : 0.52;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR + 0.08, 0.12, 14), baseMat);
      disc.position.set(ox, 0.06, oz);
      disc.receiveShadow = true;
      item.troopsGroup.add(disc);

      // Lính đồn trú: ảnh pixel 2.5D vẽ tay (4 hướng, đổi theo góc camera) — đẹp & nhẹ hơn voxel khối
      {
        const texSet = this.hd2dTextures[unitKey];
        if (texSet && texSet.front) {
          const mat = new THREE.SpriteMaterial({
            map: texSet.front,
            transparent: true,
            alphaTest: 0.25,
          });
          const sprite = new THREE.Sprite(mat);
          sprite.scale.set(spec.scale, spec.scale, 1);
          sprite.position.set(ox, spec.yOff, oz);
          item.troopsGroup.add(sprite);
          this.hd2dSprites.push({
            territoryId: item.data.id,
            sprite,
            unitKey,
            facingYaw: (idx % 2 === 0 ? 0.3 : -0.3),
            baseY: spec.yOff,
            phase: idx * 1.3,
          });
        }
      }
    });
  }

  // Phóng to số quân + bật số +N nổi bên cạnh khi thêm quân hoặc điều quân tới!
  showTroopGainPopup(territoryId, amount) {
    const item = this.islandMeshes.get(territoryId);
    if (!item || !amount || amount <= 0) return;

    item.troopBadgeEl.classList.remove('pop-gain');
    void item.troopBadgeEl.offsetWidth;
    item.troopBadgeEl.classList.add('pop-gain');

    const plus = document.createElement('span');
    plus.className = 'troop-plus-float';
    plus.textContent = `+${amount}`;
    item.labelEl.appendChild(plus);
    setTimeout(() => plus.remove(), 1500);
  }

  // Xóa và vẽ các mũi tên chiến thuật 3D (Đỏ ⚔️ = Tấn công, Xanh 🛡️ = Điều quân)
  clearTacticalArrows() {
    for (const a of this.tacticalArrows) {
      this.scene.remove(a.group);
      if (a.badgeEl) a.badgeEl.remove();
    }
    this.tacticalArrows = [];
  }

  addTacticalArrow(fromId, toId, kind = 'attack') {
    const fromItem = this.islandMeshes.get(fromId);
    const toItem = this.islandMeshes.get(toId);
    if (!fromItem || !toItem) return;

    const start = new THREE.Vector3(fromItem.centroid.x, fromItem.baseY + 1.6, fromItem.centroid.z);
    const end = new THREE.Vector3(toItem.centroid.x, toItem.baseY + 1.6, toItem.centroid.z);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    mid.y += 4.2;

    const colorHex = kind === 'attack' ? 0xef4444 : 0x38bdf8;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const group = new THREE.Group();

    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 20, 0.22, 8, false),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 })
    );
    group.add(tube);

    // Đầu mũi tên hình nón trỏ về đích
    const tipPos = curve.getPoint(0.92);
    const tipTan = curve.getTangent(0.92).normalize();
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 1.5, 8),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    cone.position.copy(tipPos);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTan);
    group.add(cone);

    this.scene.add(group);

    // Biểu tượng nổi ⚔️ hoặc 🛡️ ở đỉnh mũi tên
    const badgeEl = document.createElement('div');
    badgeEl.className = `arrow-badge ${kind}`;
    badgeEl.textContent = kind === 'attack' ? '⚔️' : '🛡️';
    this.labelsLayer.appendChild(badgeEl);

    this.tacticalArrows.push({ group, badgeEl, apex: curve.getPoint(0.5) });
  }

  // Hiệu ứng 2 đạo quân kiểu Clash of Clans lao vào chém nhau + lửa bùng cháy!
  /**
   * Giao tranh. Có model 3D thì diễn cả trận (xúc xắc 3D + lính đấu tay đôi) và trả về thời lượng (ms)
   * để game chờ; chưa tải xong thì dùng hiệu ứng chibi ngắn cũ (trả về 0).
   */
  triggerFieryClash(fromId, toId, atkColorHex = 0xef4444, defColorHex = 0x3b82f6, outcome = null, speed = 1) {
    this.clashTimers.set(fromId, 1.1);
    this.clashTimers.set(toId, 1.1);
    this.clashTotal.set(fromId, 1.1);
    this.clashTotal.set(toId, 1.1);
    this.spawnAttackEffect(fromId, toId, 0xf97316);

    if (outcome && this.battle && this.animUnits?.isReady()) {
      const ms = this.battle.start(fromId, toId, atkColorHex, defColorHex, outcome, speed);
      // keep both territories raised until the fight is over
      const secs = Math.max(1.1, ms / 1000 + 0.4);
      this.clashTimers.set(fromId, secs);
      this.clashTimers.set(toId, secs);
      this.clashTotal.set(fromId, secs);
      this.clashTotal.set(toId, secs);
      return ms;
    }

    const fromItem = this.islandMeshes.get(fromId);
    const toItem = this.islandMeshes.get(toId);
    if (fromItem && toItem) {
      const pA = new THREE.Vector3(fromItem.centroid.x, fromItem.baseY + 0.85, fromItem.centroid.z);
      const pB = new THREE.Vector3(toItem.centroid.x, toItem.baseY + 0.85, toItem.centroid.z);
      const mid = pA.clone().add(pB).multiplyScalar(0.5);
      const dir = pB.clone().sub(pA).normalize();
      const perp = new THREE.Vector3(-dir.z, 0, dir.x);

      // Hiệu ứng pixel chém kiếm (Double Slash) & vòng lửa (Fire Ring) từ patch-gg/pixelfx
      if (this.pixelVfx) {
        this.pixelVfx.spawn('slash', mid.clone().add(new THREE.Vector3(0, 1.5, 0)));
        this.pixelVfx.spawn('fire', pB.clone().add(new THREE.Vector3(0, 1.1, 0)));
      }

      // Chiến binh chibi (khi model 3D chưa tải xong)
      for (let i = 0; i < 3; i++) {
        const lane = (i - 1) * 1.05;
        const atkStart = pA.clone().addScaledVector(perp, lane);
        const atkMeet = mid.clone().addScaledVector(dir, -0.75).addScaledVector(perp, lane * 0.7);
        const atkW = createClashWarrior(atkColorHex);
        atkW.position.copy(atkStart);
        atkW.lookAt(pB);
        this.scene.add(atkW);
        this.skirmishActors.push({ mesh: atkW, start: atkStart, meet: atkMeet, life: 1.85, maxLife: 1.85, phase: i * 1.4 });

        const defStart = pB.clone().addScaledVector(perp, lane);
        const defMeet = mid.clone().addScaledVector(dir, 0.75).addScaledVector(perp, lane * 0.7);
        const defW = createClashWarrior(defColorHex);
        defW.position.copy(defStart);
        defW.lookAt(pA);
        this.scene.add(defW);
        this.skirmishActors.push({ mesh: defW, start: defStart, meet: defMeet, life: 1.85, maxLife: 1.85, phase: i * 1.4 + 0.7 });
      }
    }

    [fromId, toId].forEach((id) => {
      const item = this.islandMeshes.get(id);
      if (!item) return;
      const basePos = new THREE.Vector3(item.centroid.x, item.baseY + 1.2, item.centroid.z);
      for (let i = 0; i < 16; i++) {
        const fColor = i % 2 === 0 ? 0xf97316 : 0xfef08a;
        const p = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28 + Math.random() * 0.18, 0),
          new THREE.MeshBasicMaterial({ color: fColor, transparent: true, opacity: 1 })
        );
        p.position.copy(basePos).add(
          new THREE.Vector3((Math.random() - 0.5) * 3.5, 0, (Math.random() - 0.5) * 3.5)
        );
        this.scene.add(p);
        this.particles.push({
          mesh: p,
          vel: new THREE.Vector3((Math.random() - 0.5) * 3, 4 + Math.random() * 5, (Math.random() - 0.5) * 3),
          life: 1.1,
          maxLife: 1.1,
          isFire: true,
        });
      }
    });
    return 0;
  }

  // Độ cao mặt đất (đã tính cả lúc đảo nhấp nhô khi giao tranh) tại (x,z): lấy đảo gần nhất trong 2 đảo.
  _groundFnBetween(itemA, itemB) {
    return (x, z) => {
      const dA = (x - itemA.centroid.x) ** 2 + (z - itemA.centroid.z) ** 2;
      const dB = (x - itemB.centroid.x) ** 2 + (z - itemB.centroid.z) ** 2;
      return (dA <= dB ? itemA : itemB).group.position.y + 0.78;
    };
  }

  // Biên đạo trận đánh: 2 phe chạy vào ranh giới, vung kiếm/rìu, bên thua ngã xuống, bên thắng ăn mừng.
  // 3 lính xông trận, quân chủng theo số quân của vùng (cùng quy tắc với lính đồn trú).
  _squadTypes(item, n = 3, troopsOverride = null) {
    const troops = troopsOverride ?? this._lastSyncedState?.territories[item.data.id]?.troops ?? 1;
    const types = garrisonTypes(troops);
    if (troops >= 4 && !types.includes('cavalry')) types.push('cavalry');
    while (types.length < n) types.push('infantry');
    return types.slice(0, n);
  }

  // Hiệu ứng đoàn quân hành quân hỗ trợ + vòng khiên xanh lan tỏa khi đến đích
  triggerFortifyMarch(fromId, toId, colorHex = 0x38bdf8) {
    const fromItem = this.islandMeshes.get(fromId);
    const toItem = this.islandMeshes.get(toId);
    if (!fromItem || !toItem) return;

    // Lính có hoạt ảnh đi bộ hàng dọc sang vùng bạn, tới nơi thì ăn mừng.
    if (this.animUnits && this.animUnits.isReady()) {
      const au = this.animUnits;
      const a = new THREE.Vector3(fromItem.centroid.x, 0, fromItem.centroid.z);
      const b = new THREE.Vector3(toItem.centroid.x, 0, toItem.centroid.z);
      const dir = b.clone().sub(a).normalize();
      const perp = new THREE.Vector3(-dir.z, 0, dir.x);
      const ground = this._groundFnBetween(fromItem, toItem);
      for (let i = 0; i < 3; i++) {
        const off = (i - 1) * 0.55;
        const start = a.clone().addScaledVector(perp, off).addScaledVector(dir, -i * 0.5);
        const end = b.clone().addScaledVector(perp, off).addScaledVector(dir, -i * 0.5);
        const u = au.spawn(this._squadTypes(fromItem)[i] === 'artillery' ? 'infantry' : this._squadTypes(fromItem)[i], colorHex, start, b);
        if (!u) continue;
        u.groundFn = ground;
        const speed = start.distanceTo(end) / 1.9;
        au.moveTo(u, end, speed, speed > 2.4 ? 'run' : 'walk', () => {
          au.cheer(u);
          if (i === 0) this._spawnShieldWave(new THREE.Vector3(end.x, toItem.baseY + 0.55, end.z));
          au.schedule(u, u.time + 0.9, () => au.remove(u));
        });
      }
      return;
    }

    const start = new THREE.Vector3(fromItem.centroid.x, fromItem.baseY + 0.9, fromItem.centroid.z);
    const end = new THREE.Vector3(toItem.centroid.x, toItem.baseY + 0.9, toItem.centroid.z);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    mid.y += 2.2;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);

    for (let i = 0; i < 3; i++) {
      const w = createClashWarrior(colorHex);
      w.position.copy(start);
      this.scene.add(w);
      this.marchingSquads.push({
        mesh: w,
        curve,
        progress: -i * 0.14,
        endPos: end.clone(),
        spawnedWave: i > 0, // Chỉ người dẫn đầu kích hoạt vòng khiên khi tới đích
      });
    }
  }

  _spawnShieldWave(pos) {
    if (this.pixelVfx) {
      this.pixelVfx.spawn('shield', pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.05, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.35, pos.z);
    this.scene.add(ring);
    this.shieldWaves.push({ mesh: ring, life: 1.1, maxLife: 1.1 });
  }

  // Glow a group of territories (e.g. one continent) until cleared with an empty list
  setFocusIds(ids = []) {
    this.focusIds = new Set(ids);
  }

  syncState(gameState, selectedId = null, highlightedIds = new Set(), targetId = null) {
    this._lastSyncedState = gameState;
    this.selectedId = selectedId;
    this.highlightedIds = highlightedIds;

    for (const [id, item] of this.islandMeshes.entries()) {
      if (this.heldIds.has(id)) continue; // đang giao tranh → cập nhật khi trận xong
      this._applyTerritoryState(item, gameState);
    }

    // Cập nhật mũi tên chiến thuật theo đảo đang chọn
    this._syncArrows(gameState, selectedId, highlightedIds, targetId);
  }

  holdTerritories(ids) {
    ids.forEach((id) => this.heldIds.add(id));
  }

  releaseTerritories(ids) {
    ids.forEach((id) => this.heldIds.delete(id));
    if (!this._lastSyncedState) return;
    for (const id of ids) {
      const item = this.islandMeshes.get(id);
      if (item) this._applyTerritoryState(item, this._lastSyncedState);
    }
  }

  _applyTerritoryState(item, gameState) {
    {
      const tState = gameState.territories[item.data.id];
      if (!tState) return;

      const owner = gameState.players[tState.owner];
      const colorObj = PLAYER_COLORS[owner?.colorIndex ?? 0];
      const colorHex = colorObj ? colorObj.hex : '#94a3b8';
      const colorThree = colorObj ? colorObj.three : 0x94a3b8;

      item.borderMesh.material.color.setHex(colorThree);
      item.troopBadgeEl.textContent = String(tState.troops);
      item.troopBadgeEl.style.background = colorHex;

      if (item._lastOwner !== tState.owner || item._lastTroops !== tState.troops) {
        this._rebuildTroopMeshes(item, colorThree, tState.troops);
        item._lastOwner = tState.owner;
        item._lastTroops = tState.troops;
      }
    }
  }

  _syncArrows(gameState, selectedId, highlightedIds, targetId) {
    this.clearTacticalArrows();
    if (selectedId && targetId) {
      const kind = gameState.phase === 'FORTIFY' ? 'fortify' : 'attack';
      this.addTacticalArrow(selectedId, targetId, kind);
    } else if (selectedId && highlightedIds.size > 0) {
      const kind = gameState.phase === 'FORTIFY' ? 'fortify' : 'attack';
      // Hiển thị mũi tên gợi ý tới các mục tiêu trực tiếp (giới hạn 4 mũi tên để gọn)
      let shown = 0;
      for (const hId of highlightedIds) {
        if (shown >= 4) break;
        this.addTacticalArrow(selectedId, hId, kind);
        shown++;
      }
    }
  }

  spawnAttackEffect(fromId, toId, colorHex = 0xfef08a) {
    const fromItem = this.islandMeshes.get(fromId);
    const toItem = this.islandMeshes.get(toId);
    if (!fromItem || !toItem) return;

    const start = new THREE.Vector3(fromItem.centroid.x, fromItem.baseY + 1.8, fromItem.centroid.z);
    const end = new THREE.Vector3(toItem.centroid.x, toItem.baseY + 1.8, toItem.centroid.z);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    mid.y += 5.5;

    const proj = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    proj.position.copy(start);
    this.scene.add(proj);

    this.projectiles.push({
      mesh: proj,
      curve: new THREE.QuadraticBezierCurve3(start, mid, end),
      progress: 0,
      endPos: end,
      colorHex,
    });
  }

  _spawnBurst(pos, colorHex) {
    for (let i = 0; i < 14; i++) {
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 0.25, 0.25),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 })
      );
      p.position.copy(pos);
      this.scene.add(p);
      this.particles.push({
        mesh: p,
        vel: new THREE.Vector3((Math.random() - 0.5) * 9, Math.random() * 6 + 2, (Math.random() - 0.5) * 9),
        life: 0.75,
        maxLife: 0.75,
      });
    }
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.desiredTarget = null;
      this.desiredCamPos = null;
    });

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.keysPressed.add(e.code);
        this.desiredTarget = null;
        this.desiredCamPos = null;
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keysPressed.delete(e.code);
    });

    dom.addEventListener('pointermove', (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._updateHover();
    });

    dom.addEventListener('pointerup', (e) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hitId = this._pickTerritory();
      if (hitId && this.onTerritoryClick) this.onTerritoryClick(hitId);
    });

    window.addEventListener('resize', () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this._fitMaxDistance();
    });
  }

  _pickTerritory() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hitMeshes = Array.from(this.islandMeshes.values()).map((i) => i.hitMesh);
    const intersects = this.raycaster.intersectObjects(hitMeshes, false);
    return intersects.length > 0 ? intersects[0].object.userData.territoryId : null;
  }

  _updateHover() {
    const hitId = this._pickTerritory();
    this.hoveredId = hitId;
    this.renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
  }

  // Stop drawing the 3D world while the full-screen 2D map covers it
  setPaused(on) {
    this.paused = !!on;
    this.renderer.domElement.style.visibility = on ? 'hidden' : '';
    if (this.labelsLayer) this.labelsLayer.style.visibility = on ? 'hidden' : '';
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    if (this.paused) {
      this.clock.getDelta(); // drop the paused time so nothing jumps on resume
      return;
    }
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Di chuyển camera tự do (WASD / Phím mũi tên: trái, phải, tiến, lùi theo góc nhìn hiện tại)
    if (this.keysPressed.size > 0) {
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() > 0.0001) forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

      const camDistNow = this.camera.position.distanceTo(this.controls.target);
      const panStep = Math.max(26, camDistNow * 0.72) * dt;
      const move = new THREE.Vector3();
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) move.add(forward);
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) move.sub(forward);
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) move.add(right);
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) move.sub(right);

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(panStep);
        this.controls.target.add(move);
        this.camera.position.add(move);
        const pb = this.panBounds || { x0: -58, x1: 58, z0: -52, z1: 52 };
        this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, pb.x0, pb.x1);
        this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, pb.z0, pb.z1);
      }
    }

    if (this.desiredTarget) {
      this.controls.target.lerp(this.desiredTarget, 0.08);
      if (this.desiredCamPos) {
        this.camera.position.lerp(this.desiredCamPos, 0.07);
      }
      if (this.controls.target.distanceTo(this.desiredTarget) < 0.25 &&
          (!this.desiredCamPos || this.camera.position.distanceTo(this.desiredCamPos) < 0.4)) {
        this.desiredTarget = null;
        this.desiredCamPos = null;
      }
    }

    // Hiệu ứng Spotlight mờ dần
    if (this.spotlightTimer > 0) {
      this.spotlightTimer -= dt;
      if (this.spotlightTimer <= 0) {
        this.spotlightBeam.visible = false;
        this.spotlightHalo.visible = false;
      } else {
        const fade = Math.min(1, this.spotlightTimer / 0.6);
        this.spotlightBeam.material.opacity = 0.24 * fade;
        this.spotlightHalo.material.opacity = 0.85 * fade;
        const pulse = (1 + Math.sin(elapsed * 8) * 0.08) * (this.spotlightScale || 1);
        this.spotlightHalo.scale.set(pulse, 1, pulse);
      }
    }
    this.controls.update();

    // Sóng biển nhẹ
    const seaPos = this.seaMesh.geometry.attributes.position;
    for (let i = 0; i < seaPos.count; i++) {
      const bx = this.seaBasePositions[i * 3];
      const bz = this.seaBasePositions[i * 3 + 2];
      const amp = this.seaAmp ?? 0.35;
      seaPos.setY(i, Math.sin(bx * 0.1 + elapsed * 1.3) * amp + Math.cos(bz * 0.1 + elapsed) * amp);
    }
    seaPos.needsUpdate = true;
    for (const b of this.ferryBoats || []) {
      b.position.y = b.userData.baseY + Math.sin(elapsed * 1.6 + b.userData.phase) * 0.08;
      b.rotation.z = Math.sin(elapsed * 1.2 + b.userData.phase) * 0.06;
    }

    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 55) c.position.x = -55;
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const projVec = new THREE.Vector3();
    const camDist = this.camera.position.distanceTo(this.controls.target);

    for (const [id, item] of this.islandMeshes.entries()) {
      const isSelected = id === this.selectedId;
      const isHighlighted = this.highlightedIds.has(id);
      const isHovered = id === this.hoveredId;
      const isFocus = this.focusIds.has(id);
      const focusGlow = isFocus ? (Math.sin(elapsed * 5) > 0 ? 0x7a6414 : 0x4a3c0c) : null;

      let clashLift = 0;
      const clashLeft = this.clashTimers.get(id) || 0;
      if (clashLeft > 0) {
        const nextT = Math.max(0, clashLeft - dt);
        if (nextT === 0) {
          this.clashTimers.delete(id);
          item.topMesh.material.emissive.setHex(item.baseEmissive ?? 0x000000);
        } else {
          this.clashTimers.set(id, nextT);
          // rise fast, hover high above its neighbours, settle back at the end
          const total = this.clashTotal.get(id) || 1.1;
          const ease = Math.min(1, (total - nextT) / 0.35, nextT / 0.45);
          const e = ease * ease * (3 - 2 * ease);
          clashLift = (1.8 * this._viewScale()) * e + Math.sin(elapsed * 6) * 0.06 * e;
          item.topMesh.material.emissive.setHex(0x9a3412);
        }
      }

      if (this.geoMode) {
        // Bàn cờ liền: không nhấc vùng lên (sông, núi, đường nằm trên mặt đất chung) — chỉ sáng màu
        item.group.position.y = item.baseY + clashLift;
        if (clashLeft <= 0) {
          item.topMesh.material.emissive.setHex(isSelected ? 0x5a4a10 : focusGlow ?? (isHovered ? 0x2a2410 : isHighlighted ? 0x3a1a10 : item.baseEmissive ?? 0x000000));
        }
      } else {
        item.group.position.y = item.baseY + clashLift + (isSelected ? 0.35 : isFocus ? 0.3 : isHovered ? 0.18 : 0);
        if (isFocus && clashLeft <= 0) item.topMesh.material.emissive.setHex(focusGlow);
        else if (!isFocus && clashLeft <= 0 && item.focusWas) item.topMesh.material.emissive.setHex(item.baseEmissive ?? 0x000000);
        item.focusWas = isFocus;
      }
      item.borderMesh.material.opacity = isSelected || isHighlighted || clashLeft > 0 ? 1.0 : 0.78;

      // Hiện tên gọn gàng: chỉ khi hover, đang chọn, là mục tiêu, zoom rất gần, hoặc bật nút Hiện Tên
      const showName = this.showAllNames || isHovered || isSelected || isHighlighted || isFocus || clashLeft > 0 || camDist < 34;
      item.nameEl.classList.toggle('hidden', !showName);

      projVec.set(item.centroid.x, item.group.position.y + 2.2, item.centroid.z);
      projVec.project(this.camera);

      if (projVec.z > 1) {
        item.labelEl.style.opacity = '0';
      } else {
        item.labelEl.style.opacity = '1';
        item.labelEl.style.left = `${(projVec.x * 0.5 + 0.5) * w}px`;
        item.labelEl.style.top = `${(-projVec.y * 0.5 + 0.5) * h}px`;
      }
    }

    // Continent names when zoomed far out (and per-territory names are not forced on)
    const farOut = !this.showAllNames && camDist > (this.overviewDist ? this.overviewDist * 0.6 : 72);
    for (const l of this.continentLabels || []) {
      projVec.set(l.pos.x, l.pos.y + 3.5, l.pos.z).project(this.camera);
      const visible = farOut && projVec.z <= 1;
      l.el.classList.toggle('shown', visible);
      if (visible) {
        l.el.style.left = `${(projVec.x * 0.5 + 0.5) * w}px`;
        l.el.style.top = `${(-projVec.y * 0.5 + 0.5) * h}px`;
      }
    }

    // Cập nhật vị trí icon ⚔️ / 🛡️ trên đỉnh mũi tên 3D
    for (const a of this.tacticalArrows) {
      projVec.copy(a.apex);
      projVec.y += 0.6;
      projVec.project(this.camera);
      if (projVec.z > 1) {
        a.badgeEl.style.opacity = '0';
      } else {
        a.badgeEl.style.opacity = '1';
        a.badgeEl.style.left = `${(projVec.x * 0.5 + 0.5) * w}px`;
        a.badgeEl.style.top = `${(-projVec.y * 0.5 + 0.5) * h}px`;
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += dt * 2.1;
      if (p.progress >= 1) {
        this.scene.remove(p.mesh);
        this._spawnBurst(p.endPos, p.colorHex);
        this.projectiles.splice(i, 1);
      } else {
        p.mesh.position.copy(p.curve.getPoint(p.progress));
      }
    }

    // Hoạt ảnh chiến binh Clash-style lao vào vung kiếm giao tranh
    for (let i = this.skirmishActors.length - 1; i >= 0; i--) {
      const s = this.skirmishActors[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.skirmishActors.splice(i, 1);
      } else {
        const tElapsed = s.maxLife - s.life;
        const chargeT = Math.min(1, tElapsed / 0.42);
        s.mesh.position.lerpVectors(s.start, s.meet, chargeT);
        s.mesh.position.y += Math.abs(Math.sin(elapsed * 16 + s.phase)) * 0.35;
        if (s.mesh.userData.swordPivot) {
          s.mesh.userData.swordPivot.rotation.x = Math.sin(elapsed * 24 + s.phase) * 1.15;
        }
      }
    }

    // Hoạt ảnh đoàn quân hành quân hỗ trợ (Điều quân)
    for (let i = this.marchingSquads.length - 1; i >= 0; i--) {
      const m = this.marchingSquads[i];
      m.progress += dt * 1.15;
      if (m.progress >= 1) {
        if (!m.spawnedWave) this._spawnShieldWave(m.endPos);
        this.scene.remove(m.mesh);
        this.marchingSquads.splice(i, 1);
      } else if (m.progress >= 0) {
        const pt = m.curve.getPoint(m.progress);
        const tan = m.curve.getTangent(m.progress);
        m.mesh.position.copy(pt);
        m.mesh.position.y += Math.abs(Math.sin(elapsed * 14 + i)) * 0.28;
        m.mesh.lookAt(pt.clone().add(tan));
      }
    }

    // Vòng khiên xanh lan tỏa khi điều quân tới nơi
    for (let i = this.shieldWaves.length - 1; i >= 0; i--) {
      const sw = this.shieldWaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        this.shieldWaves.splice(i, 1);
      } else {
        const p = 1 - sw.life / sw.maxLife;
        sw.mesh.scale.setScalar(1 + p * 4.5);
        sw.mesh.material.opacity = sw.life / sw.maxLife;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      } else {
        if (!pt.isFire) pt.vel.y -= 14 * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        pt.mesh.material.opacity = pt.life / (pt.maxLife || 0.75);
      }
    }

    // Cập nhật hướng nhìn HD-2D 4-góc xoay (front/right/back/left) theo camera 3D
    const camYaw = Math.atan2(
      this.camera.position.x - this.controls.target.x,
      this.camera.position.z - this.controls.target.z
    );
    for (const u of this.hd2dSprites) {
      const texSet = this.hd2dTextures[u.unitKey];
      if (!texSet) continue;
      const rel = (((camYaw - u.facingYaw) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      let dir = 'front';
      if (rel >= Math.PI * 0.25 && rel < Math.PI * 0.75) dir = 'right';
      else if (rel >= Math.PI * 0.75 && rel < Math.PI * 1.25) dir = 'back';
      else if (rel >= Math.PI * 1.25 && rel < Math.PI * 1.75) dir = 'left';
      if (texSet[dir] && u.sprite.material.map !== texSet[dir]) {
        u.sprite.material.map = texSet[dir];
        u.sprite.material.needsUpdate = true;
      }
      u.sprite.position.y = u.baseY + Math.sin(elapsed * 3.2 + u.phase) * 0.06;
    }

    if (this.pixelVfx) this.pixelVfx.update(dt);
    if (this.animUnits) this.animUnits.update(dt);
    if (this.battle) this.battle.update(dt);
    this.terrainFx.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

export class UnitShowcase3D {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);

    const w = container.clientWidth || 380;
    const h = container.clientHeight || 240;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 50);
    this.camera.position.set(0, 1.8, 3.8);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 0.7, 0);

    this.scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 1.1));
    const dir = new THREE.DirectionalLight(0xfffbeb, 1.5);
    dir.position.set(3, 5, 4);
    this.scene.add(dir);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.25, 0.18, 24),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 })
    );
    base.position.y = -0.09;
    this.scene.add(base);

    this.holder = new THREE.Group();
    this.scene.add(this.holder);
    this.loader = new GLTFLoader();
    this.texLoader = new THREE.TextureLoader();
    this.active = false;
    // Quân chủng có hoạt ảnh: tự diễn lần lượt Đứng → Đi → Tấn công → Ăn mừng
    this.animUnits = new AnimatedUnitManager(this.scene);
    this.animUnits.onReady = () => { if (this._pendingKey) this.showModel(this._pendingKey); };
    this.showUnit = null;
    this.clock = new THREE.Clock();
    this._loop();
  }

  showModel(key) {
    this.active = true;
    this.hd2dSpin = null;
    while (this.holder.children.length > 0) this.holder.remove(this.holder.children[0]);
    if (this.showUnit) this.animUnits.dispose(this.showUnit);
    this.showUnit = null;

    const unitKey = key.replace('hd2d_', '');
    if (['infantry', 'cavalry', 'artillery'].includes(unitKey)) {
      this._pendingKey = key;
      if (!this.animUnits.isReady(unitKey)) return; // gọi lại khi tải xong
      const u = this.animUnits.spawn(unitKey, 0xef4444, new THREE.Vector3(0, 0, 0), null);
      if (u) {
        u.root.rotation.y = 0.5;
        this.showUnit = u;
        this.showCycle = { i: 0, t: 0 };
        return;
      }
    }

    if (key.startsWith('hd2d_')) {
      const unitKey = key.replace('hd2d_', '');
      const dirTex = {};
      ['front', 'right', 'back', 'left'].forEach((d) => {
        this.texLoader.load(`assets/units/turnaround/${unitKey}_${d}.png`, (t) => {
          t.magFilter = THREE.NearestFilter;
          t.minFilter = THREE.NearestFilter;
          t.colorSpace = THREE.SRGBColorSpace;
          dirTex[d] = t;
          if (d === 'front' && this.hd2dSpin) {
            this.hd2dSpin.mat.map = t;
            this.hd2dSpin.mat.needsUpdate = true;
          }
        });
      });
      const mat = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.25 });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(2.1, 2.1, 1);
      sp.position.y = 1.05;
      this.holder.add(sp);
      this.hd2dSpin = { mat, dirTex, spin: 0 };
      return;
    }

    if (STACK_PATHS[key]) {
      this.texLoader.load(STACK_PATHS[key], (tex) => {
        const stack = buildSpriteStackTemplate(tex, 32, 1.85, 1.85);
        this.holder.add(stack);
      });
      return;
    }
    const url = MODEL_PATHS[key];
    if (!url) return;
    this.loader.load(url, (gltf) => {
      const root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = size.y > 0.001 ? 1.6 / size.y : 1;
      root.scale.setScalar(scale);

      const box2 = new THREE.Box3().setFromObject(root);
      const center2 = new THREE.Vector3();
      box2.getCenter(center2);
      root.position.set(-center2.x, -box2.min.y, -center2.z);
      this.holder.add(root);
    });
  }

  resize() {
    const w = this.container.clientWidth || 380;
    const h = this.container.clientHeight || 240;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    if (!this.active) return;
    if (this.hd2dSpin) {
      this.hd2dSpin.spin += 0.014;
      const ang = ((Math.atan2(this.camera.position.x, this.camera.position.z) + this.hd2dSpin.spin) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      let dir = 'front';
      if (ang >= Math.PI * 0.25 && ang < Math.PI * 0.75) dir = 'right';
      else if (ang >= Math.PI * 0.75 && ang < Math.PI * 1.25) dir = 'back';
      else if (ang >= Math.PI * 1.25 && ang < Math.PI * 1.75) dir = 'left';
      if (this.hd2dSpin.dirTex[dir]) {
        this.hd2dSpin.mat.map = this.hd2dSpin.dirTex[dir];
        this.hd2dSpin.mat.needsUpdate = true;
      }
    } else {
      this.holder.rotation.y += 0.01;
    }
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.showUnit) {
      const SEQ = [['idle', 2.2], ['walk', 2.4], ['attack', 2.6], ['cheer', 2.2]];
      const c = this.showCycle;
      c.t += dt;
      if (c.t >= SEQ[c.i][1]) {
        c.t = 0;
        c.i = (c.i + 1) % SEQ.length;
        const st = SEQ[c.i][0];
        if (st === 'attack') this.animUnits.startAttack(this.showUnit, new THREE.Vector3(0, 0, 3).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.showUnit.root.rotation.y));
        else this.animUnits.setState(this.showUnit, st);
      }
      this.showUnit.root.rotation.y += dt * 0.35;
    }
    this.animUnits.update(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
