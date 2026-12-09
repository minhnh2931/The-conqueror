import * as THREE from 'three';

/**
 * Chuyển dải ảnh cắt lớp (từ danielwh2/sprite-stacking) thành khối Voxel 3D ĐẶC hoàn toàn
 * (cắt bỏ mặt khuất bên trong, 1 Mesh duy nhất có pháp tuyến & màu từng voxel, không còn khe hở!).
 */
export function buildSpriteStackTemplate(texture, numSlices = 32, footprint = 1.45, totalHeight = 1.45) {
  const img = texture.image;
  const fullW = img.width;
  const sliceH = img.height;
  const sliceW = Math.floor(fullW / numSlices);

  const canvas = document.createElement('canvas');
  canvas.width = fullW;
  canvas.height = sliceH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, fullW, sliceH).data;

  const isOpaque = (s, x, y) => {
    if (s < 0 || s >= numSlices || x < 0 || x >= sliceW || y < 0 || y >= sliceH) return false;
    const idx = (y * fullW + (s * sliceW + x)) * 4;
    return data[idx + 3] > 128;
  };

  const vx = footprint / sliceW;
  const vz = footprint / sliceH;
  const vy = totalHeight / numSlices;

  const positions = [];
  const normals = [];
  const colors = [];
  const tmpColor = new THREE.Color();

  const pushFace = (verts, nx, ny, nz, r, g, b) => {
    tmpColor.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    const tri = [0, 1, 2, 0, 2, 3];
    for (const ti of tri) {
      positions.push(verts[ti][0], verts[ti][1], verts[ti][2]);
      normals.push(nx, ny, nz);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  };

  for (let s = 0; s < numSlices; s++) {
    const y0 = s * vy;
    const y1 = y0 + vy;
    for (let y = 0; y < sliceH; y++) {
      const z0 = (y - sliceH / 2) * vz;
      const z1 = z0 + vz;
      for (let x = 0; x < sliceW; x++) {
        if (!isOpaque(s, x, y)) continue;
        const idx = (y * fullW + (s * sliceW + x)) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const x0 = (x - sliceW / 2) * vx;
        const x1 = x0 + vx;

        if (!isOpaque(s + 1, x, y)) {
          pushFace([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], 0, 1, 0, r, g, b);
        }
        if (!isOpaque(s - 1, x, y)) {
          pushFace([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], 0, -1, 0, r, g, b);
        }
        if (!isOpaque(s, x + 1, y)) {
          pushFace([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], 1, 0, 0, r, g, b);
        }
        if (!isOpaque(s, x - 1, y)) {
          pushFace([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], -1, 0, 0, r, g, b);
        }
        if (!isOpaque(s, x, y + 1)) {
          pushFace([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 0, 0, 1, r, g, b);
        }
        if (!isOpaque(s, x, y - 1)) {
          pushFace([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 0, 0, -1, r, g, b);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.65,
    metalness: 0.1,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.add(mesh);
  return group;
}
