import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { LINES, type Line, type Who } from "../script";
import { Kid, type KidOpts } from "./characters";
import { buildClassroom } from "./classroom";
import { Monster } from "./monster";
import * as P from "./props";
import { damp, emojiSprite, mesh, rand, sphere, textSprite } from "./util";

type V = [number, number, number];
type Fx = (age: number, dt: number) => boolean | void;

export class TheatreStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private accent: THREE.PointLight[] = [];
  private room;
  private kids: Record<"leo" | "sam" | "mia" | "n1" | "n2", Kid>;
  private mates: Kid[] = [];
  private monster = new Monster();
  private lunches: Record<"leo" | "sam", ReturnType<typeof P.lunchBox>>;
  private bucket = P.bucket();
  private fxGroup = new THREE.Group();
  private fxList: { t: number; f: Fx }[] = [];
  private line: Line = LINES[0];
  private lineAge = 0;
  private time = 0;
  private last = performance.now();
  private raf = 0;
  private camPos = new THREE.Vector3(0, 7, 20);
  private camLook = new THREE.Vector3(0, 2, -2);
  private shake = 0;
  private cut = true;
  private ro: ResizeObserver;
  private marker: THREE.Mesh[] = [];
  speaking = false;
  showNames = true;
  paused = false;

  constructor(private host: HTMLElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.02;
    host.appendChild(r.domElement);
    r.domElement.style.display = "block";
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.scene.background = new THREE.Color(0xbfe6ff);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0xc59a6d, 1.1);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
    this.sun.position.set(-6, 12, 9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -13;
    sc.right = sc.top = 13;
    this.scene.add(this.hemi, this.sun);
    for (const x of [-6, 6]) {
      const l = new THREE.PointLight(0xffffff, 0, 25, 1.4);
      l.position.set(x, 5, -2);
      this.scene.add(l);
      this.accent.push(l);
    }

    this.room = buildClassroom(this.scene);
    const add = (o: KidOpts) => {
      const k = new Kid(o);
      this.scene.add(k.root);
      return k;
    };
    this.kids = {
      leo: add({ shirt: 0xff7a1a, pants: 0x35508a, hair: 0x4a2c17, style: "spiky", print: "L", name: "Leo" }),
      sam: add({ shirt: 0x2196f3, pants: 0x455a64, hair: 0x1f1410, style: "cap", cap: 0xe53935, glasses: true, print: "S", name: "Sam" }),
      mia: add({ shirt: 0xffffff, pants: 0xd81b60, hair: 0x3b1f14, style: "ponytails", skirt: true, captain: true, cap: 0x283593, name: "Mia", tag: "⭐ Captain Mia" }),
      n1: add({ shirt: 0x8e5bd9, pants: 0x4a2f7a, hair: 0x2a1a12, style: "bob", skirt: true, mic: true, name: "N1" }),
      n2: add({ shirt: 0x26a69a, pants: 0x37474f, hair: 0x5a3a20, style: "short", mic: true, name: "N2" }),
    };
    this.kids.leo.giveLunch(0xff7a1a);
    this.kids.sam.giveLunch(0x2196f3);
    this.kids.n1.root.position.set(-6.9, 0, 1.4);
    this.kids.n2.root.position.set(-6.0, 0, 2.5);
    this.kids.n1.root.rotation.y = 0.35;
    this.kids.n2.root.rotation.y = 0.3;

    // classmates at their desks
    const shirts = [0xef5350, 0xffca28, 0x66bb6a, 0x5c6bc0, 0xec407a, 0x26c6da, 0x9ccc65, 0xab47bc];
    const hairs = [0x1b120d, 0x4e2f1d, 0x2d1c14, 0x6d4324];
    const styles = ["short", "bob", "bun", "ponytails", "spiky"] as const;
    const seats: [number, number][] = [[-7.6, -2.6], [-5.8, -1.2], [-3.4, -3], [-1.1, -3.2], [1.2, -3], [8.4, 0.4], [8.7, -2], [-8.6, -0.9]];
    seats.forEach(([x, z], i) => {
      const k = add({ shirt: shirts[i], pants: 0x546e7a, hair: hairs[i % 4], skin: [0xffd3ae, 0xf2bd91, 0xffdfc4][i % 3], style: styles[i % 5], glasses: i === 3, seated: true });
      k.root.position.set(x, 0, z);
      k.root.rotation.y = Math.atan2(-x * 0.35, 6);
      this.mates.push(k);
      P.chair(x, z - 0.1, shirts[(i + 3) % 8], this.scene);
      P.desk(x, z + 0.75, this.scene, 1.35);
      const box = P.lunchBox(shirts[(i + 5) % 8]);
      box.food.visible = false;
      box.group.position.set(x, 1.0, z + 0.75);
      box.group.scale.setScalar(0.75);
      this.scene.add(box.group);
    });

    // Leo & Sam desks
    this.lunches = { leo: P.lunchBox(0xff7a1a), sam: P.lunchBox(0x2196f3) };
    (["leo", "sam"] as const).forEach((n, i) => {
      const x = i ? 1.4 : -1.4;
      P.desk(x, 1.55, this.scene);
      this.lunches[n].group.position.set(x, 1.0, 1.55);
      this.scene.add(this.lunches[n].group);
    });

    this.bucket.position.set(6.2, 0, -3.9);
    this.scene.add(this.bucket);
    const cart = P.soupCart();
    cart.position.set(-5.2, 0, -5.2);
    this.scene.add(cart);

    this.scene.add(this.monster.root, this.fxGroup);

    for (let i = 0; i < 2; i++) {
      const m = mesh(new THREE.ConeGeometry(0.16, 0.3, 4), new THREE.MeshBasicMaterial({ color: 0xffd600 }), 0, 0, 0, this.scene);
      m.rotation.x = Math.PI;
      m.castShadow = false;
      this.marker.push(m);
    }

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.setLine(0, true);
    this.loop();
  }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h);
    const a = w / h;
    this.camera.aspect = a;
    this.camera.fov = a >= 1.5 ? 40 : Math.min(82, (2 * Math.atan((Math.tan((20 * Math.PI) / 180) * 1.5) / a) * 180) / Math.PI);
    // leave room for the subtitle panel at the bottom
    this.camera.setViewOffset(w, h, 0, h * 0.11, w, h);
    this.camera.updateProjectionMatrix();
  }

  snapshot() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  setLine(i: number, snap = false) {
    const line = LINES[i];
    this.line = line;
    this.lineAge = 0;
    this.fxList = [];
    this.fxGroup.clear();
    this.room.clock.userData.pulse = false;
    const st = line.stage;
    if (snap) {
      this.cut = true;
      for (const n of ["leo", "sam", "mia"] as const) {
        const [x, z, ry] = st[n];
        this.kids[n].root.position.set(x, 0, z);
        this.kids[n].root.rotation.y = ry;
      }
      this.monster.size = st.monster;
      this.monster.root.position.set(st.mpos[0], 0, st.mpos[1]);
    }
    let board = 0;
    for (let j = 0; j <= i; j++) {
      if (LINES[j].fx?.includes("rule1")) board = 1;
      if (LINES[j].fx?.includes("rule2")) board = 2;
      if (LINES[j].scene === 3 && board === 1) board = 0;
    }
    this.room.drawBoard(board);
    line.fx?.forEach((f) => this.spawn(f));
  }

  /* ───────── effects ───────── */
  private addFx(f: Fx) {
    this.fxList.push({ t: 0, f });
  }

  private pop(obj: THREE.Object3D, pos: V, life = 99, delay = 0, move?: (o: THREE.Object3D, age: number) => void) {
    const base = obj.scale.clone();
    obj.position.set(...pos);
    obj.visible = false;
    this.fxGroup.add(obj);
    this.addFx((t) => {
      const a = t - delay;
      if (a < 0) return;
      if (a > life) {
        this.fxGroup.remove(obj);
        return false;
      }
      obj.visible = true;
      const s = Math.min(1, a / 0.3);
      const back = 1 + 2.7 * Math.pow(s - 1, 3) + 1.7 * Math.pow(s - 1, 2);
      obj.scale.copy(base).multiplyScalar(Math.max(0.001, back * Math.min(1, (life - a) / 0.2)));
      move?.(obj, a);
    });
    return obj;
  }

  private word(text: string, pos: V, color: string, size = 1, delay = 0, life = 2.2) {
    this.pop(textSprite(text, { color, size }), pos, life, delay, (o, a) => {
      o.position.y = pos[1] + a * 0.22;
      (o as THREE.Sprite).material.rotation = Math.sin(a * 12) * 0.08 * Math.max(0, 1 - a);
    });
  }

  private burst(pos: V, colors: number[], n: number, speed: number, size = 0.08, gravity = 7, delay = 0, life = 2, flat = false) {
    const geo = flat ? new THREE.PlaneGeometry(size, size * 1.6) : sphere(size, 8);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide }));
      const a = rand(0, 6.28), s = rand(0.3, 1) * speed;
      const v = new THREE.Vector3(Math.cos(a) * s, rand(0.3, 1.3) * speed, Math.sin(a) * s * 0.7);
      this.pop(m, pos, life, delay, (o, t) => {
        o.position.set(pos[0] + v.x * t, Math.max(0.05, pos[1] + v.y * t - 0.5 * gravity * t * t), pos[2] + v.z * t);
        if (o.position.y > 0.06) o.rotation.set(t * v.x * 3, t * v.y * 2, t * 4);
      });
    }
  }

  private floaters(emoji: string[], center: V, n: number, spread: number, size: number) {
    for (let i = 0; i < n; i++) {
      const x = center[0] + rand(-spread, spread), z = center[2] + rand(-0.5, 0.5), off = rand(0, 1);
      this.pop(emojiSprite(emoji[i % emoji.length], size), [x, center[1], z], 99, i * 0.12, (o, a) => {
        const k = (a * 0.4 + off) % 1;
        o.position.set(x + Math.sin(a * 2 + i) * 0.2, center[1] + k * 2.2, z);
        (o as THREE.Sprite).material.opacity = Math.sin(k * Math.PI);
      });
    }
  }

  private ring(pos: V, color: number, delay = 0, repeat = false, max = 5) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 8, 48), new THREE.MeshBasicMaterial({ color, transparent: true }));
    this.pop(m, pos, repeat ? 99 : 0.9, delay, (o, a) => {
      const k = repeat ? (a % 1) / 1 : a / 0.9;
      o.scale.setScalar(0.3 + k * max);
      m.material.opacity = 1 - k;
    });
  }

  private spawn(name: string) {
    const st = this.line.stage;
    const leo: V = [st.leo[0], 0, st.leo[1]], sam: V = [st.sam[0], 0, st.sam[1]];
    const mx = st.mpos[0], mz = st.mpos[1];
    const at = (p: V, y: number, dx = 0, dz = 0): V => [p[0] + dx, y, p[2] + dz];
    const bob = (y: number) => (o: THREE.Object3D, a: number) => {
      o.position.y = y + Math.sin(a * 3) * 0.1;
      o.rotation.y = Math.sin(a * 1.5) * 0.6;
    };
    switch (name) {
      case "ticktock":
        this.room.clock.userData.pulse = true;
        for (let i = 0; i < 3; i++) this.word(i % 2 ? "TOCK" : "Tick", [2.6 + i * 1.3, 3.2 + (i % 2) * 0.5, -5.5], i % 2 ? "#40c4ff" : "#ff5252", 0.8, i * 0.6);
        break;
      case "sparkfull":
        for (const x of [-1.4, 1.4]) {
          this.word("FULL!", [x, 1.9, 2.1], "#ff9100", 0.5, 0.8, 8);
          this.ring([x, 1.15, 1.55], 0xffab00, 0, true, 1.5);
        }
        break;
      case "veggies":
        [P.broccoli(), P.carrot(), P.corn()].forEach((o, i) => {
          o.scale.setScalar(i === 0 ? 2.2 : 2.8);
          if (i === 1) o.children.forEach((c) => (c.rotation.x = 1.3));
          this.pop(o, at(leo, 3, -0.9 + i * 0.9), 99, i * 0.6, bob(3));
        });
        break;
      case "wait":
        for (let i = 0; i < 3; i++) this.word("WAIT!", [-1.6 + i * 1.6, 3 + (i === 1 ? 0.4 : 0), 0.9], "#ff1744", 0.75, 1.2 + i * 0.45);
        break;
      case "dream": {
        const cloud = new THREE.Group();
        const white = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x666677 });
        for (const [x, y, r] of [[0, 0, 0.8], [0.8, 0.1, 0.6], [-0.8, 0.05, 0.65], [0.35, 0.45, 0.55], [-0.4, 0.4, 0.55]]) mesh(sphere(r), white, x, y, -0.7, cloud);
        this.pop(cloud, at(leo, 3.75, -0.2, -0.3), 99, 0.6);
        [P.friedChicken(), P.iceCream()].forEach((o, i) => this.pop(o, at(leo, 3.75, -0.75 + i * 1.1, 0.4), 99, 1 + i * 0.5, bob(3.75)));
        [0.15, 0.25].forEach((r, i) => this.pop(mesh(sphere(r), white), at(leo, 2.75 + i * 0.3, -0.5 - i * 0.2), 99, i * 0.25));
        break;
      }
      case "robot": {
        const rb = P.robot();
        rb.scale.setScalar(0.85);
        this.pop(rb, at(sam, 3.35, 0.2), 99, 0, (o, a) => {
          o.position.y = 3.35 + Math.sin(a * 5) * 0.1;
          o.rotation.y = Math.sin(a * 3) * 0.7;
        });
        this.ring(at(sam, 2.6), 0x00e5ff, 0, true, 2);
        break;
      }
      case "beep":
        ["Beep", "boop", "beep", "boop!"].forEach((w, i) => this.word(w, at(sam, 3 + (i % 2) * 0.8, -2.2 + i * 1.4), i % 2 ? "#ea80fc" : "#18ffff", 0.65, i * 0.4));
        break;
      case "boom":
      case "crash":
      case "bang": {
        const c: V = name === "boom" ? [0, 3.4, 0] : name === "crash" ? [2, 3.2, 0] : [-1, 3.4, 0];
        const n = name === "bang" ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const p: V = [c[0] + i * 1.6 * (n > 1 ? 1 : 0), c[1] + (i % 2) * 0.5, c[2]];
          this.word(name === "boom" ? "BOOM" : name === "crash" ? "CRASH" : i === 2 ? "BANG!" : "Bang", p, ["#ff9100", "#ff1744", "#ffea00"][(i + (name === "crash" ? 1 : 0)) % 3], i === 2 || n === 1 ? 1.7 : 1, i * 0.5);
          this.burst(p, [0xffea00, 0xff6d00, 0xff1744, 0xffffff], 40, 4, 0.09, 5, i * 0.5);
          this.ring(p, 0xffc400, i * 0.5);
        }
        this.shake = 0.5;
        break;
      }
      case "shh":
        this.word("Shhh!", at(leo, 3, 1.2), "#b3e5fc", 0.8);
        this.room.clock.userData.pulse = true;
        break;
      case "siren":
        for (let i = 0; i < 3; i++) this.word("Wee-oo!", [-3.5 + i * 3.4, 3.6 + (i % 2) * 0.5, 0], i % 2 ? "#448aff" : "#ff1744", 0.9, i * 0.55);
        this.floaters(["🚨"], [-3, 2.8, 1.4], 2, 0.4, 0.8);
        break;
      case "sweat":
        this.floaters(["💦"], at(leo, 2, 0.6), 3, 0.2, 0.4);
        this.floaters(["💦"], at(sam, 2, 0.6), 3, 0.2, 0.4);
        break;
      case "rule1":
      case "rule2":
        this.floaters(["⭐", "✨"], [-1.2, 3, -6.5], 14, 3.8, 0.6);
        break;
      case "steam":
        this.floaters(["♨️"], [-5.5, 1.8, -5], 5, 0.25, 0.6);
        break;
      case "tiptoe":
        for (let i = 0; i < 6; i++) this.pop(emojiSprite("👣", 0.55), [0.5 + i * 0.75, 0.3, 0.8 - i * 0.65], 99, i * 0.35);
        this.word("Tip-toe...", [2, 3.2, -1], "#ce93d8", 0.8, 0, 6);
        break;
      case "splash":
        this.word("DUMP!", [4.6, 3.2, -3.2], "#ffab40", 0.8, 1.1);
        this.word("SPLASH!", [6.4, 3.8, -3.4], "#40c4ff", 1.2, 1.6);
        this.burst([6.2, 1.4, -3.9], [0xffffff, 0xff8f00, 0x43a047, 0xffd600, 0x8d6e63], 90, 3, 0.08, 8, 1.4);
        break;
      case "rumble":
        this.addFx((t) => {
          const on = t < 2.6;
          this.bucket.rotation.z = on ? Math.sin(t * 45) * 0.06 * Math.min(1, t) : 0;
          this.shake = on ? Math.max(this.shake, 0.12 * Math.min(1, t)) : this.shake;
        });
        for (let i = 0; i < 3; i++) this.word("Rumble", [4.6 + i * 0.9, 2.2 + i * 0.6, -3.5], "#c6ff00", 0.65, i * 0.5);
        this.word("BOOM!", [6, 3.8, -2.5], "#ff9100", 1.4, 2);
        this.burst([6.2, 1.5, -3.9], [0x76ff03, 0x33691e, 0xffea00], 60, 4, 0.12, 6, 2);
        break;
      case "burp":
        this.word("BUUUUUUURP!", [mx - 1.4, 3.4, mz + 1.5], "#c6ff00", 1.1, 0, 3);
        for (let i = 0; i < 5; i++) this.ring([mx - 0.2, 1.6, mz + 1.4], 0xaeea00, i * 0.3);
        this.shake = 0.35;
        break;
      case "stink":
        this.floaters(["🤢", "💨", "🪰"], [mx, 1.5, mz + 1], 8, 2, 0.55);
        break;
      case "ahh":
        this.word("AHHHHH!", [0.6, 3.5, 1], "#ffffff", 1, 0);
        this.floaters(["❗", "😱"], [1, 2.4, 1.8], 5, 1.5, 0.6);
        break;
      case "grow":
        this.word("⬆ GROW!", [mx - 2.4, 3.6, mz + 1], "#ff5252", 0.8, 0.5);
        this.burst([mx, 0.3, mz + 1], [0x76ff03, 0x558b2f], 40, 3.5, 0.1);
        for (let i = 0; i < 3; i++) this.ring([mx, 2, mz + 0.5], 0x76ff03, i * 0.4);
        this.shake = 0.3;
        break;
      case "shake":
        this.addFx((t) => {
          if (t > 3) return false;
          this.shake = Math.max(this.shake, 0.08);
        });
        break;
      case "gasp":
        this.word("GASP!", [0, 3.6, -1], "#ffea00", 1.6);
        this.floaters(["😱"], [0, 2.2, -1], 9, 7, 0.7);
        break;
      case "bellyring":
        this.ring([3.9, 1.5, -1], 0xffea00, 1, true, 3);
        this.pop(textSprite("⬇ Weak spot!", { color: "#fff176", size: 0.65 }), [3.9, 0.7, -0.6], 99, 1.5);
        break;
      case "attack":
        this.word("ATTACK!", [-1, 3.8, 0], "#ff1744", 1.8, 3.2);
        this.floaters(["🥄", "🥢"], [0, 1.8, -0.5], 14, 7, 0.6);
        break;
      case "yes":
        this.word("YES, CAPTAIN MIA!", [0, 3.7, -0.5], "#ffd600", 1.1, 0.2, 5);
        this.burst([0, 3, -1], [0xffd600, 0xffffff], 50, 4, 0.07);
        break;
      case "munch":
        for (let i = 0; i < 6; i++) {
          this.word("Munch!", at(sam, 2.8 + (i % 2) * 0.5, i % 2 ? 1.2 : -1.2), i % 2 ? "#ffab40" : "#fff59d", 0.55, i < 3 ? i * 0.45 : 4 + i * 0.45, 1.3);
          this.burst(at(sam, 1.55, 0, 0.7), [0xffffff], 8, 1.2, 0.035, 6, i * 0.9);
        }
        break;
      case "shrink":
        this.word("⬇ shrink...", [mx - 2, 2.8, mz + 1.5], "#80d8ff", 0.65, 0.6);
        for (let i = 0; i < 4; i++) this.ring([mx, 1.2, mz + 0.6], 0x80d8ff, i * 0.35, false, 3);
        break;
      case "deflate":
        this.word("Pssssssssshhhhhh—!", [mx - 2.2, 3.4, mz + 1.5], "#ffffff", 0.75, 0, 4);
        this.floaters(["💨"], [mx, 1.5, mz + 1.2], 12, 1.6, 0.9);
        break;
      case "bear":
        this.pop(emojiSprite("🐻", 1), [mx - 1.9, 2.4, mz + 1], 99, 2);
        break;
      case "tree": {
        const tr = P.broccoli(true);
        tr.scale.setScalar(5);
        this.pop(tr, at(leo, 1.5, 1.45, 0.5), 99, 1.2, (o, a) => (o.rotation.z = Math.sin(a * 5) * 0.08));
        this.word("RAWR!", at(leo, 3.8, 1.5, 0.5), "#76ff03", 0.65, 1.8);
        break;
      }
      case "yucky":
        this.floaters(["🤮", "👎", "🥦"], [mx, 2, mz + 1.2], 8, 2.2, 0.65);
        break;
      case "farmer": {
        const f = P.farmer();
        f.scale.setScalar(0.85);
        this.pop(f, [st.mia[0] + 0.2, 3.05, st.mia[1]], 99, 0.8, (o, a) => {
          o.rotation.y = Math.sin(a * 0.8) * 0.35;
          const s = o.getObjectByName("spin");
          if (s) s.rotation.z = a;
        });
        break;
      }
      case "hero":
        this.burst(at(leo, 0.4), [0xffd600, 0xff9100], 60, 2.5, 0.06, -0.5);
        for (let i = 0; i < 4; i++) this.ring(at(leo, 1.4), 0xffd600, i * 0.5);
        ["1", "2", "3"].forEach((n, i) => this.word(n, at(leo, 3, -0.8 + i * 0.8), "#ffd600", 0.9, 4.2 + i * 0.5));
        break;
      case "crunch":
        for (let i = 0; i < 3; i++) {
          this.word("CRUNCH!", [-2.4 + i * 2.4, 3.1 + (i % 2) * 0.6, 0.5], ["#76ff03", "#ffab00", "#ff5252"][i], 0.95, i * 0.55);
          for (const p of [leo, sam]) this.burst(at(p, 1.6, 0, 0.6), [0x43a047, 0x9ccc65], 10, 1.6, 0.045, 6, i * 0.55);
        }
        this.shake = 0.25;
        break;
      case "notes":
        this.floaters(["🎵", "🎶", "👏"], [0, 2.2, -0.8], 20, 7, 0.55);
        break;
      case "hearts":
        this.floaters(["💖", "😋"], at(this.line.who[0] === "sam" ? sam : leo, 2.3), 8, 1, 0.45);
        break;
      case "sparkle":
        this.floaters(["✨"], [0, 1.3, 1.6], 18, 3, 0.45);
        break;
      case "slurp":
        this.word("Slurp!", at(sam, 2.9, 1), "#ffab40", 0.7);
        break;
      case "ant": {
        const a = P.ant();
        a.scale.setScalar(1.1);
        this.pop(a, [mx - 0.55, 0.02, mz + 0.4], 99, 3);
        this.word("as tiny as an ant!", [mx, 1.25, mz], "#ffffff", 0.2, 3.5, 5);
        break;
      }
      case "pop":
        this.word("Zoooooop", [mx - 0.4, 1.3, mz], "#80d8ff", 0.4, 0, 1.3);
        this.word("POP!", [mx, 1.5, mz], "#ff4081", 1.1, 1);
        this.burst([mx, 0.3, mz], [0x76ff03, 0xffea00, 0xff4081, 0x40c4ff], 70, 2.8, 0.05, 5, 1);
        this.ring([mx, 0.3, mz], 0xffffff, 1, false, 3);
        break;
      case "confetti":
        for (let i = 0; i < 4; i++) this.burst([-6 + i * 4, 5.5, -1], [0xff5252, 0xffca28, 0x66bb6a, 0x42a5f5, 0xab47bc], 60, 2.4, 0.13, 1.6, i * 0.25, 5, true);
        break;
      case "hooray":
        this.word("Hooray!", [0, 3.8, 0], "#ffd600", 1.6);
        break;
      case "fireworks":
        for (let i = 0; i < 7; i++) {
          const p: V = [rand(-6, 6), rand(3.6, 5.2), rand(-4, -1)];
          this.burst(p, [[0xff1744, 0xffea00, 0x00e5ff, 0x76ff03][i % 4], 0xffffff], 45, 2.6, 0.06, 2.5, i * 0.6, 1.4);
        }
        break;
      case "energy":
        this.floaters(["⚡", "⚽", "💪"], at(sam, 1.8), 9, 1.3, 0.55);
        this.pop(textSprite("⏰ 10 minutes!", { color: "#fff59d", size: 0.55 }), at(sam, 3.5), 99, 2);
        break;
      case "question":
        this.floaters(["❓"], at(this.line.who[0] === "leo" ? leo : [-6.4, 0, 2], 2.6), 4, 0.8, 0.6);
        break;
      case "bowl": {
        const b = P.bowlOfBroccoli();
        b.scale.setScalar(1.4);
        this.pop(b, at(leo, 2.75, 0.2, 0.3), 99, 0.8, (o, a) => (o.rotation.y = a));
        this.floaters(["✨", "🥦"], at(leo, 2.5), 10, 1.4, 0.45);
        break;
      }
      case "earth": {
        const e = P.earth();
        this.pop(e, [0, 3.9, -2], 99, 0.8, (o, a) => {
          o.position.y = 3.9 + Math.sin(a * 2) * 0.15;
          const b = o.getObjectByName("spinY");
          if (b) b.rotation.y = a * 0.5;
        });
        this.floaters(["💚", "🌱", "🍱"], [0, 2.4, -1.5], 14, 4, 0.5);
        this.word("Clean plates, happy earth!", [0, 2.35, 0], "#b9f6ca", 0.62, 2.5, 99);
        break;
      }
    }
  }

  /* ───────── camera ───────── */
  private shot(): [V, V] {
    const st = this.line.stage;
    const name = this.line.shot ?? "wide";
    const lp = this.kids.leo.root.position, sp = this.kids.sam.root.position;
    const m = st.mpos, ms = Math.max(st.monster, this.monster.size);
    const close = (x: number, z: number, d = 5.4, y = 1.75): [V, V] => [[x * 1.08, y + 1.1, z + d], [x, y, z]];
    // pull back when something floats above the speaker's head
    const tall = this.line.fx?.some((x) => ["dream", "robot", "bowl", "veggies", "energy", "farmer"].includes(x));
    const hero = (x: number, z: number): [V, V] => (tall ? close(x, z, 7.6, 2.55) : close(x, z, 5.8, 2.1));
    switch (name) {
      case "title": return [[Math.sin(this.time * 0.15) * 4, 5.4, 15], [0, 2.2, -2]];
      case "clock": return [[3, 4.2, 1.5], [3.4, 4, -7]];
      case "n1": return close(-6.7, 1.5, 5.6);
      case "n2": return close(-6.1, 2.5, 5.2);
      case "narrators": return close(-6.45, 2, 6);
      case "plates": return [[0, 4.2, 6.4], [0, 1.2, 1.2]];
      case "duo": return [[(lp.x + sp.x) / 2, 3.4, Math.max(lp.z, sp.z) + 7.2], [(lp.x + sp.x) / 2, 1.9, (lp.z + sp.z) / 2]];
      case "leo": return hero(st.leo[0], st.leo[1]);
      case "sam": return hero(st.sam[0], st.sam[1]);
      case "leoClock": return [[-3.6, 2.6, 7.5], [0.8, 2.6, -2]];
      case "miaWide": return [[0, 4, 11], [-1.5, 1.6, 0]];
      case "mia": return hero(st.mia[0], st.mia[1]);
      case "three": return [[-1.5, 3.4, 9.4], [-1.2, 1.7, 1]];
      case "pot": return [[-2.8, 3.8, 2.5], [-5.4, 1.7, -4.6]];
      case "follow": return [[(lp.x + sp.x) / 2 - 1.2, 4.6, (lp.z + sp.z) / 2 + 8], [(lp.x + sp.x) / 2 + 0.4, 1.2, (lp.z + sp.z) / 2 - 0.6]];
      case "bucket": return [[3.6, 4, 4], [5.2, 1.7, -3.4]];
      case "monster": {
        const s = Math.max(ms, 0.75);
        return [[m[0] + 1.1, 2.1 + s * 1.25, m[1] + 2.6 + s * 2.8], [m[0], 0.35 + s * 1.15, m[1]]];
      }
      case "faceoff": return [[-1.5, 4.5, 11.5], [2.6, 1.5, -1]];
      case "tall": return [[-1.5, 3.4, 9.2], [1.6, 2.5, -4]];
      case "miaMonster": return [[-1, 4.2, 10.2], [1.2, 1.9, -2]];
      case "class": return [[0, 5.6, 9.5], [0, 1.4, -1.8]];
      case "board": return [[-1.4, 3.4, 3.5], [-1.2, 2.9, -7]];
      case "tiny": return [[m[0] - 0.3, 1.5, m[1] + 3.6], [m[0] - 0.1, 0.55, m[1]]];
      case "finale": return [[Math.sin(this.time * 0.3) * 3, 5, 12.5], [0, 2.3, -1]];
      default: return [[Math.sin(this.time * 0.12) * 0.8, 5.4, 13.2], [0, 1.9, -1.6]];
    }
  }

  /* ───────── main loop ───────── */
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const raw = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const dt = this.paused ? 0 : raw;
    this.time += dt;
    this.lineAge += dt;
    const t = this.time, line = this.line, st = line.stage;

    for (const fx of [...this.fxList]) {
      fx.t += dt;
      if (fx.f(fx.t, dt) === false) this.fxList.splice(this.fxList.indexOf(fx), 1);
    }

    const all = line.who.includes("all");
    const actFor = (id: Who, group: boolean) =>
      line.acts?.[id] ?? (group ? line.acts?.all : undefined) ?? (line.who.includes(id) && this.speaking ? "talk" : "idle");

    (["leo", "sam", "mia", "n1", "n2"] as const).forEach((n) => {
      const k = this.kids[n];
      const group = n !== "n1" && n !== "n2";
      k.talking = this.speaking && (line.who.includes(n) || (all && group));
      k.act = actFor(n, group);
      if (n === "leo" || n === "sam" || n === "mia") {
        const [x, z, ry] = st[n];
        const d = Math.hypot(x - k.root.position.x, z - k.root.position.z);
        const speed = st.tiptoe ? 1.35 : Math.max(3.2, d * 1.1);
        k.moveTo(x, z, ry, dt, speed);
        if (st.tiptoe && k.walking) k.act = "sneak";
        k.utensil.visible = st.spoons && !k.held?.group.visible;
      }
      k.update(t, dt);
      if (st.tiptoe && k.walking && (n === "leo" || n === "sam")) {
        const s = Math.sin(t * 5 + k.phase);
        k.legs[0].rotation.x = s * 0.6;
        k.legs[1].rotation.x = -s * 0.6;
        k.body.position.y = Math.abs(s) * 0.12;
      }
      if (k.label) k.label.visible = this.showNames;
    });
    for (const k of this.mates) {
      k.talking = this.speaking && all;
      k.act = line.acts?.all ?? "idle";
      k.utensil.visible = st.spoons;
      k.update(t, dt);
    }

    for (const n of ["leo", "sam"] as const) {
      const food = n === "leo" ? st.leoFood : st.samFood;
      const desk = this.lunches[n];
      desk.group.visible = st.lunch === "desk";
      desk.food.visible = food > 0.02;
      desk.food.scale.set(1, damp(desk.food.scale.y, Math.max(food, 0.05), 0.8, dt), 1);
      desk.shine.visible = food <= 0.02;
      desk.shine.children.forEach((c, i) => c.scale.setScalar(0.4 + Math.abs(Math.sin(t * 4 + i))));
      const held = this.kids[n].held!;
      const dumping = line.acts?.[n] === "dump";
      held.group.visible = st.lunch === "held" || (dumping && this.lineAge < 3);
      held.food.visible = !dumping || this.lineAge < 1.5;
      held.group.rotation.x = dumping && this.lineAge > 1.2 ? Math.min(1.9, (this.lineAge - 1.2) * 5) : 0;
      held.group.position.y = dumping ? 1.5 : 0.98;
    }

    const mo = this.monster;
    mo.talking = this.speaking && line.who.includes("monster");
    mo.act = line.acts?.monster ?? "idle";
    mo.root.position.x = damp(mo.root.position.x, st.mpos[0], 2.5, dt);
    mo.root.position.z = damp(mo.root.position.z, st.mpos[1], 2.5, dt);
    // face the audience / kids
    mo.root.rotation.y = -0.3;
    mo.update(t, dt, line.scene === 4 && line.fx?.includes("pop") && this.lineAge < 1 ? 0.14 : st.monster);
    mo.label.visible = this.showNames;
    const inBucket = st.monster > 0 && st.monster < 1.2 && line.scene === 2;
    mo.root.position.y = damp(mo.root.position.y, inBucket ? 0.75 : 0, 4, dt);

    // speaker markers
    const targets = line.who.filter((w) => w !== "all").map((w) => (w === "monster" ? mo.root : this.kids[w].root));
    this.marker.forEach((m, i) => {
      const o = targets[i];
      m.visible = !!o && o.visible && line.kind === "line";
      if (o) {
        const h = o === mo.root ? 3.45 * mo.size + mo.root.position.y : this.showNames ? 3.15 : 2.8;
        m.position.set(o.position.x, h + Math.sin(t * 6) * 0.08, o.position.z);
        m.rotation.y = t * 3;
        m.scale.setScalar(o === mo.root ? Math.max(0.35, mo.size) : 1);
      }
    });

    // lighting mood
    const mood = st.mood;
    const sky = { day: 0xbfe6ff, alarm: 0xffc7c7, spooky: 0x2b1e47, battle: 0x6a4bb0, party: 0xffd9f0 }[mood];
    (this.scene.background as THREE.Color).lerp(new THREE.Color(sky), 0.05);
    this.hemi.intensity = damp(this.hemi.intensity, mood === "spooky" ? 0.4 : mood === "battle" ? 0.8 : 1.05, 3, dt);
    this.sun.intensity = damp(this.sun.intensity, mood === "spooky" ? 0.75 : mood === "battle" ? 1.6 : 2.1, 3, dt);
    this.sun.color.lerp(new THREE.Color(mood === "spooky" ? 0x9fa8ff : 0xfff1d6), 0.05);
    this.scene.environmentIntensity = damp(this.scene.environmentIntensity, mood === "spooky" ? 0.12 : 0.35, 3, dt);
    this.accent.forEach((l, i) => {
      if (mood === "alarm") {
        l.color.set(i ? 0x2962ff : 0xff1744);
        l.intensity = Math.sin(t * 9 + i * Math.PI) > 0 ? 60 : 4;
      } else if (mood === "party") {
        l.color.setHSL((t * 0.25 + i * 0.5) % 1, 1, 0.6);
        l.intensity = 22;
      } else if (mood === "spooky" || mood === "battle") {
        l.color.set(i ? 0x76ff03 : 0x7c4dff);
        l.intensity = i ? 28 : 16;
      } else l.intensity = damp(l.intensity, 0, 5, dt);
    });
    this.room.update(t);

    const [p, look] = this.shot();
    const ck = this.cut ? 1 : 1 - Math.exp(-2.8 * raw);
    this.cut = false;
    this.camPos.lerp(new THREE.Vector3(...p), ck);
    this.camLook.lerp(new THREE.Vector3(...look), ck);
    this.camera.position.copy(this.camPos);
    this.camera.position.x += Math.sin(now / 1700) * 0.05 + Math.sin(now / 23) * this.shake * 0.25;
    this.camera.position.y += Math.cos(now / 29) * this.shake * 0.25;
    this.camera.lookAt(this.camLook);
    this.shake = damp(this.shake, 0, 3.5, raw);
    this.renderer.render(this.scene, this.camera);
  };
}

