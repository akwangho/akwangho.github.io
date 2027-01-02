import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const FONT = "'Fredoka', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";

const cache = new Map<string, THREE.MeshStandardMaterial>();
/** Shared material – do not mutate. */
export function mat(color: number | string, rough = 0.65, metal = 0) {
  const k = `${color}_${rough}_${metal}`;
  let m = cache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    cache.set(k, m);
  }
  return m;
}

export function mesh(geo: THREE.BufferGeometry, material: THREE.Material | number | string, x = 0, y = 0, z = 0, parent?: THREE.Object3D) {
  const m = new THREE.Mesh(geo, typeof material === "object" ? material : mat(material));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent?.add(m);
  return m;
}
export const sphere = (r: number, seg = 24) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
export const rbox = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (a: number, b: number, h: number, s = 24) => new THREE.CylinderGeometry(a, b, h, s);
export const capsule = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 16);

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function textSprite(text: string, opts: { color?: string; stroke?: string; bg?: string; size?: number } = {}) {
  const { color = "#fff", stroke = "#222", bg, size = 1 } = opts;
  const fs = 120;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `700 ${fs}px ${FONT}`;
  const w = Math.ceil(probe.measureText(text).width) + 90;
  const h = 190;
  const tex = canvasTex(w, h, (g) => {
    g.font = `700 ${fs}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (bg) {
      g.fillStyle = bg;
      g.beginPath();
      g.roundRect(8, 14, w - 16, h - 28, 80);
      g.fill();
      g.lineWidth = 8;
      g.strokeStyle = "#fff";
      g.stroke();
    } else {
      g.lineJoin = "round";
      g.lineWidth = 26;
      g.strokeStyle = stroke;
      g.strokeText(text, w / 2, h / 2);
    }
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set((w / h) * size, size, 1);
  s.renderOrder = 20;
  s.userData.base = s.scale.clone();
  return s;
}

export function emojiSprite(emoji: string, size = 1) {
  const tex = canvasTex(160, 160, (g) => {
    g.font = "120px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(emoji, 80, 88);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(size, size, 1);
  s.renderOrder = 19;
  s.userData.base = s.scale.clone();
  return s;
}

export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
export function dampAngle(a: number, b: number, k: number, dt: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * (1 - Math.exp(-k * dt));
}
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
