import * as THREE from "three";
import { canvasTex, capsule, cyl, damp, dampAngle, mat, mesh, rbox, sphere, textSprite } from "./util";
import { chopsticks, lunchBox, spoon } from "./props";

export interface KidOpts {
  shirt: number;
  pants: number;
  hair: number;
  skin?: number;
  style: "spiky" | "short" | "bob" | "ponytails" | "bun" | "cap";
  skirt?: boolean;
  glasses?: boolean;
  cap?: number;
  captain?: boolean;
  mic?: boolean;
  print?: string;
  name?: string;
  tag?: string;
  seated?: boolean;
}

export class Kid {
  root = new THREE.Group();
  body = new THREE.Group();
  head = new THREE.Group();
  arms: THREE.Group[] = [];
  legs: THREE.Group[] = [];
  mouth: THREE.Mesh;
  smile: THREE.Mesh;
  eyes: THREE.Group[] = [];
  brows: THREE.Mesh[] = [];
  label?: THREE.Sprite;
  utensil: THREE.Group;
  held?: ReturnType<typeof lunchBox>;
  act = "idle";
  talking = false;
  phase = Math.random() * 10;
  walking = 0;
  seated: boolean;

  constructor(o: KidOpts) {
    const skin = mat(o.skin ?? 0xffd3ae, 0.6);
    const hair = mat(o.hair, 0.55);
    const shirt = mat(o.shirt, 0.75);
    this.seated = !!o.seated;
    const b = this.body;
    this.root.add(b);

    // torso
    mesh(capsule(0.3, 0.32), shirt, 0, 1.03, 0, b).scale.set(1.05, 1, 0.82);
    mesh(cyl(0.1, 0.1, 0.15), skin, 0, 1.46, 0, b);
    const collar = mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 24), 0xffffff, 0, 1.43, 0, b);
    collar.rotation.x = Math.PI / 2;
    if (o.print) {
      const t = canvasTex(128, 128, (g) => {
        g.font = "bold 72px Fredoka, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = "#fff";
        g.fillText(o.print!, 64, 68);
      });
      mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshStandardMaterial({ map: t, transparent: true }), 0, 1.07, 0.265, b).castShadow = false;
    }
    if (o.skirt) mesh(cyl(0.29, 0.43, 0.32), o.pants, 0, 0.76, 0, b);
    else mesh(cyl(0.3, 0.29, 0.22), o.pants, 0, 0.77, 0, b).scale.z = 0.82;

    // legs
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.15, 0.72, 0);
      mesh(capsule(0.1, 0.4), o.skirt ? skin : mat(o.pants), 0, -0.3, 0, leg);
      mesh(cyl(0.11, 0.11, 0.14), 0xffffff, 0, -0.52, 0, leg);
      mesh(rbox(0.24, 0.16, 0.36, 0.08), 0x37474f, 0, -0.64, 0.06, leg);
      b.add(leg);
      this.legs.push(leg);
    }
    // arms
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.36, 1.3, 0);
      mesh(capsule(0.11, 0.12), shirt, 0, -0.09, 0, arm);
      mesh(capsule(0.075, 0.32), skin, 0, -0.33, 0, arm);
      mesh(sphere(0.105), skin, 0, -0.57, 0, arm);
      b.add(arm);
      this.arms.push(arm);
    }

    // head
    const h = this.head;
    h.position.y = 1.9;
    b.add(h);
    mesh(sphere(0.47, 40), skin, 0, 0, 0, h).scale.set(1, 0.97, 0.95);
    for (const s of [-1, 1]) {
      mesh(sphere(0.1), skin, s * 0.46, -0.03, 0, h);
      const eye = new THREE.Group();
      eye.position.set(s * 0.165, 0.02, 0.415);
      mesh(sphere(0.085), 0xffffff, 0, 0, -0.015, eye).scale.set(1, 1.15, 0.6);
      mesh(sphere(0.06), mat(0x2b1b12, 0.15), 0, -0.005, 0.032, eye).scale.set(1, 1.15, 0.5);
      mesh(sphere(0.022, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.022, 0.028, 0.066, eye);
      h.add(eye);
      this.eyes.push(eye);
      const brow = mesh(rbox(0.15, 0.035, 0.04, 0.015), hair, s * 0.17, 0.17, 0.43, h);
      this.brows.push(brow);
      const blush = mesh(sphere(0.07), new THREE.MeshStandardMaterial({ color: 0xff8a80, transparent: true, opacity: 0.6 }), s * 0.27, -0.12, 0.36, h);
      blush.scale.set(1.2, 0.7, 0.4);
    }
    mesh(sphere(0.045), skin, 0, -0.07, 0.45, h);
    this.mouth = mesh(sphere(0.09), 0x8e2430, 0, -0.21, 0.4, h);
    mesh(sphere(0.05), 0xff7b89, 0, -0.04, 0.05, this.mouth);
    this.smile = mesh(new THREE.TorusGeometry(0.1, 0.018, 8, 20, Math.PI), 0x8e2430, 0, -0.17, 0.43, h);
    this.smile.rotation.z = Math.PI;

    // hair
    const cap = mesh(new THREE.SphereGeometry(0.495, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.03, -0.02, h);
    cap.rotation.x = -0.42;
    mesh(new THREE.SphereGeometry(0.485, 32, 20, Math.PI, Math.PI, Math.PI * 0.3, Math.PI * 0.4), hair, 0, 0, -0.015, h);
    if (o.style !== "cap") for (let i = -2; i <= 2; i++) {
      const f = mesh(sphere(0.13), hair, i * 0.14, 0.34 - Math.abs(i) * 0.035, 0.29 - Math.abs(i) * 0.03, h);
      f.scale.set(1, 0.7, 0.8);
    }
    if (o.style === "spiky") for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.26;
      const c = mesh(new THREE.ConeGeometry(0.13, 0.34, 10), hair, Math.sin(a) * r, 0.5 - r * 0.25, Math.cos(a) * r - 0.04, h);
      c.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
    }
    if (o.style === "bob") for (const s of [-1, 1]) mesh(capsule(0.17, 0.28), hair, s * 0.42, -0.1, -0.08, h);
    if (o.style === "ponytails") for (const s of [-1, 1]) {
      mesh(sphere(0.09), 0xff4081, s * 0.48, 0.18, -0.08, h);
      mesh(capsule(0.14, 0.3), hair, s * 0.6, -0.08, -0.1, h).rotation.z = s * 0.35;
    }
    if (o.style === "bun") mesh(sphere(0.22), hair, 0, 0.5, -0.12, h);
    if (o.cap !== undefined) {
      const c = mat(o.cap, 0.5);
      mesh(new THREE.SphereGeometry(0.515, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.4), c, 0, 0.08, -0.02, h).rotation.x = -0.15;
      mesh(cyl(0.27, 0.27, 0.04), c, 0, 0.32, 0.42, h).scale.z = 0.8;
      if (o.captain) {
        const star = mesh(cyl(0.11, 0.11, 0.04, 5), mat(0xffc400, 0.2, 0.8), 0, 0.46, 0.4, h);
        star.rotation.x = Math.PI / 2 - 0.45;
      }
    }
    if (o.glasses) {
      const f = mat(0x263238, 0.3, 0.5);
      for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.125, 0.018, 8, 28), f, s * 0.17, 0.02, 0.485, h);
      mesh(rbox(0.1, 0.018, 0.018, 0.008), f, 0, 0.04, 0.49, h);
    }
    if (o.captain) {
      const sash = mesh(rbox(0.12, 0.85, 0.05), 0xffc400, 0, 1.08, 0.265, b);
      sash.rotation.z = -0.65;
      mesh(cyl(0.09, 0.09, 0.04, 20), mat(0xe53935, 0.3, 0.3), 0.16, 1.22, 0.31, b).rotation.x = Math.PI / 2;
    }

    this.utensil = new THREE.Group();
    this.utensil.add(Math.random() > 0.5 ? spoon() : chopsticks());
    this.utensil.position.set(0, -0.57, 0.05);
    this.utensil.rotation.x = 1.2;
    this.utensil.visible = false;
    this.arms[1].add(this.utensil);
    if (o.mic) {
      const m = new THREE.Group();
      mesh(cyl(0.035, 0.025, 0.25), 0x263238, 0, 0, 0, m);
      mesh(sphere(0.085), mat(0x90a4ae, 0.3, 0.8), 0, 0.17, 0, m);
      m.position.set(0, -0.57, 0.08);
      m.rotation.x = 1.4;
      this.arms[0].add(m);
    }
    if (o.name) {
      this.label = textSprite(o.tag ?? o.name, { bg: "rgba(30,41,59,.82)", size: 0.34 });
      this.label.position.y = 2.75;
      this.root.add(this.label);
    }
    if (this.seated) {
      b.position.y = -0.12;
      this.legs.forEach((l) => (l.rotation.x = -1.4));
    }
  }

  update(t: number, dt: number) {
    const p = t + this.phase;
    const k = 12;
    let act = this.act;
    // default arm / head targets: [x rot, z rot]
    let L = [0, -0.12], R = [0, 0.12];
    let hx = 0, hy = 0, hz = Math.sin(p * 0.9) * 0.04;
    let by = this.seated ? -0.12 : 0;
    let bz = 0, bx = 0, ry = 0, brow = 0, open = 0, eyeS = 1;
    if (this.walking > 0.05 && act !== "dance") act = "walk";
    const s = Math.sin(p * 8), f = Math.sin(p * 14);
    switch (act) {
      case "talk": L = [-0.4 + Math.sin(p * 3) * 0.3, -0.35]; R = [-0.3 + Math.cos(p * 2.5) * 0.3, 0.35]; break;
      case "wave": R = [0, 2.5 + Math.sin(p * 9) * 0.35]; hz = 0.1; break;
      case "point": R = [-1.55, 0.15]; L = [0, -0.5]; break;
      case "stop": R = [-1.5, -0.1]; L = [0.2, -0.7]; brow = -0.3; break;
      case "cheer": L = [0, -2.6 - f * 0.2]; R = [0, 2.6 + f * 0.2]; by += this.seated ? 0.08 * Math.abs(s) : 0.28 * Math.abs(Math.sin(p * 6)); open = 0.7; break;
      case "scared": L = [-2.2, 0.5]; R = [-2.2, -0.5]; bx = -0.12; bz = f * 0.025; brow = 0.4; open = 1; eyeS = 1.3; break;
      case "sad": hx = 0.25; brow = 0.35; L = [0, -0.05]; R = [0, 0.05]; break;
      case "shrug": L = [-0.6, -1.0]; R = [-0.6, 1.0]; hz = 0.18; brow = -0.25; break;
      case "shh": R = [-2.3, -0.55]; hx = 0.08; bx = 0.08; break;
      case "nod": hx = Math.sin(p * 7) * 0.18; break;
      case "sneak": L = [-1.1, -0.4]; R = [-1.1, 0.4]; bx = 0.2; hy = Math.sin(p * 2.5) * 0.7; by -= 0.08; break;
      case "eat": R = [-1.9 + Math.sin(p * 10) * 0.35, -0.35]; L = [-0.9, 0.1]; hx = 0.1 + Math.abs(s) * 0.1; open = Math.abs(Math.sin(p * 11)); eyeS = 0.35; break;
      case "clap": { const c = Math.abs(Math.sin(p * 6.5)); L = [-1.35, -0.25 + c * 0.6]; R = [-1.35, 0.25 - c * 0.6]; by += Math.abs(s) * 0.03; open = 0.4; break; }
      case "sway": bz = Math.sin(p * 3) * 0.14; hz = Math.sin(p * 3) * 0.12; break;
      case "dance": L = [0, -1.6 - s]; R = [0, 1.6 - s]; bz = Math.sin(p * 4) * 0.16; by += this.seated ? 0 : Math.abs(s) * 0.18; ry = Math.sin(p * 2) * 0.5; open = 0.5; break;
      case "flex": L = [0, -1.9 + f * 0.08]; R = [0, 1.9 - f * 0.08]; brow = -0.25; by += Math.abs(s) * 0.05; break;
      case "think": R = [-2.0, -0.6]; hz = 0.2; hx = -0.1; brow = 0.15; break;
      case "raise": R = [-3.0, 0.15]; hz = -0.08; break;
      case "robot": { const q = Math.floor(p * 3) % 2; L = [q ? -1.5 : 0, -0.2]; R = [q ? 0 : -1.5, 0.2]; hy = q ? 0.4 : -0.4; break; }
      case "clean": R = [-1.1, 0.2 + Math.sin(p * 5) * 0.4]; L = [-0.9, -0.2]; hx = 0.15; break;
      case "dump": L = [-1.9 - Math.sin(p * 6) * 0.15, 0.2]; R = [-1.9 - Math.sin(p * 6) * 0.15, -0.2]; bx = 0.25; break;
      case "walk": L = [s * 0.7, -0.15]; R = [-s * 0.7, 0.15]; by += Math.abs(s) * 0.07; break;
    }
    if (this.held?.group.visible && act !== "dump") { L = [-1.15, 0.12]; R = [-1.15, -0.12]; }
    const set = (g: THREE.Group, v: number[]) => {
      g.rotation.x = damp(g.rotation.x, v[0], k, dt);
      g.rotation.z = damp(g.rotation.z, v[1], k, dt);
    };
    set(this.arms[0], L);
    set(this.arms[1], R);
    if (!this.seated) this.legs.forEach((l, i) => (l.rotation.x = damp(l.rotation.x, act === "walk" ? (i ? s : -s) * 0.65 : 0, 18, dt)));
    this.head.rotation.set(damp(this.head.rotation.x, hx, k, dt), damp(this.head.rotation.y, hy, 6, dt), damp(this.head.rotation.z, hz, k, dt));
    this.body.position.y = damp(this.body.position.y, by + Math.sin(p * 2.2) * 0.012, 18, dt);
    this.body.rotation.z = damp(this.body.rotation.z, bz, 14, dt);
    this.body.rotation.x = damp(this.body.rotation.x, bx, 8, dt);
    this.body.rotation.y = dampAngle(this.body.rotation.y, ry, 8, dt);

    if (this.talking) open = Math.max(open * 0.5, 0.2 + Math.abs(Math.sin(p * 13) * Math.sin(p * 5.3)) * 0.9);
    this.mouth.visible = open > 0.05;
    this.smile.visible = !this.mouth.visible;
    this.mouth.scale.set(1 - open * 0.15, 0.15 + open * 0.85, 0.5);
    const blink = (p * 0.7) % 3.1 < 0.09 ? 0.1 : 1;
    this.eyes.forEach((e) => e.scale.set(Math.max(1, eyeS), Math.min(blink, eyeS), 1));
    this.brows.forEach((b, i) => (b.rotation.z = damp(b.rotation.z, (i ? -1 : 1) * brow, k, dt)));
  }

  /** Walk toward target position. */
  moveTo(x: number, z: number, face: number, dt: number, speed: number) {
    const p = this.root.position;
    const dx = x - p.x, dz = z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.04) {
      const step = Math.min(d, speed * dt);
      p.x += (dx / d) * step;
      p.z += (dz / d) * step;
      this.root.rotation.y = dampAngle(this.root.rotation.y, Math.atan2(dx, dz), 12, dt);
      this.walking = 1;
    } else {
      this.root.rotation.y = dampAngle(this.root.rotation.y, face, 7, dt);
      this.walking = 0;
    }
  }

  giveLunch(color: number) {
    this.held = lunchBox(color);
    this.held.group.position.set(0, 0.98, 0.62);
    this.held.group.scale.setScalar(0.85);
    this.body.add(this.held.group);
    this.held.group.visible = false;
  }
}
