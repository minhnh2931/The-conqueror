import * as THREE from 'three';
import { createFrame, clearFrame, createFx, composite } from './pixelfx/core/index.js';
import * as doubleSlash from './pixelfx/fx/melee/double-slash.js';
import * as divineShield from './pixelfx/fx/holy/divine-shield.js';
import * as fireRing from './pixelfx/fx/fire/fire-ring.js';

const FX_REGISTRY = {
  slash: { mod: doubleSlash, w: 164, h: 108, ox: 82, oy: 74, scale: 6.5, life: 0.95 },
  shield: { mod: divineShield, w: 88, h: 84, ox: 44, oy: 64, scale: 5.2, life: 1.8 },
  fire: { mod: fireRing, w: 224, h: 128, ox: 112, oy: 88, scale: 7.5, life: 1.35 },
};

/**
 * Chạy hiệu ứng pixel art từ patch-gg/pixelfx trực tiếp dưới dạng 3D Billboard Sprite
 * trên cảnh Three.js (sắc nét NearestFilter, không làm mờ pixel).
 */
export class PixelVfxManager {
  constructor(scene) {
    this.scene = scene;
    this.active = [];
  }

  spawn(kind, worldPos) {
    const spec = FX_REGISTRY[kind];
    if (!spec) return;

    const canvas = document.createElement('canvas');
    canvas.width = spec.w;
    canvas.height = spec.h;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(spec.w, spec.h);
    const frame = createFrame(spec.w, spec.h);

    const fx = createFx(spec.mod, {
      x: spec.ox,
      y: spec.oy,
      seed: Math.floor(Math.random() * 9999),
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });

    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(worldPos);
    sprite.scale.set(spec.scale, spec.scale * (spec.h / spec.w), 1);
    sprite.renderOrder = 20;
    this.scene.add(sprite);

    this.active.push({
      fx,
      frame,
      imgData,
      ctx,
      tex,
      mat,
      sprite,
      life: spec.life,
    });
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.scene.remove(a.sprite);
        a.tex.dispose();
        a.mat.dispose();
        this.active.splice(i, 1);
        continue;
      }

      a.fx.update(dt);
      clearFrame(a.frame);
      a.fx.draw(a.frame, 'back');
      a.fx.draw(a.frame, 'front');
      // Nền trong suốt (bg = null) để chỉ hiện pixel hiệu ứng trên cảnh 3D
      composite(a.frame, a.imgData.data, null);
      a.ctx.putImageData(a.imgData, 0, 0);
      a.tex.needsUpdate = true;
    }
  }
}
