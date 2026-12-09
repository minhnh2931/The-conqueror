import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Nâng cấp địa hình cho các đảo bay:
//  1. Mặt đất có vân theo biome + cỏ/hoa/đá nhỏ rải khắp (InstancedMesh, cỏ đung đưa bằng shader)
//  2. Địa hình nhô khối: đồi gợn, núi nhô (mũ tuyết / miệng lửa), vách đá lởm chởm quanh mép đại lục
//  3. Thời tiết theo vùng: tuyết, tro lửa, lá rơi, cánh hoa bay theo gió, đốm sáng huyền bí, lấp lánh biển
//  4. Sông có vân nước chảy, thác đổ khỏi mép đảo + bụi nước, cầu gỗ bắc qua sông, đèn lồng trên cầu cửa ngõ

const GROUND_Y = 0.76; // mặt trên của vùng đất (toạ độ cục bộ của group vùng)

// Xoay vòng số ngẫu nhiên cố định theo hạt giống → bản đồ dựng lại vẫn giống hệt
function rng(seed) {
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
  s = s || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, zi = pts[i].y, xj = pts[j].x, zj = pts[j].y;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function polyArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j].x * pts[i].y - pts[i].x * pts[j].y;
  return Math.abs(a) / 2;
}

// ---------------------------------------------------------------- 1. Vân mặt đất
const groundTexCache = new Map();
function groundTextures(biome) {
  if (groundTexCache.has(biome)) return groundTexCache.get(biome);
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const r = rng('ground_' + biome);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  // mảng sáng/tối lớn (đất loang)
  for (let i = 0; i < 70; i++) {
    const v = 205 + Math.floor(r() * 50);
    g.fillStyle = `rgba(${v},${v},${v},0.35)`;
    g.beginPath();
    g.ellipse(r() * S, r() * S, 10 + r() * 34, 8 + r() * 26, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // hạt nhỏ: cỏ, sỏi, tinh thể tuyết…
  const speck = { forest: 900, wind: 700, aether: 600, coral: 500, frost: 400, volcano: 650 }[biome] ?? 600;
  for (let i = 0; i < speck; i++) {
    const dark = r() < 0.6;
    const v = dark ? 150 + Math.floor(r() * 50) : 235 + Math.floor(r() * 20);
    g.fillStyle = `rgba(${v},${v},${v},0.55)`;
    const x = r() * S, y = r() * S;
    if (biome === 'forest' || biome === 'wind' || biome === 'aether') g.fillRect(x, y, 1.5, 3 + r() * 3); // ngọn cỏ
    else g.fillRect(x, y, 2, 2);
  }
  if (biome === 'coral') {
    // gợn cát
    g.strokeStyle = 'rgba(190,170,130,0.35)';
    g.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      const y0 = r() * S;
      for (let x = 0; x <= S; x += 8) g.lineTo(x, y0 + Math.sin(x * 0.06 + i) * 4);
      g.stroke();
    }
  }
  let emissiveMap = null;
  if (biome === 'volcano') {
    // vết nứt dung nham phát sáng (emissiveMap)
    const e = document.createElement('canvas');
    e.width = e.height = S;
    const eg = e.getContext('2d');
    eg.fillStyle = '#000';
    eg.fillRect(0, 0, S, S);
    for (const ctx of [g, eg]) {
      ctx.strokeStyle = ctx === g ? 'rgba(40,30,30,0.8)' : '#ff6a1a';
      ctx.lineWidth = ctx === g ? 3 : 1.6;
    }
    for (let i = 0; i < 14; i++) {
      let x = r() * S, y = r() * S;
      const pts = [[x, y]];
      for (let k = 0; k < 6; k++) {
        x += (r() - 0.5) * 40; y += (r() - 0.5) * 40;
        pts.push([x, y]);
      }
      for (const ctx of [g, eg]) {
        ctx.beginPath();
        pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.stroke();
      }
    }
    emissiveMap = new THREE.CanvasTexture(e);
  }
  if (biome === 'frost') {
    // vệt băng xanh nhạt
    g.strokeStyle = 'rgba(160,200,235,0.45)';
    g.lineWidth = 2;
    for (let i = 0; i < 20; i++) {
      g.beginPath();
      g.moveTo(r() * S, r() * S);
      g.lineTo(r() * S, r() * S);
      g.stroke();
    }
  }
  const map = new THREE.CanvasTexture(c);
  for (const t of [map, emissiveMap]) {
    if (!t) continue;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(0.32, 0.32);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  }
  const res = { map, emissiveMap };
  groundTexCache.set(biome, res);
  return res;
}

// ---------------------------------------------------------------- cỏ & đá nhỏ
function bladeGeometry() {
  // 3 lá cỏ tam giác xoay chéo nhau
  const pos = [];
  const blades = [[0, 0.17], [2.1, 0.14], [4.2, 0.12]];
  for (const [a, h] of blades) {
    const dx = Math.cos(a) * 0.035, dz = Math.sin(a) * 0.035;
    const lean = 0.03;
    pos.push(-dx, 0, -dz, dx, 0, dz, Math.cos(a + 1.57) * lean, h, Math.sin(a + 1.57) * lean);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const BLADE_GEO = bladeGeometry();
const PEBBLE_GEO = new THREE.IcosahedronGeometry(0.06, 0);

const GRASS = {
  forest: { blades: [0x3f9e4f, 0x5cbf5f, 0x2f7d3f], dots: [0xf87171, 0xfde047, 0xffffff, 0xc084fc], density: 9, dotRatio: 0.18 },
  wind: { blades: [0xc9c45a, 0xa3b84a, 0xe0d77a], dots: [0xfacc15, 0xfb923c, 0xffffff], density: 7, dotRatio: 0.15 },
  aether: { blades: [0x9f8be0, 0xb7a6f5, 0x8b7bd8], dots: [0x67e8f9, 0xf0abfc, 0xfef08a], density: 6, dotRatio: 0.2, glowDots: true },
  coral: { blades: [0xc7b37a, 0x9fb36a], dots: [0xfda4af, 0xfef3c7, 0xf9a8d4], density: 2.5, dotRatio: 0.35 },
  frost: { blades: [0xdbeafe, 0xbfdbfe], dots: [0xffffff, 0xe0f2fe, 0x94a3b8], density: 2.2, dotRatio: 0.55 },
  volcano: { blades: [0x52525b, 0x3f3f46], dots: [0x27272a, 0x44403c, 0xf97316], density: 2.5, dotRatio: 0.6, glowDots: true },
};

// Shader cỏ đung đưa theo gió (dựa vào vị trí instance để lệch pha)
function makeSwayMaterial(uniforms) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.6;
      #else
        float ph = 0.0;
      #endif
      float sway = sin(uTime * 2.2 + ph) * 0.35 + sin(uTime * 3.7 + ph * 1.7) * 0.15;
      transformed.x += sway * position.y * 0.55;
      transformed.z += sway * position.y * 0.3;`
    );
  };
  return mat;
}

// ---------------------------------------------------------------- 3. Thời tiết
const WEATHER = {
  frost: { count: 280, colors: [0xffffff, 0xe0f2fe], size: 0.22, mode: 'fall', speed: 1.2, additive: false },
  volcano: { count: 170, colors: [0xff7a18, 0xffb347, 0xef4444], size: 0.2, mode: 'rise', speed: 1.6, additive: true },
  forest: { count: 110, colors: [0x65a30d, 0xf59e0b, 0x84cc16, 0xea580c], size: 0.24, mode: 'leaf', speed: 0.7, additive: false },
  wind: { count: 150, colors: [0xfef9c3, 0xfde68a, 0xffffff], size: 0.18, mode: 'gust', speed: 4.5, additive: false },
  aether: { count: 150, colors: [0xc4b5fd, 0x67e8f9, 0xf0abfc], size: 0.24, mode: 'mote', speed: 0.5, additive: true },
  coral: { count: 130, colors: [0xffffff, 0xbae6fd], size: 0.2, mode: 'sparkle', speed: 0, additive: true },
};

let softDotTex = null;
function softDot() {
  if (softDotTex) return softDotTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  softDotTex = new THREE.CanvasTexture(c);
  return softDotTex;
}

// ---------------------------------------------------------------- 4. Nước
let waterTex = null;
function waterTexture() {
  if (waterTex) return waterTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#7dd3fc';
  g.fillRect(0, 0, 128, 64);
  const r = rng('water');
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.75)' : 'rgba(14,116,144,0.45)';
    g.lineWidth = 1 + r() * 2;
    const y = r() * 64, x = r() * 128, w = 12 + r() * 30;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + w / 2, y + (r() - 0.5) * 6, x + w, y);
    g.stroke();
  }
  waterTex = new THREE.CanvasTexture(c);
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.colorSpace = THREE.SRGBColorSpace;
  return waterTex;
}

let fallTex = null;
function waterfallTexture() {
  if (fallTex) return fallTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 64, 0);
  grd.addColorStop(0, 'rgba(186,230,253,0)');
  grd.addColorStop(0.2, 'rgba(186,230,253,0.85)');
  grd.addColorStop(0.8, 'rgba(186,230,253,0.85)');
  grd.addColorStop(1, 'rgba(186,230,253,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 256);
  const r = rng('fall');
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.5})`;
    g.fillRect(6 + r() * 52, r() * 256, 1.5 + r() * 2, 10 + r() * 40);
  }
  fallTex = new THREE.CanvasTexture(c);
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
  fallTex.colorSpace = THREE.SRGBColorSpace;
  return fallTex;
}

// Gộp các mesh con (đã có transform) thành 1 mesh, màu vật liệu → màu đỉnh; miệng núi lửa giữ phát sáng qua màu
function bakeGroup(group, material) {
  group.updateMatrixWorld(true);
  const geos = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = o.material.color;
    const cols = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < cols.length; i += 3) { cols[i] = c.r; cols[i + 1] = c.g; cols[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geos.push(g);
  });
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export class TerrainFx {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = { uTime: { value: 0 } };
    this.swayMat = makeSwayMaterial(this.uniforms);
    this.weathers = [];
    this.scrollTex = []; // [{ tex, sx, sy }]
    this.riverSamples = []; // điểm dọc sông (thế giới) để tránh đặt chi tiết đè lên
    this.bridgeSpots = [];
    this.time = 0;
  }

  clear() {
    for (const w of this.weathers) w.points.parent?.remove(w.points);
    this.weathers = [];
    this.scrollTex = [];
    this.riverSamples = [];
    this.bridgeSpots = [];
    this._sampleIndexLen = -1;
  }

  /** Điểm (toạ độ thế giới) có nằm sát sông / cầu không — để nhà cửa, đồi, cỏ không đè lên. */
  isBlocked(x, z, radius = 0) {
    for (const b of this.bridgeSpots || []) if (Math.hypot(x - b.x, z - b.z) < 1.3 + radius) return true;
    const samples = this.riverSamples || [];
    if (samples.length < 200) {
      for (const p of samples) if (Math.hypot(x - p.x, z - p.z) < 0.75 + radius) return true;
      return false;
    }
    // Map địa lý có hàng nghìn điểm sông/núi → tra theo lưới 2×2 thay vì quét hết
    if (this._sampleIndexLen !== samples.length) {
      this._sampleIndex = new Map();
      for (const p of samples) {
        const key = `${Math.floor(p.x / 2)},${Math.floor(p.z / 2)}`;
        if (!this._sampleIndex.has(key)) this._sampleIndex.set(key, []);
        this._sampleIndex.get(key).push(p);
      }
      this._sampleIndexLen = samples.length;
    }
    const reach = 0.75 + radius;
    const span = Math.ceil(reach / 2);
    const cx = Math.floor(x / 2), cz = Math.floor(z / 2);
    for (let i = -span; i <= span; i++) {
      for (let j = -span; j <= span; j++) {
        for (const p of this._sampleIndex.get(`${cx + i},${cz + j}`) || []) {
          if (Math.hypot(x - p.x, z - p.z) < reach) return true;
        }
      }
    }
    return false;
  }

  // ---------------------------------------------------------- 1 + 2: vùng đất
  decorateTerritory(item, biome, propSpots = []) {
    const { localPts, group, topMesh, data, centroid } = item;
    const r = rng(data.id);

    // Vân mặt đất (giữ màu phe/biome qua material.color)
    const tex = groundTextures(biome);
    topMesh.material.map = tex.map;
    if (tex.emissiveMap) {
      topMesh.material.emissiveMap = tex.emissiveMap;
      topMesh.material.emissive.setHex(0xff5a1f);
      topMesh.material.emissiveIntensity = 0.9;
      item.baseEmissive = 0xff5a1f;
    }
    topMesh.material.needsUpdate = true;

    const deco = new THREE.Group();
    deco.name = 'terrain_deco';
    group.add(deco);

    // Vật cản (toạ độ cục bộ): lính ở tâm, khu tường thành phía sau, nhà/cây/núi đã đặt, đồi mới đặt.
    // Mọi chi tiết đều giữ khoảng cách với nhau và với sông/cầu → mặt đất thoáng, không chồng lấn.
    const obstacles = [
      { x: 0, z: 0, r: 1.3 },
      { x: 0, z: -1.6, r: 1.0 },
      ...propSpots.map((sp) => ({ x: sp.x, z: sp.z, r: 0.75 })),
    ];
    const free = (x, z, rad) =>
      obstacles.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + rad) &&
      !this.isBlocked(centroid.x + x, centroid.z + z, rad * 0.6);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of localPts) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.y); maxZ = Math.max(maxZ, p.y);
    }
    // margin: co đa giác lại để chi tiết không tràn ra mép vùng
    const randomPoint = (rad = 0.05, margin = 0.93, tries = 20) => {
      for (let k = 0; k < tries; k++) {
        const x = minX + r() * (maxX - minX);
        const z = minZ + r() * (maxZ - minZ);
        if (pointInPoly(x / margin, z / margin, localPts) && free(x, z, rad)) return [x, z];
      }
      return null;
    };

    // --- Đồi gợn / núi nhô (địa hình nhô khối) — gộp thành 1 mesh màu theo đỉnh / vùng
    const relief = new THREE.Group();
    const palette = { forest: 0x4fae5f, wind: 0xc8c466, aether: 0xa898ea, coral: 0xe9cf86, frost: 0xe8eef6, volcano: 0x4b5563 }[biome] ?? 0x88aa77;
    // Núi lớn cho vùng băng / núi lửa (đặt trước vì to nhất)
    if (biome === 'frost' || biome === 'volcano') {
      const spot = randomPoint(0.95, 0.72, 40);
      if (spot) {
        relief.add(this._peak(spot[0], spot[1], biome, r));
        obstacles.push({ x: spot[0], z: spot[1], r: 0.95 });
      }
    }
    // 1 đồi gợn mỗi vùng, chỉ đặt nếu còn chỗ trống
    {
      const rad = 0.65 + r() * 0.25;
      const spot = randomPoint(rad, 0.75, 40);
      if (spot) {
        const height = biome === 'frost' || biome === 'volcano' ? 0.45 + r() * 0.25 : 0.25 + r() * 0.15;
        relief.add(this._hill(spot[0], spot[1], rad, height, palette, r));
        obstacles.push({ x: spot[0], z: spot[1], r: rad * 1.1 });
      }
    }
    const reliefMesh = bakeGroup(relief, this.reliefMat || (this.reliefMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })));
    if (reliefMesh) deco.add(reliefMesh);

    // --- Cỏ, hoa, đá nhỏ (InstancedMesh, 2 lệnh vẽ / vùng)
    const cfg = GRASS[biome] || GRASS.forest;
    const area = polyArea(localPts);
    const total = Math.min(140, Math.round(area * cfg.density * 0.6)); // thưa hơn cho thoáng
    const nDots = Math.round(total * cfg.dotRatio);
    const nBlades = total - nDots;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const col = new THREE.Color();
    const yAxis = new THREE.Vector3(0, 1, 0);

    if (nBlades > 0) {
      const blades = new THREE.InstancedMesh(BLADE_GEO, this.swayMat, nBlades);
      let k = 0;
      for (let i = 0; i < nBlades * 2 && k < nBlades; i++) {
        const pt = randomPoint(0.08);
        if (!pt) continue;
        q.setFromAxisAngle(yAxis, r() * Math.PI * 2);
        s.setScalar(0.8 + r() * 0.9);
        m4.compose(new THREE.Vector3(pt[0], GROUND_Y, pt[1]), q, s);
        blades.setMatrixAt(k, m4);
        blades.setColorAt(k, col.setHex(cfg.blades[Math.floor(r() * cfg.blades.length)]).offsetHSL(0, 0, (r() - 0.5) * 0.08));
        k++;
      }
      blades.count = k;
      blades.receiveShadow = true;
      deco.add(blades);
    }
    if (nDots > 0) {
      const dotMat = new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true });
      if (cfg.glowDots) {
        dotMat.emissive = new THREE.Color(0xffffff);
        dotMat.emissiveIntensity = 0.0;
        dotMat.onBeforeCompile = (sh) => {
          // đốm phát sáng nhẹ theo màu instance (hoa huyền bí / than hồng)
          sh.fragmentShader = sh.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\n totalEmissiveRadiance += vColor * (vColor.r > 0.8 && vColor.g < 0.6 ? 0.9 : 0.35);\n#endif'
          );
        };
      }
      const dots = new THREE.InstancedMesh(PEBBLE_GEO, dotMat, nDots);
      let k = 0;
      for (let i = 0; i < nDots * 2 && k < nDots; i++) {
        const pt = randomPoint(0.12);
        if (!pt) continue;
        q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3));
        const big = biome === 'frost' || biome === 'volcano' ? 1.2 + r() * 1.6 : 0.7 + r() * 0.7;
        s.set(big, big * (biome === 'frost' ? 0.5 : 0.8), big);
        m4.compose(new THREE.Vector3(pt[0], GROUND_Y + 0.02, pt[1]), q, s);
        dots.setMatrixAt(k, m4);
        dots.setColorAt(k, col.setHex(cfg.dots[Math.floor(r() * cfg.dots.length)]));
        k++;
      }
      dots.count = k;
      deco.add(dots);
    }
  }

  _hill(x, z, rad, height, color, r) {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const n = 1 + Math.sin(vx * 4.1 + vz * 2.3) * 0.08 + Math.cos(vz * 3.7 - vx * 1.9) * 0.07;
      pos.setXYZ(i, vx * n, Math.max(vy, -0.05) * n, vz * n);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).offsetHSL(0, 0, -0.04 - r() * 0.05),
      roughness: 0.9,
      flatShading: true,
    });
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(rad, height, rad * (0.8 + r() * 0.4));
    m.rotation.y = r() * Math.PI;
    m.position.set(x, GROUND_Y - 0.03, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  _peak(x, z, biome, r) {
    const grp = new THREE.Group();
    const geo = new THREE.ConeGeometry(0.85, 1.5, 7, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const j = y < 0.7 ? 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.12 : 1;
      pos.setX(i, pos.getX(i) * j);
      pos.setZ(i, pos.getZ(i) * j);
    }
    geo.computeVertexNormals();
    const rockCol = biome === 'frost' ? 0x8796a8 : 0x3f3f46;
    const peak = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: rockCol, roughness: 0.95, flatShading: true }));
    peak.position.y = 0.75;
    peak.castShadow = true;
    grp.add(peak);
    if (biome === 'frost') {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.62, 7), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, flatShading: true }));
      cap.position.y = 1.2;
      grp.add(cap);
    } else {
      // miệng núi lửa phát sáng
      const crater = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.08, 7), new THREE.MeshBasicMaterial({ color: 0xff6a1a }));
      crater.position.y = 1.46;
      peak.scale.y = 0.98;
      grp.add(crater);
    }
    grp.position.set(x, GROUND_Y - 0.05, z);
    grp.rotation.y = r() * Math.PI;
    return grp;
  }

  // ---------------------------------------------------------- 2: vách đá quanh mép đại lục
  decorateContinent(cont, contPoly, contGroup, rockHex) {
    const r = rng('rim_' + cont.id);
    const spots = [];
    for (let i = 0; i < contPoly.length; i++) {
      const a = contPoly[i], b = contPoly[(i + 1) % contPoly.length];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.floor(len / 1.25));
      for (let k = 0; k < steps; k++) {
        const t = (k + r()) / steps;
        spots.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: b.z - a.z, nz: -(b.x - a.x), len });
      }
    }
    // hướng ra ngoài: so với tâm
    let cx = 0, cz = 0;
    contPoly.forEach((p) => { cx += p.x; cz += p.z; });
    cx /= contPoly.length; cz /= contPoly.length;

    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: rockHex, roughness: 0.95, flatShading: true });
    const rocks = new THREE.InstancedMesh(geo, mat, spots.length);
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    spots.forEach((sp, i) => {
      let nx = sp.nx / sp.len, nz = sp.nz / sp.len;
      if ((sp.x - cx) * nx + (sp.z - cz) * nz < 0) { nx = -nx; nz = -nz; }
      const out = 0.25 + r() * 0.25;
      const sc = 0.45 + r() * 0.4;
      m4.compose(
        new THREE.Vector3(sp.x + nx * out, cont.y - 0.25 - r() * 0.5, sp.z + nz * out),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)),
        new THREE.Vector3(sc, sc * (1.2 + r() * 0.8), sc)
      );
      rocks.setMatrixAt(i, m4);
      rocks.setColorAt(i, col.setHex(rockHex).offsetHSL(0, 0, (r() - 0.5) * 0.12));
    });
    rocks.receiveShadow = true;
    contGroup.add(rocks);

    this._addWeather(cont, contPoly);
  }

  // ---------------------------------------------------------- 3: thời tiết
  _addWeather(cont, contPoly) {
    const cfg = WEATHER[cont.biome];
    if (!cfg) return;
    const r = rng('wx_' + cont.id);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of contPoly) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const N = cfg.count;
    const pos = new Float32Array(N * 3);
    const colors = new Float32Array(N * 3);
    const seeds = new Float32Array(N * 4);
    const col = new THREE.Color();
    const top = cont.y + 7;
    for (let i = 0; i < N; i++) {
      pos[i * 3] = minX + r() * (maxX - minX);
      pos[i * 3 + 1] = cont.y + 0.8 + r() * (top - cont.y);
      pos[i * 3 + 2] = minZ + r() * (maxZ - minZ);
      col.setHex(cfg.colors[Math.floor(r() * cfg.colors.length)]);
      colors.set([col.r, col.g, col.b], i * 3);
      seeds.set([r(), r(), r(), r()], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: cfg.size,
      map: softDot(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      opacity: cfg.mode === 'sparkle' ? 0.9 : 0.85,
      blending: cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.weathers.push({ points, cfg, seeds, box: { minX, maxX, minZ, maxZ, y0: cont.y + 0.8, y1: top }, poly: contPoly });
  }

  // ---------------------------------------------------------- 4: sông, thác, cầu
  buildRiver(cont, contPoly, contGroup) {
    const pts = cont.river.map(([x, z]) => new THREE.Vector3(x, cont.y + 0.82, z));
    // Kéo dài điểm cuối sông tới mép đảo gần nhất để làm thác đổ
    const last = pts[pts.length - 1];
    let best = null;
    for (let i = 0; i < contPoly.length; i++) {
      const a = contPoly[i], b = contPoly[(i + 1) % contPoly.length];
      const abx = b.x - a.x, abz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((last.x - a.x) * abx + (last.z - a.z) * abz) / (abx * abx + abz * abz)));
      const px = a.x + abx * t, pz = a.z + abz * t;
      const d = Math.hypot(px - last.x, pz - last.z);
      if (!best || d < best.d) best = { d, x: px, z: pz, nx: abz, nz: -abx };
    }
    let fall = null;
    if (best && best.d < 6) {
      pts.push(new THREE.Vector3(best.x, cont.y + 0.82, best.z));
      fall = best;
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const len = curve.getLength();
    const riverGeo = new THREE.TubeGeometry(curve, Math.max(28, Math.round(len * 3)), 0.58, 8, false);
    riverGeo.scale(1, 0.16, 1);
    const tex = waterTexture().clone();
    tex.needsUpdate = true;
    tex.repeat.set(len / 2.2, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0x9be3ff,
      emissive: 0x0b5e8a,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.3,
      transparent: true,
      opacity: 0.93,
    });
    const river = new THREE.Mesh(riverGeo, mat);
    // TubeGeometry đã nằm ở độ cao cont.y+0.82 trước khi scale y → bù lại
    river.position.y = cont.y + 0.69 - (cont.y + 0.82) * 0.16;
    contGroup.add(river);
    this.scrollTex.push({ tex, sx: -0.55, sy: 0 });

    // Cầu gỗ vòm bắc ngang sông ở giữa dòng
    this.riverSamples = this.riverSamples || [];
    this.bridgeSpots = this.bridgeSpots || [];
    for (const p of curve.getSpacedPoints(Math.ceil(len * 2))) this.riverSamples.push({ x: p.x, z: p.z });
    const bt = 0.5;
    const bp = curve.getPoint(bt);
    this.bridgeSpots.push({ x: bp.x, z: bp.z });
    const btan = curve.getTangent(bt);
    contGroup.add(this._woodBridge(bp, btan, cont.y + 0.8));

    if (fall) {
      // Thác nước đổ khỏi mép đảo
      let nx = fall.nx, nz = fall.nz;
      const ln = Math.hypot(nx, nz);
      nx /= ln; nz /= ln;
      let cx = 0, cz = 0;
      contPoly.forEach((p) => { cx += p.x; cz += p.z; });
      cx /= contPoly.length; cz /= contPoly.length;
      if ((fall.x - cx) * nx + (fall.z - cz) * nz < 0) { nx = -nx; nz = -nz; }
      const H = 7.5;
      const ftex = waterfallTexture().clone();
      ftex.needsUpdate = true;
      ftex.repeat.set(1, 2.2);
      const fmat = new THREE.MeshBasicMaterial({ map: ftex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.15, H, 1, 8), fmat);
      // hơi cong ra ngoài khi rơi
      const sp = sheet.geometry.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const y = sp.getY(i); // -H/2..H/2
        const u = (H / 2 - y) / H; // 0 trên đỉnh → 1 dưới đáy
        sp.setZ(i, u * u * 1.6);
      }
      sheet.geometry.computeVertexNormals();
      sheet.position.set(fall.x + nx * 0.35, cont.y + 0.75 - H / 2, fall.z + nz * 0.35);
      sheet.lookAt(sheet.position.x + nx, sheet.position.y, sheet.position.z + nz);
      contGroup.add(sheet);
      this.scrollTex.push({ tex: ftex, sx: 0, sy: 1.8 });

      // bụi nước dưới chân thác
      const mistN = 60;
      const mpos = new Float32Array(mistN * 3);
      const mseeds = new Float32Array(mistN * 4);
      const r = rng('mist_' + cont.id);
      for (let i = 0; i < mistN; i++) mseeds.set([r(), r(), r(), r()], i * 4);
      const mgeo = new THREE.BufferGeometry();
      mgeo.setAttribute('position', new THREE.BufferAttribute(mpos, 3));
      const mist = new THREE.Points(mgeo, new THREE.PointsMaterial({
        size: 0.55, map: softDot(), color: 0xe0f2fe, transparent: true, opacity: 0.6, depthWrite: false,
      }));
      mist.frustumCulled = false;
      this.scene.add(mist);
      const base = new THREE.Vector3(fall.x + nx * 1.9, cont.y + 0.75 - H, fall.z + nz * 1.9);
      this.weathers.push({ points: mist, seeds: mseeds, cfg: { mode: 'mist' }, base });
    }
  }

  _woodBridge(center, tangent, y) {
    const grp = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 0.9, flatShading: true });
    const span = 1.9;
    const planks = 9;
    for (let i = 0; i < planks; i++) {
      const u = i / (planks - 1) - 0.5; // -0.5..0.5 dọc theo nhịp cầu (vuông góc dòng sông)
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.62), wood);
      plank.position.set(u * span, 0.12 + Math.cos(u * Math.PI) * 0.22, 0);
      plank.rotation.z = -Math.sin(u * Math.PI) * 0.45;
      plank.castShadow = true;
      grp.add(plank);
    }
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8 - 0.5;
        pts.push(new THREE.Vector3(u * span, 0.42 + Math.cos(u * Math.PI) * 0.22, side * 0.3));
      }
      grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.035, 5), dark));
      for (const u of [-0.5, 0, 0.5]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.07), dark);
        post.position.set(u * span, 0.28 + Math.cos(u * Math.PI) * 0.22, side * 0.3);
        grp.add(post);
      }
    }
    grp.position.set(center.x, y - 0.1, center.z);
    // trục X của cầu vuông góc với dòng chảy
    grp.rotation.y = Math.atan2(tangent.x, tangent.z);
    return grp;
  }

  /** Đèn lồng 2 bên cầu cửa ngõ giữa các đại lục. */
  decorateGateBridge(group, curve) {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.8, flatShading: true });
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffa93a, emissiveIntensity: 1.6 });
    for (const u of [0.22, 0.36, 0.64, 0.78]) {
      const pt = curve.getPoint(u);
      const tan = curve.getTangent(u);
      const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      for (const sgn of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), postMat);
        post.position.copy(pt).addScaledVector(side, sgn * 0.68);
        post.position.y += 0.55;
        group.add(post);
        const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), lampMat);
        lamp.position.copy(post.position);
        lamp.position.y += 0.52;
        group.add(lamp);
      }
    }
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    this.uniforms.uTime.value = t;
    for (const s of this.scrollTex) {
      s.tex.offset.x += s.sx * dt;
      s.tex.offset.y += s.sy * dt;
    }
    for (const w of this.weathers) {
      const pos = w.points.geometry.attributes.position;
      const a = pos.array;
      const sd = w.seeds;
      const N = pos.count;
      const mode = w.cfg.mode;
      if (mode === 'mist') {
        for (let i = 0; i < N; i++) {
          const ph = (t * (0.35 + sd[i * 4] * 0.4) + sd[i * 4 + 1]) % 1;
          a[i * 3] = w.base.x + (sd[i * 4 + 2] - 0.5) * 2.4 * (0.4 + ph);
          a[i * 3 + 1] = w.base.y + ph * 2.2;
          a[i * 3 + 2] = w.base.z + (sd[i * 4 + 3] - 0.5) * 2.4 * (0.4 + ph);
        }
        pos.needsUpdate = true;
        continue;
      }
      const b = w.box;
      const H = b.y1 - b.y0;
      const sp = w.cfg.speed;
      for (let i = 0; i < N; i++) {
        const s0 = sd[i * 4], s1 = sd[i * 4 + 1], s2 = sd[i * 4 + 2], s3 = sd[i * 4 + 3];
        let x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2];
        if (mode === 'fall') {
          y -= sp * (0.6 + s0 * 0.8) * dt;
          x += Math.sin(t * 1.3 + s1 * 6) * 0.25 * dt;
          if (y < b.y0) { y = b.y1; x = b.minX + s2 * (b.maxX - b.minX); z = b.minZ + s3 * (b.maxZ - b.minZ); }
        } else if (mode === 'rise') {
          y += sp * (0.5 + s0) * dt;
          x += Math.sin(t * 3 + s1 * 9) * 0.4 * dt;
          if (y > b.y0 + H * 0.75) { y = b.y0; x = b.minX + s2 * (b.maxX - b.minX); z = b.minZ + s3 * (b.maxZ - b.minZ); }
        } else if (mode === 'leaf') {
          y -= sp * (0.5 + s0 * 0.6) * dt;
          x += Math.sin(t * 1.6 + s1 * 6) * 0.9 * dt;
          z += Math.cos(t * 1.2 + s2 * 6) * 0.6 * dt;
          if (y < b.y0) { y = b.y1 * 0.7 + b.y0 * 0.3; x = b.minX + s2 * (b.maxX - b.minX); z = b.minZ + s3 * (b.maxZ - b.minZ); }
        } else if (mode === 'gust') {
          x += sp * (0.6 + s0) * dt;
          y = b.y0 + 0.3 + s1 * H * 0.5 + Math.sin(t * 2 + s2 * 8) * 0.3;
          if (x > b.maxX) { x = b.minX; z = b.minZ + s3 * (b.maxZ - b.minZ); }
        } else if (mode === 'mote') {
          y += sp * (0.3 + s0) * dt;
          x += Math.sin(t * 0.8 + s1 * 6) * 0.3 * dt;
          z += Math.cos(t * 0.7 + s2 * 6) * 0.3 * dt;
          if (y > b.y0 + H * 0.6) { y = b.y0; x = b.minX + s2 * (b.maxX - b.minX); z = b.minZ + s3 * (b.maxZ - b.minZ); }
        } else if (mode === 'sparkle') {
          // lấp lánh quanh mép đảo, sát mặt nước biển mây
          const idx = Math.floor(s0 * w.poly.length);
          const p = w.poly[idx];
          x = p.x + (s1 - 0.5) * 3;
          z = p.z + (s2 - 0.5) * 3;
          y = b.y0 - 0.5 + Math.sin(t * 2 + s3 * 10) * 0.25;
        }
        a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
      }
      if (mode === 'sparkle') w.points.material.size = w.cfg.size * (0.8 + Math.sin(t * 6) * 0.25);
      pos.needsUpdate = true;
    }
  }
}
