import * as THREE from "three";
import { capsule, cyl, mat, mesh, rbox, sphere, canvasTex, rand } from "./util";

const G = () => new THREE.Group();

export function broccoli(face = false) {
  const g = G();
  mesh(cyl(0.05, 0.075, 0.18, 10), 0x9ccc65, 0, 0.09, 0, g);
  const pts = [[0, 0.25, 0, 0.11], [0.1, 0.2, 0, 0.08], [-0.1, 0.2, 0, 0.08], [0, 0.2, 0.1, 0.08], [0, 0.2, -0.1, 0.08], [0.06, 0.28, 0.05, 0.07], [-0.06, 0.28, -0.04, 0.07]];
  for (const [x, y, z, r] of pts) mesh(new THREE.IcosahedronGeometry(r, 2), mat(0x2e8b3a, 0.95), x, y, z, g);
  if (face) {
    for (const s of [-1, 1]) {
      mesh(sphere(0.035), 0xffffff, s * 0.05, 0.25, 0.17, g);
      mesh(sphere(0.018), 0x111111, s * 0.05, 0.25, 0.2, g);
      const b = mesh(rbox(0.07, 0.018, 0.02), 0x111111, s * 0.055, 0.3, 0.17, g);
      b.rotation.z = s * 0.5;
    }
    mesh(sphere(0.035), 0x4a0f0f, 0, 0.17, 0.18, g).scale.set(1.3, 0.8, 0.5);
  }
  return g;
}

export function carrot() {
  const g = G();
  mesh(cyl(0.09, 0.09, 0.05, 16), 0xff7f11, 0, 0.03, 0, g);
  mesh(cyl(0.045, 0.045, 0.052, 16), 0xffa447, 0, 0.032, 0, g);
  return g;
}

export function corn() {
  const g = G();
  for (let i = 0; i < 12; i++) mesh(sphere(0.035, 8), mat(0xffd21f, 0.35), ((i % 4) - 1.5) * 0.055, 0.035 + (i > 7 ? 0.04 : 0), (Math.floor(i / 4) - 1) * 0.055 * (i > 7 ? 0.4 : 1), g);
  return g;
}

export function rice() {
  const g = G();
  mesh(sphere(0.18), mat(0xfffdf5, 0.9), 0, 0, 0, g).scale.set(1.2, 0.6, 1);
  const grain = capsule(0.012, 0.025);
  for (let i = 0; i < 40; i++) {
    const a = rand(0, 6.28), r = rand(0, 0.2);
    const m = mesh(grain, 0xffffff, Math.cos(a) * r, 0.11 * (1 - r * 3) + 0.035, Math.sin(a) * r * 0.8, g);
    m.rotation.set(rand(0, 3), rand(0, 3), 1.5);
  }
  return g;
}

export function lunchBox(color: number) {
  const g = G();
  mesh(rbox(0.9, 0.08, 0.62, 0.04), mat(0xdfe6ea, 0.25, 0.8), 0, 0.04, 0, g);
  const rim = mat(color, 0.35, 0.2);
  for (const [w, d, x, z] of [[0.94, 0.05, 0, 0.31], [0.94, 0.05, 0, -0.31], [0.05, 0.66, 0.45, 0], [0.05, 0.66, -0.45, 0]]) mesh(rbox(w, 0.17, d, 0.02), rim, x, 0.1, z, g);
  mesh(rbox(0.02, 0.09, 0.6), rim, 0, 0.1, 0, g);
  mesh(rbox(0.45, 0.09, 0.02), rim, 0.22, 0.1, 0, g);
  const food = G();
  const r = rice();
  r.position.set(-0.22, 0.1, 0);
  food.add(r);
  for (const [x, z] of [[0.13, -0.15], [0.31, -0.14], [0.22, -0.08]]) {
    const b = broccoli();
    b.position.set(x, 0.07, z);
    b.scale.setScalar(0.75);
    food.add(b);
  }
  for (const [x, z] of [[0.12, 0.13], [0.2, 0.2]]) {
    const c = carrot();
    c.position.set(x, 0.09, z);
    food.add(c);
  }
  const c = corn();
  c.position.set(0.33, 0.08, 0.14);
  food.add(c);
  g.add(food);
  const shine = G();
  for (let i = 0; i < 4; i++) {
    const s = mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshBasicMaterial({ color: 0xfff59d }), rand(-0.4, 0.4), rand(0.2, 0.45), rand(-0.25, 0.25), shine);
    s.scale.set(0.5, 1.5, 0.5);
    s.castShadow = false;
  }
  shine.visible = false;
  g.add(shine);
  return { group: g, food, shine };
}

export function desk(x: number, z: number, parent: THREE.Object3D, w = 1.5) {
  const g = G();
  mesh(rbox(w, 0.1, 0.9, 0.04), mat(0xe0b07a, 0.45), 0, 0.95, 0, g);
  mesh(rbox(w - 0.2, 0.18, 0.7), 0xb98555, 0, 0.8, 0, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(cyl(0.04, 0.04, 0.92, 10), mat(0x607d8b, 0.3, 0.7), sx * (w / 2 - 0.1), 0.46, sz * 0.34, g);
  g.position.set(x, 0, z);
  parent.add(g);
  return g;
}

export function chair(x: number, z: number, color: number, parent: THREE.Object3D) {
  const g = G();
  mesh(rbox(0.7, 0.08, 0.6), color, 0, 0.55, 0, g);
  mesh(rbox(0.7, 0.45, 0.08), color, 0, 1.0, -0.3, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(cyl(0.03, 0.03, sz < 0 ? 1.1 : 0.55, 8), mat(0x78909c, 0.3, 0.7), sx * 0.3, sz < 0 ? 0.55 : 0.27, sz * 0.27, g);
  g.position.set(x, 0, z);
  parent.add(g);
}

export function bucket() {
  const g = G();
  const green = new THREE.MeshStandardMaterial({ color: 0x2e9e4f, roughness: 0.4, side: THREE.DoubleSide });
  mesh(new THREE.CylinderGeometry(0.85, 0.65, 1.3, 32, 1, true), green, 0, 0.65, 0, g);
  mesh(cyl(0.65, 0.65, 0.06, 32), green, 0, 0.04, 0, g);
  for (const [y, r] of [[1.3, 0.86], [0.9, 0.79], [0.2, 0.69]]) {
    const t = mesh(new THREE.TorusGeometry(r, 0.045, 8, 40), 0x1b6b34, 0, y, 0, g);
    t.rotation.x = Math.PI / 2;
  }
  mesh(cyl(0.78, 0.78, 0.05, 32), 0x8d7b3f, 0, 1.05, 0, g);
  for (let i = 0; i < 14; i++) {
    const a = rand(0, 6.28), r = rand(0, 0.6);
    const f = [broccoli, carrot, corn][i % 3]();
    f.position.set(Math.cos(a) * r, 1.06, Math.sin(a) * r);
    f.rotation.set(rand(-1, 1), rand(0, 6), rand(-1, 1));
    g.add(f);
  }
  const label = canvasTex(512, 160, (c) => {
    c.fillStyle = "#fffde7";
    c.beginPath();
    c.roundRect(6, 6, 500, 148, 30);
    c.fill();
    c.fillStyle = "#1b5e20";
    c.font = "bold 70px Fredoka, sans-serif";
    c.textAlign = "center";
    c.fillText("LEFTOVERS", 256, 80);
    c.font = "bold 50px 'Noto Sans TC', sans-serif";
    c.fillText("廚餘桶", 256, 140);
  });
  const p = mesh(new THREE.CylinderGeometry(0.815, 0.765, 0.4, 24, 1, true, -0.8, 1.6), new THREE.MeshStandardMaterial({ map: label, transparent: true }), 0, 0.65, 0, g);
  p.castShadow = false;
  return g;
}

export function soupCart() {
  const g = G();
  mesh(rbox(1.8, 0.1, 1), mat(0xcfd8dc, 0.25, 0.8), 0, 0.95, 0, g);
  mesh(rbox(1.7, 0.08, 0.9), mat(0xb0bec5, 0.3, 0.8), 0, 0.35, 0, g);
  for (const x of [-0.82, 0.82]) for (const z of [-0.42, 0.42]) {
    mesh(cyl(0.035, 0.035, 0.9, 8), mat(0x90a4ae, 0.2, 0.9), x, 0.52, z, g);
    mesh(sphere(0.09), 0x263238, x, 0.09, z, g);
  }
  const steel = mat(0xeceff1, 0.18, 0.95);
  mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.65, 32, 1, true), steel, -0.3, 1.33, 0, g);
  mesh(cyl(0.44, 0.44, 0.04, 32), mat(0xf0a63a, 0.15), -0.3, 1.58, 0, g);
  const rim = mesh(new THREE.TorusGeometry(0.46, 0.035, 8, 32), steel, -0.3, 1.66, 0, g);
  rim.rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) mesh(sphere(0.06, 10), i % 2 ? 0xff7f11 : 0x43a047, -0.3 + rand(-0.3, 0.3), 1.6, rand(-0.25, 0.25), g);
  const ladle = mesh(cyl(0.025, 0.025, 0.8, 8), steel, -0.05, 1.85, 0, g);
  ladle.rotation.z = -0.6;
  for (let i = 0; i < 6; i++) mesh(cyl(0.2, 0.14, 0.05, 20), 0xffffff, 0.5, 1.03 + i * 0.05, 0, g);
  return g;
}

export function bowlOfBroccoli() {
  const g = G();
  mesh(new THREE.SphereGeometry(0.42, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x42a5f5, roughness: 0.2, side: THREE.DoubleSide }), 0, 0.4, 0, g);
  for (let i = 0; i < 11; i++) {
    const b = broccoli();
    const a = i * 2.4, r = 0.08 * Math.sqrt(i);
    b.position.set(Math.cos(a) * r, 0.33 - r * 0.15, Math.sin(a) * r);
    b.scale.setScalar(1.1);
    g.add(b);
  }
  return g;
}

export function friedChicken() {
  const g = G();
  const skin = mat(0xc8781f, 0.75);
  mesh(new THREE.IcosahedronGeometry(0.28, 1), skin, 0, 0, 0, g).scale.set(1, 1.15, 0.9);
  for (let i = 0; i < 10; i++) mesh(new THREE.IcosahedronGeometry(0.08, 0), 0xe09a35, rand(-0.2, 0.2), rand(-0.2, 0.25), rand(-0.18, 0.2), g);
  mesh(cyl(0.055, 0.055, 0.35, 10), 0xfff8e1, 0, -0.42, 0, g);
  for (const s of [-1, 1]) mesh(sphere(0.07), 0xfff8e1, s * 0.05, -0.6, 0, g);
  g.rotation.z = 0.7;
  return g;
}

export function iceCream() {
  const g = G();
  const cone = mesh(new THREE.ConeGeometry(0.22, 0.6, 20), 0xd9a05b, 0, -0.35, 0, g);
  cone.rotation.x = Math.PI;
  mesh(sphere(0.25), 0xff8fb1, 0, 0.05, 0, g);
  mesh(sphere(0.21), 0xfff3c4, 0, 0.32, 0, g);
  mesh(sphere(0.16), 0x8d5a3b, 0, 0.55, 0, g);
  mesh(sphere(0.07), 0xe53935, 0, 0.74, 0, g);
  return g;
}

export function robot() {
  const g = G();
  const body = mat(0x80deea, 0.25, 0.7), dark = mat(0x37474f, 0.4, 0.6);
  mesh(rbox(0.7, 0.6, 0.45, 0.1), body, 0, 0, 0, g);
  mesh(rbox(0.55, 0.42, 0.42, 0.12), body, 0, 0.55, 0, g);
  mesh(rbox(0.42, 0.18, 0.05), dark, 0, 0.56, 0.22, g);
  for (const s of [-1, 1]) {
    mesh(sphere(0.05), new THREE.MeshBasicMaterial({ color: 0xff1744 }), s * 0.1, 0.56, 0.26, g);
    mesh(capsule(0.09, 0.35), 0xff7043, s * 0.5, -0.02, 0, g).rotation.z = s * 0.4;
    mesh(rbox(0.2, 0.35, 0.28), dark, s * 0.2, -0.48, 0, g);
  }
  mesh(cyl(0.02, 0.02, 0.22), dark, 0, 0.86, 0, g);
  mesh(sphere(0.07), new THREE.MeshBasicMaterial({ color: 0xffea00 }), 0, 0.99, 0, g);
  mesh(sphere(0.1), new THREE.MeshBasicMaterial({ color: 0x69f0ae }), 0, 0.03, 0.22, g).scale.z = 0.4;
  return g;
}

/** A little diorama: farmer working under a hot sun. */
export function farmer() {
  const g = G();
  mesh(cyl(1.15, 0.9, 0.3, 32), 0x8d6e43, 0, -0.15, 0, g);
  mesh(cyl(1.17, 1.17, 0.08, 32), 0x7cb342, 0, 0.02, 0, g);
  for (let i = -2; i <= 2; i++) {
    const b = broccoli();
    b.position.set(i * 0.35, 0.05, 0.6);
    g.add(b);
    const c = broccoli();
    c.position.set(i * 0.35, 0.05, -0.6);
    g.add(c);
  }
  mesh(capsule(0.18, 0.25), 0x1e88e5, -0.15, 0.55, 0, g).rotation.z = -0.3;
  mesh(sphere(0.2), 0xe8ac7e, -0.02, 0.98, 0, g);
  mesh(new THREE.ConeGeometry(0.4, 0.22, 24), 0xe6c367, -0.02, 1.18, 0, g);
  for (const s of [-1, 1]) {
    mesh(sphere(0.025), 0x222222, -0.02 + s * 0.07, 1.0, 0.19, g);
    mesh(capsule(0.07, 0.22), 0x455a64, -0.2 + s * 0.12, 0.22, 0, g);
  }
  mesh(cyl(0.025, 0.025, 0.9), 0x6d4c41, 0.3, 0.5, 0.1, g).rotation.z = -0.5;
  mesh(rbox(0.3, 0.06, 0.15), mat(0x90a4ae, 0.3, 0.8), 0.52, 0.12, 0.1, g);
  mesh(sphere(0.04), new THREE.MeshBasicMaterial({ color: 0x81d4fa }), 0.22, 1.05, 0.12, g).scale.y = 1.5;
  const sun = G();
  mesh(sphere(0.3), new THREE.MeshBasicMaterial({ color: 0xffb300 }), 0, 0, 0, sun);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = mesh(new THREE.ConeGeometry(0.07, 0.22, 8), new THREE.MeshBasicMaterial({ color: 0xffd54f }), Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0, sun);
    r.rotation.z = a - Math.PI / 2;
  }
  sun.position.set(0.85, 1.6, 0);
  sun.name = "spin";
  g.add(sun);
  return g;
}

export function earth() {
  const g = G();
  const tex = canvasTex(1024, 512, (c) => {
    c.fillStyle = "#2f9be8";
    c.fillRect(0, 0, 1024, 512);
    c.fillStyle = "#63c74d";
    for (let i = 0; i < 70; i++) {
      const cx = [180, 300, 560, 640, 860][i % 5], cy = [170, 360, 250, 150, 340][i % 5];
      c.beginPath();
      c.ellipse(cx + rand(-70, 70), cy + rand(-60, 60), rand(15, 50), rand(12, 35), rand(0, 3), 0, 7);
      c.fill();
    }
  });
  const ball = mesh(sphere(1, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0x0a2a44 }), 0, 0, 0, g);
  ball.name = "spinY";
  const ink = mat(0x1a237e);
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.TorusGeometry(0.14, 0.035, 8, 20, Math.PI), ink, s * 0.35, 0.2, 1.01, g);
    e.castShadow = false;
    mesh(sphere(0.11), 0xff8a80, s * 0.57, -0.08, 0.86, g).scale.z = 0.3;
  }
  const smile = mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 30, Math.PI), ink, 0, -0.1, 1.02, g);
  smile.rotation.z = Math.PI;
  return g;
}

export function ant() {
  const g = G();
  const m = mat(0x3e2723, 0.35, 0.2);
  for (const [x, r] of [[-0.14, 0.1], [0.02, 0.065], [0.15, 0.085]]) mesh(sphere(r, 12), m, x, 0.12, 0, g);
  for (const x of [-0.04, 0.02, 0.08]) for (const s of [-1, 1]) mesh(cyl(0.012, 0.012, 0.17, 6), m, x, 0.07, s * 0.07, g).rotation.x = -s * 0.7;
  for (const s of [-1, 1]) {
    mesh(cyl(0.008, 0.008, 0.14, 6), m, 0.2, 0.23, s * 0.04, g).rotation.set(s * 0.4, 0, -0.5);
    mesh(sphere(0.022), 0xffffff, 0.21, 0.15, s * 0.045, g);
  }
  return g;
}

export function spoon() {
  const g = G();
  const steel = mat(0xe8eef2, 0.15, 0.95);
  mesh(cyl(0.02, 0.025, 0.35, 8), steel, 0, 0.17, 0, g);
  mesh(sphere(0.08, 16), steel, 0, 0.38, 0, g).scale.set(0.9, 1.2, 0.35);
  return g;
}

export function chopsticks() {
  const g = G();
  for (const s of [-1, 1]) mesh(cyl(0.018, 0.01, 0.55, 8), 0xa1662f, s * 0.035, 0.22, 0, g).rotation.z = -s * 0.07;
  return g;
}
