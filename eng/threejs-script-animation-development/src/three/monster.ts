import * as THREE from "three";
import { broccoli, carrot, corn, rice } from "./props";
import { capsule, damp, mat, mesh, rand, sphere, textSprite } from "./util";

export class Monster {
  root = new THREE.Group();
  body = new THREE.Group();
  act = "idle";
  talking = false;
  size = 0;
  private blob: THREE.Mesh;
  private base: Float32Array;
  private mouth = new THREE.Group();
  private belly = new THREE.Group();
  private eyes: THREE.Group[] = [];
  private pupils: THREE.Mesh[] = [];
  private brows: THREE.Mesh[] = [];
  private arms: THREE.Group[] = [];
  private stink: THREE.Mesh[] = [];
  label: THREE.Sprite;

  constructor() {
    this.root.add(this.body);
    const slime = new THREE.MeshPhysicalMaterial({ color: 0x66bb2a, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15, emissive: 0x16330a });
    const dark = mat(0x3f7d18, 0.35);
    const geo = new THREE.SphereGeometry(1, 72, 54);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    // pear shape
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const k = 1 - y * 0.18;
      pos.setXYZ(i, pos.getX(i) * k, y * 1.12, pos.getZ(i) * k * 0.92);
    }
    geo.computeVertexNormals();
    this.base = (pos.array as Float32Array).slice();
    this.blob = mesh(geo, slime, 0, 1.08, 0, this.body);

    const belly = mesh(sphere(0.66, 40), new THREE.MeshPhysicalMaterial({ color: 0xc5e86c, roughness: 0.3, clearcoat: 0.8 }), 0, 0, 0, this.belly);
    belly.scale.set(1, 0.88, 0.62);
    mesh(sphere(0.07), dark, 0, -0.08, 0.42, this.belly);
    this.belly.position.set(0, 0.66, 0.66);
    this.body.add(this.belly);

    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(s * 0.33, 1.82, 0.62);
      const r = s < 0 ? 0.27 : 0.21;
      mesh(sphere(r), mat(0xffffe8, 0.15), 0, 0, 0, eye);
      this.pupils.push(mesh(sphere(r * 0.45), mat(0x111111, 0.1), 0, 0, r * 0.86, eye));
      mesh(sphere(r * 0.12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), r * 0.2, r * 0.22, r * 1.27, eye);
      this.body.add(eye);
      this.eyes.push(eye);
      const brow = mesh(capsule(0.06, 0.36), dark, s * 0.34, 2.12, 0.76, this.body);
      brow.userData.s = s;
      this.brows.push(brow);
      const horn = mesh(new THREE.ConeGeometry(0.15, 0.55, 16), mat(0xffe0a3, 0.4), s * 0.52, 2.12, -0.05, this.body);
      horn.rotation.z = -s * 0.55;
      const arm = new THREE.Group();
      arm.position.set(s * 0.98, 1.2, 0.1);
      mesh(capsule(0.17, 0.6), slime, 0, -0.38, 0, arm);
      mesh(sphere(0.25), slime, 0, -0.82, 0, arm);
      for (let i = -1; i <= 1; i++) mesh(new THREE.ConeGeometry(0.06, 0.2, 10), 0xfff3e0, i * 0.12, -1.06, 0.06, arm).rotation.x = Math.PI;
      this.body.add(arm);
      this.arms.push(arm);
      mesh(sphere(0.36), dark, s * 0.55, 0.14, 0.35, this.body).scale.set(1, 0.48, 1.35);
    }

    const hole = mesh(sphere(0.43), mat(0x3b0a14, 0.9), 0, 0, 0, this.mouth);
    hole.scale.set(1.2, 0.72, 0.4);
    mesh(sphere(0.22), 0xff6f91, 0.03, -0.14, 0.11, this.mouth).scale.set(1.2, 0.55, 0.6);
    for (const [x, y, d] of [[-0.28, 0.23, 1], [-0.08, 0.27, 1], [0.24, 0.23, 1], [-0.16, -0.27, -1], [0.22, -0.24, -1]]) {
      const tooth = mesh(new THREE.ConeGeometry(0.075, 0.18, 4), mat(0xfffbe6, 0.3), x, y, 0.15, this.mouth);
      if (d > 0) tooth.rotation.x = Math.PI;
    }
    this.mouth.position.set(0, 1.33, 0.86);
    this.body.add(this.mouth);

    // leftovers stuck all over
    const stuff = [broccoli, carrot, corn, rice];
    for (let i = 0; i < 18; i++) {
      const a = rand(1.0, 5.3), y = rand(-0.5, 0.8);
      const rr = Math.sqrt(1 - y * y) * (1 - y * 0.18) * 0.98;
      const f = stuff[i % 4]();
      f.position.set(Math.sin(a) * rr, 1.08 + y * 1.12, Math.cos(a) * rr * 0.92);
      f.scale.setScalar(i % 4 === 3 ? 0.6 : 1.2);
      f.lookAt(f.position.x * 3, f.position.y + 1, f.position.z * 3);
      f.rotateX(Math.PI / 2);
      this.body.add(f);
    }
    const crown = broccoli();
    crown.position.set(0.05, 2.15, 0);
    crown.scale.setScalar(1.6);
    this.body.add(crown);

    const puff = new THREE.MeshStandardMaterial({ color: 0xb5c94c, transparent: true, opacity: 0.35, depthWrite: false });
    for (let i = 0; i < 9; i++) {
      const m = mesh(sphere(0.18, 12), puff, 0, 0, 0, this.root);
      m.castShadow = false;
      m.userData.o = i / 9;
      this.stink.push(m);
    }
    this.label = textSprite("Monster", { bg: "rgba(27,94,32,.9)", size: 0.34 });
    this.root.add(this.label);
    this.root.visible = false;
  }

  update(t: number, dt: number, target: number) {
    const before = this.size;
    this.size = damp(this.size, target, target === 0 ? 7 : 2.2, dt);
    this.root.visible = this.size > 0.03;
    if (!this.root.visible) return;
    const changing = Math.min(1, Math.abs(this.size - before) / Math.max(dt, 0.001));
    this.root.scale.setScalar(this.size);

    const pos = this.blob.geometry.attributes.position as THREE.BufferAttribute;
    const amp = 0.025 + (this.act === "hurt" || this.act === "panic" ? 0.045 : 0) + changing * 0.05;
    for (let i = 0; i < pos.count; i++) {
      const x = this.base[i * 3], y = this.base[i * 3 + 1], z = this.base[i * 3 + 2];
      const w = 1 + Math.sin(y * 6 + t * 4) * Math.cos(x * 5 + t * 3) * amp;
      pos.setXYZ(i, x * w, y, z * w);
    }
    pos.needsUpdate = true;

    const a = this.act;
    let L = [0, -0.55 - Math.sin(t * 2) * 0.1], R = [0, 0.55 + Math.sin(t * 2) * 0.1];
    let open = 0.25, brow = 0.35, tilt = 0, jump = 0, shake = 0, belly = 1 + Math.sin(t * 3) * 0.02, eye = 1;
    if (a === "roar") { L = [-0.6, -2.3]; R = [-0.6, 2.3]; open = 1.3; tilt = -0.08; shake = 0.04; brow = 0.55; }
    if (a === "laugh") { L = [-0.5, -1.3]; R = [-0.5, 1.3]; jump = Math.abs(Math.sin(t * 7)) * 0.16; open = 0.8; }
    if (a === "burp") { L = [-0.9, 0.2]; R = [-0.9, -0.2]; open = 1.2 + Math.sin(t * 20) * 0.15; tilt = -0.18; eye = 0.4; brow = -0.2; }
    if (a === "belly") { L = [-0.8, 0.35 + Math.sin(t * 8) * 0.15]; R = [-0.8, -0.35 - Math.sin(t * 8) * 0.15]; belly = 1.18 + Math.sin(t * 8) * 0.06; }
    if (a === "hurt") { L = [-2.4, 0.3]; R = [-2.4, -0.3]; shake = 0.07; brow = -0.45; eye = 0.35; open = 0.7; }
    if (a === "panic") { L = [0, -2.4 + Math.sin(t * 18) * 0.6]; R = [0, 2.4 + Math.sin(t * 18) * 0.6]; jump = Math.abs(Math.sin(t * 9)) * 0.25; brow = -0.5; open = 1; eye = 1.25; }
    if (this.talking) open *= 0.45 + Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3)) * 1.1;
    this.arms.forEach((g, i) => {
      const v = i ? R : L;
      g.rotation.x = damp(g.rotation.x, v[0], 9, dt);
      g.rotation.z = damp(g.rotation.z, v[1], 9, dt);
    });
    this.mouth.scale.y = damp(this.mouth.scale.y, open, 20, dt);
    this.belly.scale.setScalar(damp(this.belly.scale.x, belly, 10, dt));
    this.body.rotation.x = damp(this.body.rotation.x, tilt, 6, dt);
    this.body.rotation.z = Math.sin(t * 1.7) * 0.03 + Math.sin(t * 30) * shake * 0.5;
    this.body.position.set(Math.sin(t * 37) * shake, jump, 0);
    const squash = Math.sin(t * 3.2) * 0.025;
    this.body.scale.set(1 - squash, 1 + squash, 1 - squash);
    this.eyes.forEach((e) => (e.scale.y = damp(e.scale.y, eye, 12, dt)));
    this.pupils.forEach((p, i) => (p.position.x = Math.sin(t * 2.3 + i) * 0.04));
    this.brows.forEach((b) => (b.rotation.z = damp(b.rotation.z, Math.PI / 2 + b.userData.s * brow, 10, dt)));
    this.stink.forEach((m) => {
      const k = (t * 0.35 + m.userData.o) % 1;
      const ang = m.userData.o * 25;
      m.position.set(Math.cos(ang) * (1.1 + k * 0.4) + Math.sin(t * 3 + ang) * 0.1, 0.6 + k * 2.2, Math.sin(ang) * 0.8);
      m.scale.setScalar(Math.sin(k * Math.PI) * 1.1);
    });
    this.label.position.y = 2.9;
    this.label.scale.copy(this.label.userData.base).multiplyScalar(1 / Math.max(this.size, 0.5));
  }
}
