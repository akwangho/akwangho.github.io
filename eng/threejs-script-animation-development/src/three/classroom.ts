import * as THREE from "three";
import { canvasTex, cyl, FONT, mat, mesh, rand, rbox, sphere } from "./util";

export function buildClassroom(scene: THREE.Scene) {
  const room = new THREE.Group();
  scene.add(room);

  const wood = canvasTex(1024, 1024, (g) => {
    for (let i = 0; i < 16; i++) {
      for (let y = -((i * 137) % 300); y < 1024; y += 340) {
        g.fillStyle = `hsl(${30 + rand(-3, 3)},${50 + rand(-6, 6)}%,${62 + rand(-6, 5)}%)`;
        g.fillRect(i * 64, y, 63, 338);
        g.strokeStyle = "rgba(120,70,20,.13)";
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          const x = i * 64 + rand(5, 58);
          g.moveTo(x, y);
          g.bezierCurveTo(x + rand(-9, 9), y + 100, x + rand(-9, 9), y + 220, x, y + 338);
          g.stroke();
        }
      }
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(3, 3);
  const floor = mesh(new THREE.PlaneGeometry(22, 24), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.42 }), 0, 0, 5, room);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;

  const wall = mat(0xfff0cf, 0.95), lower = mat(0x8fd3c1, 0.8), trim = mat(0xffffff, 0.6);
  mesh(rbox(22, 8, 0.4), wall, 0, 4, -7.4, room);
  mesh(rbox(22, 1.2, 0.1), lower, 0, 0.6, -7.17, room);
  mesh(rbox(22, 0.12, 0.16), trim, 0, 1.22, -7.15, room);
  for (const s of [-1, 1]) {
    mesh(rbox(0.4, 8, 24), wall, s * 10.4, 4, 4.6, room);
    mesh(rbox(0.1, 1.2, 24), lower, s * 10.17, 0.6, 4.6, room);
    mesh(rbox(0.16, 0.12, 24), trim, s * 10.15, 1.22, 4.6, room);
  }

  // windows with a sunny sky (left wall)
  const sky = canvasTex(512, 384, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 384);
    gr.addColorStop(0, "#4fb3ff");
    gr.addColorStop(1, "#d6f3ff");
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = "#ffe14d";
    g.beginPath();
    g.arc(410, 80, 45, 0, 7);
    g.fill();
    g.fillStyle = "#fff";
    for (const [x, y] of [[110, 90], [270, 150]]) for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(x + i * 28, y + (i % 2) * -18, 30, 0, 7);
      g.fill();
    }
    g.fillStyle = "#6cc24a";
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.arc(i * 75, 390, rand(60, 100), 0, 7);
      g.fill();
    }
  });
  for (const z of [-3.8, 0.4, 4.6]) {
    const w = mesh(new THREE.PlaneGeometry(3.2, 2.6), new THREE.MeshBasicMaterial({ map: sky }), -10.18, 3.6, z, room);
    w.rotation.y = Math.PI / 2;
    for (const dz of [-1.65, 0, 1.65]) mesh(rbox(0.14, 2.75, 0.1), trim, -10.14, 3.6, z + dz, room);
    for (const dy of [-1.35, 0, 1.35]) mesh(rbox(0.14, 0.1, 3.4), trim, -10.14, 3.6 + dy, z, room);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) mesh(cyl(0.14, 0.18, 3, 12), 0xff8a65, -10.0, 3.55, z + s * (1.7 + i * 0.17), room);
  }

  // door
  mesh(rbox(0.12, 4.4, 2.2), 0xa9714b, 10.15, 2.2, 1.5, room);
  mesh(rbox(0.14, 1.2, 1.2), mat(0xb3e5fc, 0.1, 0.3), 10.14, 3.4, 1.5, room);
  mesh(sphere(0.1), mat(0xffc400, 0.2, 0.9), 10.02, 2, 0.75, room);

  // whiteboard
  const boardCanvas = document.createElement("canvas");
  boardCanvas.width = 1400;
  boardCanvas.height = 560;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 8;
  const drawBoard = (mode: number) => {
    const g = boardCanvas.getContext("2d")!;
    g.fillStyle = "#fbfdff";
    g.fillRect(0, 0, 1400, 560);
    g.textAlign = "center";
    const text = (s: string, y: number, size: number, color: string) => {
      g.font = `700 ${size}px ${FONT}`;
      g.fillStyle = color;
      g.fillText(s, 700, y, 1300);
    };
    if (mode === 0) {
      text("Class 503", 150, 130, "#1565c0");
      text("Tuesday ☀️  12:30", 300, 80, "#ef6c00");
      text("Lunch Time 🍱", 440, 90, "#2e7d32");
    } else if (mode === 1) {
      text("📌 Class Rule", 130, 100, "#c62828");
      text("Finish your food and", 300, 90, "#1a237e");
      text("never waste a single bite!", 420, 90, "#1a237e");
    } else {
      text("⭐ The Golden Rule of Lunchtime ⭐", 130, 72, "#e65100");
      text("Take what you need,", 300, 110, "#2e7d32");
      text("and eat what you take!", 450, 110, "#1565c0");
    }
    boardTex.needsUpdate = true;
  };
  drawBoard(0);
  mesh(rbox(7.4, 3.1, 0.14), mat(0xb0bec5, 0.3, 0.7), -1.2, 3.25, -7.14, room);
  mesh(new THREE.PlaneGeometry(7.1, 2.84), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.3 }), -1.2, 3.25, -7.06, room);
  mesh(rbox(5, 0.08, 0.25), mat(0xb0bec5, 0.3, 0.7), -1.2, 1.7, -7.0, room);
  [0xe53935, 0x1e88e5, 0x212121].forEach((c, i) => mesh(cyl(0.04, 0.04, 0.35), c, -2 + i * 0.5, 1.78, -6.95, room).rotation.z = Math.PI / 2);

  // clock
  const clock = new THREE.Group();
  clock.position.set(3.9, 4.6, -7.1);
  const face = canvasTex(512, 512, (g) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = "#222";
    g.font = `700 52px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillText(String(i), 256 + Math.sin(a) * 200, 256 - Math.cos(a) * 200);
    }
  });
  mesh(new THREE.CircleGeometry(0.8, 48), new THREE.MeshStandardMaterial({ map: face }), 0, 0, 0.05, clock);
  mesh(new THREE.TorusGeometry(0.83, 0.09, 12, 48), 0xe53935, 0, 0, 0.05, clock);
  const hand = (len: number, w: number, color: number, z: number) => {
    const p = new THREE.Group();
    mesh(rbox(w, len, 0.02, 0.01), color, 0, len / 2 - 0.08, 0, p);
    p.position.z = z;
    clock.add(p);
    return p;
  };
  const hour = hand(0.45, 0.07, 0x222222, 0.09);
  const minute = hand(0.65, 0.05, 0x222222, 0.11);
  const second = hand(0.68, 0.02, 0xe53935, 0.13);
  hour.rotation.z = -(0.5 / 12) * Math.PI * 2;
  minute.rotation.z = -Math.PI;
  room.add(clock);

  // bulletin board with kids' drawings
  mesh(rbox(3.4, 2.4, 0.12), 0xc9955c, 7.2, 3.4, -7.14, room);
  const icons = ["🥦", "🥕", "🌽", "🍚", "🌍", "🍱"];
  icons.forEach((ic, i) => {
    const t = canvasTex(160, 160, (g) => {
      g.fillStyle = ["#fff59d", "#b3e5fc", "#f8bbd0", "#dcedc8", "#e1bee7", "#ffe0b2"][i];
      g.fillRect(0, 0, 160, 160);
      g.font = "96px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(ic, 80, 86);
    });
    const p = mesh(new THREE.PlaneGeometry(0.88, 0.88), new THREE.MeshStandardMaterial({ map: t }), 6.2 + (i % 3) * 1, 3.9 - Math.floor(i / 3) * 1.05, -7.06, room);
    p.rotation.z = rand(-0.08, 0.08);
  });

  // bunting
  const colors = [0xff5252, 0xffca28, 0x66bb6a, 0x42a5f5, 0xab47bc];
  for (let i = 0; i < 34; i++) {
    const x = -9.6 + i * 0.58;
    const y = 6.3 - Math.abs(Math.sin((i / 34) * Math.PI * 3)) * 0.45;
    const flag = mesh(new THREE.ConeGeometry(0.23, 0.5, 3), colors[i % 5], x, y, -7.1, room);
    flag.rotation.x = Math.PI;
    flag.scale.z = 0.15;
  }

  // bookshelf + plants
  mesh(rbox(3, 1.4, 0.7), 0xbf8a5a, -7.9, 0.7, -6.75, room);
  for (let i = 0; i < 16; i++) mesh(rbox(0.13, rand(0.45, 0.65), 0.45), colors[i % 5], -9.15 + i * 0.165, 1.68, -6.75, room);
  const plant = (x: number, z: number, s: number) => {
    const p = new THREE.Group();
    mesh(cyl(0.3, 0.22, 0.45), 0xd8724a, 0, 0.22, 0, p);
    for (let i = 0; i < 14; i++) {
      const l = mesh(sphere(0.2, 10), i % 2 ? 0x43a047 : 0x66bb6a, rand(-0.25, 0.25), rand(0.55, 1.1), rand(-0.25, 0.25), p);
      l.scale.set(0.7, 1.2, 0.4);
      l.rotation.set(rand(-1, 1), rand(0, 3), rand(-1, 1));
    }
    p.position.set(x, 0, z);
    p.scale.setScalar(s);
    room.add(p);
  };
  plant(-6.8, -6.75, 0.8);
  plant(9.2, -6.2, 1.5);
  plant(-9.3, 2.5, 1.4);

  const update = (t: number) => {
    second.rotation.z = -(Math.floor(t) / 60) * Math.PI * 2;
    clock.scale.setScalar(clock.userData.pulse ? 1 + Math.abs(Math.sin(t * 6)) * 0.18 : 1);
  };
  return { drawBoard, clock, update };
}
