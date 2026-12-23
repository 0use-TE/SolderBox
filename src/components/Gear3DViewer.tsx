import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GearModelType } from "../types";

interface Props {
  modelType: GearModelType;
  dark: boolean;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#c4c9d0";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 175 + Math.floor(Math.random() * 50);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createOledTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#050a12";
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = "#1e3a5f";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 56px Consolas, monospace";
  ctx.textAlign = "center";
  ctx.fillText("185°C", 128, 72);
  ctx.fillStyle = "#7dd3fc";
  ctx.font = "20px Consolas, monospace";
  ctx.fillText("SET 185   RUN", 128, 108);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMultimeterLcdTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#b8c8b4";
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = "#5c6b58";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = "#141d13";
  ctx.font = "bold 62px Consolas, monospace";
  ctx.textAlign = "right";
  ctx.fillText("5.07", 204, 86);
  ctx.font = "bold 22px Consolas, monospace";
  ctx.textAlign = "left";
  ctx.fillText("AUTO DC", 16, 36);
  ctx.fillText("V", 214, 86);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCopperMeshTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#7c3b1e";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#e8925a";
  ctx.lineWidth = 3;
  for (let i = -128; i < 256; i += 10) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLabelTexture(bg: string, fg: string, line1: string, line2: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = fg;
  ctx.font = "bold 36px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(line1, 128, 56);
  ctx.font = "22px Consolas, monospace";
  ctx.fillText(line2, 128, 96);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMatTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0e7490";
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 2;
  for (let x = 32; x < 480; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 120);
    ctx.lineTo(x, 340);
    ctx.stroke();
  }
  for (let y = 120; y <= 340; y += 24) {
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(480, y);
    ctx.stroke();
  }
  // Bottom ruler ticks
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "14px Consolas, monospace";
  for (let i = 0; i <= 15; i++) {
    const x = 36 + i * 29;
    ctx.fillRect(x, 352, 2, 12);
    if (i % 5 === 0) ctx.fillText(String(i * 2), x - 4, 376);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildGearMesh(
  type: GearModelType,
  brushedTex: THREE.CanvasTexture,
  disposables: THREE.Texture[]
): THREE.Group {
  const group = new THREE.Group();

  const brushedAlum = new THREE.MeshStandardMaterial({
    color: 0xe6eaf0,
    map: brushedTex,
    roughnessMap: brushedTex,
    metalness: 0.9,
    roughness: 0.26,
    envMapIntensity: 1.4,
  });

  const chromeSteel = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 1.55,
  });

  const darkAnodized = new THREE.MeshStandardMaterial({
    color: 0x2b3038,
    metalness: 0.68,
    roughness: 0.36,
    envMapIntensity: 1.15,
  });

  const matteGrip = new THREE.MeshStandardMaterial({
    color: 0x1d2128,
    metalness: 0.1,
    roughness: 0.72,
  });

  const accentBlue = new THREE.MeshStandardMaterial({
    color: 0x0078d4,
    metalness: 0.28,
    roughness: 0.34,
  });

  const accentOrange = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    metalness: 0.18,
    roughness: 0.38,
  });

  const clearPoly = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.36,
    roughness: 0.1,
    metalness: 0.05,
    transmission: 0.42,
    ior: 1.45,
  });

  if (type === "hotplate") {
    const body = new THREE.Mesh(new RoundedBoxGeometry(2.75, 0.78, 2.75, 4, 0.09), darkAnodized);
    body.position.y = -0.14;
    group.add(body);

    const bezel = new THREE.Mesh(new RoundedBoxGeometry(2.84, 0.14, 2.84, 3, 0.05), matteGrip);
    bezel.position.y = 0.25;
    group.add(bezel);

    const plate = new THREE.Mesh(new RoundedBoxGeometry(2.34, 0.16, 2.34, 3, 0.03), brushedAlum);
    plate.position.y = 0.37;
    group.add(plate);

    for (const sx of [-1.02, 1.02]) {
      for (const sz of [-1.02, 1.02]) {
        const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), chromeSteel);
        screw.position.set(sx, 0.455, sz);
        group.add(screw);
      }
    }

    const oledTex = createOledTexture();
    disposables.push(oledTex);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.44),
      new THREE.MeshBasicMaterial({ map: oledTex })
    );
    screen.position.set(-0.38, -0.14, 1.38);
    group.add(screen);

    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 20), chromeSteel);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0.38 + i * 0.27, -0.14, 1.37);
      group.add(ring);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 20), accentBlue);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(0.38 + i * 0.27, -0.14, 1.385);
      group.add(cap);
    }

    for (const side of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.07), matteGrip);
        slot.position.set(side * 1.37, -0.15, i * 0.22);
        group.add(slot);
      }
    }

    for (const sx of [-1.05, 1.05]) {
      for (const sz of [-1.05, 1.05]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 18), matteGrip);
        foot.position.set(sx, -0.58, sz);
        group.add(foot);
      }
    }
    group.rotation.set(0.22, -0.5, 0);
  } else if (type === "iron") {
    const pts = [
      new THREE.Vector2(0.01, -1.75),
      new THREE.Vector2(0.14, -1.75),
      new THREE.Vector2(0.21, -1.6),
      new THREE.Vector2(0.22, -0.55),
      new THREE.Vector2(0.26, -0.45),
      new THREE.Vector2(0.26, 0.05),
      new THREE.Vector2(0.18, 0.18),
      new THREE.Vector2(0.01, 0.18),
    ];
    const handleGeo = new THREE.LatheGeometry(pts, 36);
    handleGeo.rotateZ(-Math.PI / 2);
    group.add(new THREE.Mesh(handleGeo, matteGrip));

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.232, 0.232, 0.72, 32), accentBlue);
    sleeve.rotation.z = Math.PI / 2;
    sleeve.position.x = -0.25;
    group.add(sleeve);

    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.016, 10, 32), darkAnodized);
      rib.rotation.y = Math.PI / 2;
      rib.position.x = -0.5 + i * 0.17;
      group.add(rib);
    }

    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.22, 16), chromeSteel);
    nut.rotation.z = Math.PI / 2;
    nut.position.x = 0.24;
    group.add(nut);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 1.15, 28), brushedAlum);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.x = 0.92;
    group.add(barrel);

    const heatRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.102, 0.102, 0.12, 24),
      new THREE.MeshStandardMaterial({ color: 0xb48a5a, metalness: 0.9, roughness: 0.22 })
    );
    heatRing.rotation.z = Math.PI / 2;
    heatRing.position.x = 1.48;
    group.add(heatRing);

    const tipPts = [
      new THREE.Vector2(0.005, 0.52),
      new THREE.Vector2(0.02, 0.48),
      new THREE.Vector2(0.088, 0.12),
      new THREE.Vector2(0.092, 0),
      new THREE.Vector2(0.01, 0),
    ];
    const tipGeo = new THREE.LatheGeometry(tipPts, 28);
    tipGeo.rotateZ(-Math.PI / 2);
    const tip = new THREE.Mesh(tipGeo, chromeSteel);
    tip.position.x = 1.52;
    group.add(tip);

    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.35, 16), darkAnodized);
    boot.rotation.z = Math.PI / 2;
    boot.position.x = -1.9;
    group.add(boot);

    group.rotation.set(0.24, -0.35, 0.28);
  } else if (type === "paste" || type === "flux") {
    const syr = new THREE.Group();
    const isPaste = type === "paste";
    const accent = isPaste ? accentOrange : accentBlue;

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 2.05, 36), clearPoly);
    syr.add(barrel);

    // Printed wrap label
    const lblTex = createLabelTexture(
      isPaste ? "#f8fafc" : "#fef3c7",
      isPaste ? "#0f172a" : "#78350f",
      isPaste ? "138°C" : "OT336",
      isPaste ? "Sn42Bi58 16g" : "BGA FLUX 10g"
    );
    disposables.push(lblTex);
    const labelBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.345, 0.345, 0.72, 36, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.45 })
    );
    labelBand.position.y = -0.15;
    syr.add(labelBand);

    const fillMat = new THREE.MeshStandardMaterial({
      color: isPaste ? 0x9ca3af : 0xf59e0b,
      metalness: isPaste ? 0.72 : 0.08,
      roughness: isPaste ? 0.35 : 0.2,
    });
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 1.55, 28), fillMat);
    fill.position.y = -0.18;
    syr.add(fill);

    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.18, 24), matteGrip);
    piston.position.y = 0.68;
    syr.add(piston);

    const flange = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.1, 0.56, 2, 0.04), darkAnodized);
    flange.position.y = 1.05;
    syr.add(flange);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 20), accent);
    rod.position.y = 1.25;
    syr.add(rod);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 24), accent);
    cap.position.y = 1.78;
    syr.add(cap);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 0.32, 20), accent);
    hub.position.y = -1.18;
    syr.add(hub);
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.7, 16), chromeSteel);
    needle.position.y = -1.65;
    syr.add(needle);

    syr.rotation.set(0.22, 0.3, -0.52);
    group.add(syr);
  } else if (type === "solder") {
    const spool = new THREE.Group();
    const topDisk = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.08, 44), accentBlue);
    topDisk.position.y = 0.68;
    spool.add(topDisk);

    // Circular printed spool label on top flange
    const lblTex = createLabelTexture("#e0f2fe", "#0c4a6e", "0.8mm", "Sn99.3 Cu0.7");
    disposables.push(lblTex);
    const lblDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.82, 0.01, 36),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.5 })
    );
    lblDisk.position.y = 0.725;
    spool.add(lblDisk);

    const botDisk = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.08, 44), accentBlue);
    botDisk.position.y = -0.68;
    spool.add(botDisk);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.38, 28), darkAnodized);
    spool.add(core);

    for (let i = 0; i < 24; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.03, 12, 56), chromeSteel);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.59 + i * 0.051;
      spool.add(ring);
    }

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.96, 0.1, 0),
      new THREE.Vector3(1.35, 0.25, 0.35),
      new THREE.Vector3(1.65, 0.52, 0.52),
    ]);
    spool.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.025, 8, false), chromeSteel));

    spool.rotation.set(0.32, 0.35, 0.22);
    group.add(spool);
  } else if (type === "multimeter") {
    const holster = new THREE.Mesh(new RoundedBoxGeometry(1.6, 2.55, 0.58, 4, 0.1), accentOrange);
    group.add(holster);

    const body = new THREE.Mesh(new RoundedBoxGeometry(1.4, 2.38, 0.54, 4, 0.06), darkAnodized);
    body.position.z = 0.04;
    group.add(body);

    const lcdTex = createMultimeterLcdTexture();
    disposables.push(lcdTex);
    const lcd = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 0.56),
      new THREE.MeshBasicMaterial({ map: lcdTex })
    );
    lcd.position.set(0, 0.68, 0.315);
    group.add(lcd);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.1, 36), matteGrip);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, -0.08, 0.31);
    group.add(dial);

    const pointer = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.72, 0.12, 2, 0.02), accentOrange);
    pointer.position.set(0, -0.08, 0.36);
    pointer.rotation.z = 0.55;
    group.add(pointer);

    const jackColors = [0xdc2626, 0x111827, 0xdc2626];
    for (let i = 0; i < 3; i++) {
      const jack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20),
        new THREE.MeshStandardMaterial({ color: jackColors[i], roughness: 0.4 })
      );
      jack.rotation.x = Math.PI / 2;
      jack.position.set(-0.38 + i * 0.38, -0.86, 0.31);
      group.add(jack);
    }

    // Red & Black Probes alongside
    for (const [idx, col] of [[0, 0xdc2626], [1, 0x1f2937]] as const) {
      const probe = new THREE.Group();
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.09, 1.35, 20),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })
      );
      probe.add(grip);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.55, 12), chromeSteel);
      pin.position.y = 0.92;
      probe.add(pin);
      probe.position.set(1.12 + idx * 0.28, -0.25, 0.08);
      probe.rotation.z = -0.08;
      group.add(probe);
    }

    group.rotation.set(-0.28, 0.32, 0.06);
  } else if (type === "brasswool") {
    // Hakko 599B style domed gunmetal holder
    const domePts = [
      new THREE.Vector2(0.01, -0.55),
      new THREE.Vector2(1.02, -0.55),
      new THREE.Vector2(1.18, -0.35),
      new THREE.Vector2(1.22, 0.0),
      new THREE.Vector2(1.06, 0.36),
      new THREE.Vector2(0.76, 0.52),
      new THREE.Vector2(0.72, 0.48),
      new THREE.Vector2(0.98, 0.3),
      new THREE.Vector2(1.08, -0.05),
      new THREE.Vector2(0.95, -0.45),
      new THREE.Vector2(0.01, -0.45),
    ];
    group.add(new THREE.Mesh(new THREE.LatheGeometry(domePts, 48), darkAnodized));

    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.08, 0.14, 48), brushedAlum);
    baseRing.position.y = -0.56;
    group.add(baseRing);

    // Matte pitch-dark interior shadow backing (no glossy sphere!)
    const cavity = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.92, 0.52, 32),
      new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.98, metalness: 0.0 })
    );
    cavity.position.y = -0.14;
    group.add(cavity);

    // Build a single flat, twisted metallic brass ribbon shaving geometry
    const ribbonPos: number[] = [];
    const ribbonIdx: number[] = [];
    const segs = 14;
    const ribbonHalfW = 0.015;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const theta = u * Math.PI * 2.4;
      const rad = 0.075 + Math.sin(u * Math.PI * 3) * 0.015;
      const cx = Math.cos(theta) * rad;
      const cz = Math.sin(theta) * rad;
      const cy = (u - 0.5) * 0.12;

      // Twist normal along ribbon so metallic speculars catch light like real brass turnings
      const twist = theta * 1.5;
      const nx = Math.cos(theta) * Math.cos(twist) * ribbonHalfW;
      const ny = Math.sin(twist) * ribbonHalfW;
      const nz = Math.sin(theta) * Math.cos(twist) * ribbonHalfW;

      ribbonPos.push(cx - nx, cy - ny, cz - nz, cx + nx, cy + ny, cz + nz);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = (i + 1) * 2;
      ribbonIdx.push(a, b, b + 1, a, b + 1, a + 1);
    }
    const shavingGeo = new THREE.BufferGeometry();
    shavingGeo.setAttribute("position", new THREE.Float32BufferAttribute(ribbonPos, 3));
    shavingGeo.setIndex(ribbonIdx);
    shavingGeo.computeVertexNormals();

    const shavingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.92,
      roughness: 0.28,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide,
    });

    // Pack 520 instanced flat brass curls into the opening
    const count = 520;
    const inst = new THREE.InstancedMesh(shavingGeo, shavingMat, count);
    const dummy = new THREE.Object3D();
    const palette = [
      new THREE.Color(0xdca832),
      new THREE.Color(0xc89222),
      new THREE.Color(0xebd068),
      new THREE.Color(0x9a6d16),
      new THREE.Color(0xb8821d),
    ];

    // Deterministic LCG PRNG
    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const layer = rand(); // 0 = deeper inside, 1 = top surface
      const rMax = 0.68 - Math.pow(layer, 2) * 0.14;
      const r = Math.sqrt(rand()) * rMax;
      const angle = rand() * Math.PI * 2;
      const domeLift = Math.sqrt(Math.max(0, 1 - (r / 0.72) ** 2)) * 0.22;
      const y = 0.04 + layer * 0.28 + domeLift * (0.4 + 0.6 * layer);

      dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      dummy.rotation.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
      const s = 0.72 + rand() * 0.65;
      dummy.scale.set(s, s * (0.8 + rand() * 0.5), s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      // Deeper layers darker for natural ambient occlusion
      const col = palette[Math.floor(rand() * palette.length)].clone();
      col.multiplyScalar(0.45 + 0.55 * layer);
      inst.setColorAt(i, col);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);

    group.rotation.set(0.32, 0.2, 0);
  } else if (type === "wick") {
    const copperTex = createCopperMeshTexture();
    disposables.push(copperTex);
    const copperMat = new THREE.MeshStandardMaterial({
      map: copperTex,
      bumpMap: copperTex,
      bumpScale: 0.03,
      metalness: 0.88,
      roughness: 0.3,
      envMapIntensity: 1.4,
    });
    const disk1 = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.08, 40), accentBlue);
    disk1.position.y = 0.24;
    group.add(disk1);
    const lblTex = createLabelTexture("#ffffff", "#0067c0", "WICK", "2.0mm · 1.5m");
    disposables.push(lblTex);
    const lbl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.76, 0.01, 36),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.5 })
    );
    lbl.position.y = 0.285;
    group.add(lbl);

    const disk2 = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.08, 40), accentBlue);
    disk2.position.y = -0.24;
    group.add(disk2);

    group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.38, 40), copperMat));

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.24), copperMat);
    tail.position.set(1.12, 0.05, 0.16);
    tail.rotation.y = -0.3;
    group.add(tail);

    group.rotation.set(0.45, 0.25, 0.2);
  } else if (type === "logic") {
    const caseMesh = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.44, 1.18, 4, 0.07), darkAnodized);
    group.add(caseMesh);

    const lblTex = createLabelTexture("#1f242c", "#38bdf8", "LOGIC 8CH", "24MHz · USB-C");
    disposables.push(lblTex);
    const topPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 0.92),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.4, metalness: 0.3 })
    );
    topPlate.rotation.x = -Math.PI / 2;
    topPlate.position.y = 0.225;
    group.add(topPlate);

    const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.76), matteGrip);
    hdr.position.set(0.94, 0, 0);
    group.add(hdr);

    const wireColors = [0xef4444, 0xf97316, 0xeab308, 0x22c55e, 0x06b6d4, 0x3b82f6, 0x8b5cf6, 0x94a3b8];
    for (let i = 0; i < 8; i++) {
      const z = -0.31 + i * 0.088;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.02, 0, z),
        new THREE.Vector3(1.5, 0.15 + (i % 2) * 0.08, z * 1.25),
        new THREE.Vector3(1.92, -0.08, z * 1.45),
      ]);
      group.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 14, 0.025, 8, false),
          new THREE.MeshStandardMaterial({ color: wireColors[i], roughness: 0.42 })
        )
      );
    }

    const usb = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.14, 0.36, 2, 0.03), chromeSteel);
    usb.position.set(-0.94, 0, 0);
    group.add(usb);

    group.rotation.set(0.38, -0.48, 0.08);
  } else if (type === "mat") {
    const matTex = createMatTexture();
    disposables.push(matTex);
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(2.95, 0.1, 2.05, 3, 0.03),
      new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.65, metalness: 0.05 })
    );
    group.add(base);

    const trayMat = new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.6, metalness: 0.05 });
    for (let i = -3; i <= 3; i++) {
      const bin = new THREE.Mesh(new RoundedBoxGeometry(0.35, 0.15, 0.34, 2, 0.02), trayMat);
      bin.position.set(i * 0.39, 0.04, -0.78);
      group.add(bin);
    }
    group.rotation.set(0.55, -0.4, 0.08);
  } else if (type === "hotair") {
    const pts = [
      new THREE.Vector2(0.01, -1.6),
      new THREE.Vector2(0.18, -1.6),
      new THREE.Vector2(0.26, -1.4),
      new THREE.Vector2(0.28, -0.2),
      new THREE.Vector2(0.31, 0.1),
      new THREE.Vector2(0.24, 0.3),
      new THREE.Vector2(0.01, 0.3),
    ];
    const hGeo = new THREE.LatheGeometry(pts, 36);
    hGeo.rotateZ(-Math.PI / 2);
    group.add(new THREE.Mesh(hGeo, matteGrip));

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.25, 0.32, 32), accentBlue);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = 0.42;
    group.add(collar);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.95, 32), brushedAlum);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.x = 1.05;
    group.add(nozzle);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.38, 28), chromeSteel);
    tip.rotation.z = Math.PI / 2;
    tip.position.x = 1.68;
    group.add(tip);

    group.rotation.set(0.24, -0.4, 0.22);
  } else {
    // Precision Pair of ESD Stainless Tweezers: ESD-11 (straight needle) + ESD-15 (curved eagle-beak)
    const buildArmSegment = (
      sign: -1 | 1,
      curved: boolean,
      tStart: number,
      tEnd: number,
      steps: number
    ) => {
      const positions: number[] = [];
      const indices: number[] = [];

      const sampleAt = (t: number) => {
        // Length from heel (-1.65) to needle tip (+1.65)
        let x = -1.65 + t * 3.3;
        // Sideways bend for ESD-15 curved tweezers near the tip
        let zCenter = 0;
        if (curved && t > 0.76) {
          const u = (t - 0.76) / 0.24;
          const angle = u * 0.75; // ~43° curve
          const arcLen = u * 0.79;
          x = -1.65 + 0.76 * 3.3 + Math.sin(angle) * 0.79 * (1 / 0.75) * 0.85;
          zCenter = (1 - Math.cos(angle)) * 0.82;
          void arcLen;
        }

        // Blade width (along Z): wide at grip, tapering smoothly to a razor needle tip
        let halfW: number;
        if (t < 0.12) {
          halfW = 0.095 + (t / 0.12) * 0.025;
        } else if (t < 0.42) {
          halfW = 0.12;
        } else {
          const u = (t - 0.42) / 0.58;
          halfW = 0.12 * Math.pow(1 - u, 1.55) + 0.003;
        }

        // Separation from centerline (along Y): welded at heel, bows open, meets at needle tip
        const arch = Math.sin(Math.pow(t, 0.82) * Math.PI);
        const yInner = sign * (0.006 + arch * 0.095);

        // Steel strip thickness: 0.036 at handle -> 0.006 at needle tip
        const thick = 0.036 * (1 - 0.84 * Math.pow(t, 1.35));
        const yOuter = yInner + sign * thick;

        return { x, zCenter, halfW, yInner, yOuter };
      };

      // 4-corner cross section per slice: [inner-L, inner-R, outer-R, outer-L]
      for (let i = 0; i <= steps; i++) {
        const t = tStart + (tEnd - tStart) * (i / steps);
        const { x, zCenter, halfW, yInner, yOuter } = sampleAt(t);
        const zL = zCenter - halfW;
        const zR = zCenter + halfW;

        if (sign > 0) {
          positions.push(
            x, yInner, zL,
            x, yInner, zR,
            x, yOuter, zR,
            x, yOuter, zL
          );
        } else {
          positions.push(
            x, yInner, zR,
            x, yInner, zL,
            x, yOuter, zL,
            x, yOuter, zR
          );
        }
      }

      for (let i = 0; i < steps; i++) {
        const a = i * 4;
        const b = (i + 1) * 4;
        for (let k = 0; k < 4; k++) {
          const kn = (k + 1) % 4;
          indices.push(a + k, b + k, b + kn);
          indices.push(a + k, b + kn, a + kn);
        }
      }

      // Cap start & end
      const last = steps * 4;
      indices.push(0, 2, 1, 0, 3, 2);
      indices.push(last, last + 1, last + 2, last, last + 2, last + 3);

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    const buildOneTweezer = (curved: boolean, zOffset: number) => {
      const tw = new THREE.Group();
      for (const sign of [-1, 1] as const) {
        // Matte black ESD-coated body (0% -> 74%)
        tw.add(new THREE.Mesh(buildArmSegment(sign, curved, 0, 0.74, 24), darkAnodized));
        // Bare polished stainless needle tip (74% -> 100%)
        tw.add(new THREE.Mesh(buildArmSegment(sign, curved, 0.74, 1.0, 16), chromeSteel));
      }

      // Smooth welded heel cap
      const heel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.19, 16),
        darkAnodized
      );
      heel.rotation.x = Math.PI / 2;
      heel.position.set(-1.65, 0, 0);
      tw.add(heel);

      tw.position.z = zOffset;
      return tw;
    };

    group.add(buildOneTweezer(false, -0.34));
    group.add(buildOneTweezer(true, 0.28));
    group.rotation.set(0.48, -0.42, 0.18);
  }

  return group;
}

export default function Gear3DViewer({ modelType, dark }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const width = el.clientWidth || 420;
    const height = el.clientHeight || 300;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = dark ? 1.2 : 1.12;
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(4, 7, 5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(dark ? 0x7dd3fc : 0xffffff, 0.7);
    fillLight.position.set(-5, 3, -3);
    scene.add(fillLight);

    const disposables: THREE.Texture[] = [];
    const brushedTex = createBrushedMetalTexture();
    disposables.push(brushedTex);

    const mesh = buildGearMesh(modelType, brushedTex, disposables);

    // Auto-center & auto-fit camera cleanly to bounding box
    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    mesh.position.sub(center);
    scene.add(mesh);

    const maxDim = Math.max(size.x, size.y, size.z, 1.6);
    const dist = maxDim * 1.65;
    camera.position.set(0, dist * 0.28, dist);

    const grid = new THREE.GridHelper(
      6,
      12,
      dark ? 0x4b5563 : 0xcbd5e1,
      dark ? 0x333945 : 0xe2e8f0
    );
    grid.position.y = -size.y * 0.58 - 0.12;
    scene.add(grid);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = maxDim * 0.85;
    controls.maxDistance = maxDim * 3.2;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.3;

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      disposables.forEach((t) => t.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [modelType, dark]);

  return (
    <div
      ref={containerRef}
      style={{
        background: dark
          ? "radial-gradient(circle at 50% 42%, #333842 0%, #23262d 70%, #1c1e24 100%)"
          : "radial-gradient(circle at 50% 42%, #ffffff 0%, #f1f5f9 72%, #e2e8f0 100%)",
      }}
      className="w-full h-full min-h-[280px] cursor-grab active:cursor-grabbing"
    />
  );
}
