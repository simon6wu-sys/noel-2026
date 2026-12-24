// Round 4 · 两个不同的圣诞物件（形态 / 材质 / 镜头 / 动效 / 交互各不相同）
// globe  玻璃雪景球 · 容器态 + 摇动落雪
// felt   毛毡定格   · 手作容器态 + 定格抽帧挤压
// 02 纸艺灯箱 / 03 发条黄铜已按用户决定移除并归档到 out/archive/r4-paper-clock-2026-12-24/。
// 独立引擎：不引用 tree-engine.js，不参与 out/christmas-tree.html 构建。
import * as THREE from './three.module.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeOutBack = (t) => {
  t = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeInOutCubic = (t) => {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* 程序化贴图                                                           */
/* ------------------------------------------------------------------ */

function canvasTex(w, h, draw, { srgb = true, repeat = 0 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
  }
  t.needsUpdate = true;
  return t;
}

let _dot;
function dotTex() {
  if (_dot) return _dot;
  _dot = canvasTex(64, 64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  return _dot;
}

let _glow;
function glowTex() {
  if (_glow) return _glow;
  _glow = canvasTex(256, 256, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.28, 'rgba(255,244,214,0.55)');
    g.addColorStop(0.62, 'rgba(255,214,150,0.16)');
    g.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  return _glow;
}

let _felt;
function feltTex() {
  if (_felt) return _felt;
  _felt = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, w, h);
    const r = rng(191);
    for (let i = 0; i < 9000; i++) {
      const v = 190 + r() * 65;
      ctx.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${0.05 + r() * 0.14})`;
      ctx.lineWidth = 0.5 + r() * 1.3;
      const x = r() * w;
      const y = r() * h;
      const a = r() * TAU;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * (2 + r() * 7), y + Math.sin(a) * (2 + r() * 7));
      ctx.stroke();
    }
  });
  _felt.wrapS = _felt.wrapT = THREE.RepeatWrapping;
  return _felt;
}

let _plaid;
function plaidTex() {
  if (_plaid) return _plaid;
  _plaid = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cdbb9f';
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#7c3a2a';
    for (let i = 0; i < w; i += 42) {
      ctx.fillRect(i, 0, 18, h);
      ctx.fillRect(0, i, w, 18);
    }
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#324f45';
    for (let i = 21; i < w; i += 84) {
      ctx.fillRect(i, 0, 6, h);
      ctx.fillRect(0, i, w, 6);
    }
    ctx.globalAlpha = 1;
  });
  _plaid.wrapS = _plaid.wrapT = THREE.RepeatWrapping;
  return _plaid;
}

let _envCache = {};
function envMap(renderer, warm) {
  const key = warm ? 'warm' : 'cool';
  if (_envCache[key]) return _envCache[key];
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (warm) {
    g.addColorStop(0, '#0a0b0a');
    g.addColorStop(0.42, '#2a1a10');
    g.addColorStop(0.55, '#7a4a22');
    g.addColorStop(0.7, '#1a120c');
    g.addColorStop(1, '#050504');
  } else {
    g.addColorStop(0, '#070b10');
    g.addColorStop(0.42, '#16222e');
    g.addColorStop(0.55, '#5c7188');
    g.addColorStop(0.7, '#101820');
    g.addColorStop(1, '#040608');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  // 柔光斑：模拟棚拍灯
  const blob = (x, y, r, col) => {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  if (warm) {
    blob(120, 86, 72, 'rgba(255,206,150,0.85)');
    blob(350, 110, 42, 'rgba(255,170,100,0.4)');
    blob(430, 180, 60, 'rgba(120,160,140,0.22)');
  } else {
    blob(130, 80, 70, 'rgba(196,220,255,0.75)');
    blob(360, 120, 52, 'rgba(150,184,220,0.4)');
    blob(440, 170, 46, 'rgba(255,210,160,0.18)');
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  pmrem.dispose();
  tex.dispose();
  _envCache[key] = rt.texture;
  return rt.texture;
}

function starShape(points = 5, outer = 1, inner = 0.42) {
  const s = new THREE.Shape();
  const n = points * 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function glowSprite(color = 0xffd9a0, opacity = 0.6, scale = 1) {
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
}

/* ================================================================== */
/* 01 · 玻璃雪景球                                                      */
/* ================================================================== */

function buildGlobe(renderer, variant) {
  const warm = variant !== 'taste';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(warm ? '#0b1310' : '#0a1119');
  scene.fog = new THREE.Fog(warm ? '#0b1310' : '#0a1119', 13, 26);
  scene.environment = envMap(renderer, warm);

  const camera = new THREE.PerspectiveCamera(warm ? 32 : 37, 1, 0.1, 60);

  // 桌面与底座
  const root = new THREE.Group();
  scene.add(root);

  const tableMat = new THREE.MeshStandardMaterial({
    color: warm ? '#2b1a12' : '#1b2027',
    roughness: 0.55,
    metalness: 0.05,
    envMapIntensity: 0.45,
  });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.0, 0.18, 72), tableMat);
  plinth.position.y = -0.09;
  root.add(plinth);

  const woodMat = new THREE.MeshStandardMaterial({
    color: warm ? '#472c1c' : '#282522',
    roughness: 0.48,
    metalness: 0.06,
    envMapIntensity: 0.5,
  });
  const baseProfile = [
    [0.78, 0],
    [1.08, 0],
    [1.24, 0.07],
    [1.18, 0.16],
    [0.96, 0.32],
    [0.9, 0.42],
    [1.04, 0.47],
    [1.0, 0.57],
    [0.86, 0.62],
    [0.8, 0.7],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const base = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 72), woodMat);
  root.add(base);

  const brass = new THREE.MeshStandardMaterial({
    color: warm ? '#c69a52' : '#b8a680',
    metalness: 0.88,
    roughness: 0.28,
    envMapIntensity: 1.05,
  });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.99, 0.042, 14, 90), brass);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.69;
  root.add(rim);

  // 底座铭牌
  const plaqueTex = canvasTex(512, 160, (ctx, w, h) => {
    ctx.fillStyle = warm ? '#b98d48' : '#9c917a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(40,26,10,.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = 'rgba(35,22,8,.85)';
    ctx.textAlign = 'center';
    ctx.font = '600 46px Georgia, "Times New Roman", serif';
    ctx.fillText('N O Ë L  ·  2 0 2 6', w / 2, 86);
    ctx.font = '500 24px Georgia, serif';
    ctx.fillText('S N O W   G L O B E   ·   N ° 0 1', w / 2, 126);
  });
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(0.74, 0.23125),
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.42,
      metalness: 0.65,
      envMapIntensity: 0.8,
    })
  );
  plaque.position.set(0, 0.23, 1.28);
  plaque.rotation.x = -0.08;
  root.add(plaque);

  // 玻璃球
  const R = 1.18;
  const globe = new THREE.Group();
  globe.position.y = 0.74 + R;
  root.add(globe);

  // 雪帽：半径 0.6 的球冠/雪面，置于 y=-R+0.24（该高度球截面半径≈0.71，白地不再溢出玻璃）
  const floorSnow = new THREE.Mesh(
    new THREE.CircleGeometry(0.6, 56),
    new THREE.MeshStandardMaterial({
      color: warm ? '#ece6d6' : '#e3e8ee',
      roughness: 0.96,
      metalness: 0,
      envMapIntensity: 0.4,
    })
  );
  floorSnow.rotation.x = -Math.PI / 2;
  floorSnow.position.y = -R + 0.24;
  globe.add(floorSnow);

  // 雪地小坡（按 0.7 收进 r<0.62 内）
  const moundMat = new THREE.MeshStandardMaterial({ color: warm ? '#f4efe2' : '#eaf0f6', roughness: 1 });
  for (const [x, z, sx, sy, rz] of [
    [-0.28, -0.14, 0.3, 0.14, 0.12],
    [0.25, 0.03, 0.24, 0.11, -0.1],
    [0.06, -0.3, 0.27, 0.15, 0.2],
  ]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), moundMat);
    m.scale.set(sx, sy, sx * 0.75);
    m.position.set(x, -R + 0.24 + sy * 0.36, z);
    m.rotation.z = rz;
    globe.add(m);
  }

  // 远山（收进球内：底缘最大径向 0.67 < 该高度球截面半径 0.71）
  const mountainMat = new THREE.MeshStandardMaterial({
    color: warm ? '#cfd7cf' : '#c4d1e0',
    roughness: 0.95,
    flatShading: true,
  });
  for (const [x, z, r, h] of [
    [-0.28, -0.3, 0.26, 0.56],
    [0.02, -0.36, 0.3, 0.72],
    [0.34, -0.28, 0.24, 0.48],
  ]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), mountainMat);
    m.position.set(x, -R + 0.24 + h / 2, z);
    m.rotation.y = 0.4;
    globe.add(m);
  }

  // 小冷杉
  const firMat = new THREE.MeshStandardMaterial({
    color: warm ? '#2d5a45' : '#2a4f52',
    roughness: 0.9,
    flatShading: true,
  });
  const fir = new THREE.Group();
  fir.position.set(-0.08, -R + 0.29, 0.02);
  for (const [i, r, h, y] of [
    [0, 0.34, 0.42, 0.2],
    [1, 0.26, 0.36, 0.46],
    [2, 0.18, 0.32, 0.7],
  ]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), firMat);
    cone.position.y = y;
    fir.add(cone);
  }
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.045, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: '#4a3122', roughness: 0.9 })
  );
  trunk.position.y = 0.04;
  fir.add(trunk);
  const topStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.07, 0),
    new THREE.MeshStandardMaterial({
      color: '#ffd27a',
      emissive: '#ffbe55',
      emissiveIntensity: 1.6,
      roughness: 0.3,
    })
  );
  topStar.position.y = 0.94;
  fir.add(topStar);
  globe.add(fir);

  // 小屋
  const house = new THREE.Group();
  house.position.set(0.42, -R + 0.24, 0.16);
  house.rotation.y = -0.35;
  const houseMat = new THREE.MeshStandardMaterial({
    color: warm ? '#8e3a28' : '#3f5b74',
    roughness: 0.85,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.24), houseMat);
  body.position.y = 0.12;
  house.add(body);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.25, 0.17, 4),
    new THREE.MeshStandardMaterial({ color: warm ? '#2a1d16' : '#1f2a38', roughness: 0.8 })
  );
  roof.position.y = 0.33;
  roof.rotation.y = Math.PI / 4;
  house.add(roof);
  const winMat = new THREE.MeshStandardMaterial({
    color: '#ffd58a',
    emissive: '#ffb14d',
    emissiveIntensity: 1.5,
    roughness: 0.4,
  });
  for (const x of [-0.075, 0.075]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.085), winMat);
    win.position.set(x, 0.14, 0.121);
    house.add(win);
  }
  const houseGlow = glowSprite(0xffc070, 0.4, 1);
  houseGlow.scale.set(0.75, 0.75, 1);
  houseGlow.position.set(0, 0.16, 0.2);
  house.add(houseGlow);
  globe.add(house);

  // 小路灯
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, 0.42, 6),
    new THREE.MeshStandardMaterial({ color: '#3a2c20', roughness: 0.7, metalness: 0.4 })
  );
  post.position.set(-0.42, -R + 0.45, 0.34);
  globe.add(post);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), winMat);
  lamp.position.set(-0.42, -R + 0.68, 0.34);
  globe.add(lamp);
  const lampGlow = glowSprite(0xffc37a, 0.55, 1);
  lampGlow.position.copy(lamp.position);
  lampGlow.scale.set(0.4, 0.4, 1);
  globe.add(lampGlow);

  // 雪粒子
  const SNOW = 420;
  const snowPos = new Float32Array(SNOW * 3);
  const snowVel = new Float32Array(SNOW * 3);
  const snowSeed = new Float32Array(SNOW);
  const sr = rng(warm ? 9001 : 9002);
  const innerR = R - 0.16;
  const floorY = -R + 0.25;
  const restY = new Float32Array(SNOW);
  for (let i = 0; i < SNOW; i++) {
    // 约 1/3 沉在底部，其余悬浮在球内不同高度，摇后回落到各自高度
    let y;
    const hs = sr();
    if (hs < 0.32) y = floorY + 0.015 + sr() * 0.045;
    else y = floorY + 0.12 + Math.pow(sr(), 0.8) * (innerR * 0.88 - 0.14);
    restY[i] = y;
    const maxR = Math.sqrt(Math.max(0.02, innerR * innerR - y * y)) * 0.86;
    const a = sr() * TAU;
    const rr = Math.sqrt(sr()) * maxR;
    snowPos[i * 3] = Math.cos(a) * rr;
    snowPos[i * 3 + 1] = y;
    snowPos[i * 3 + 2] = Math.sin(a) * rr;
    snowSeed[i] = sr();
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    size: 0.052,
    map: dotTex(),
    color: warm ? '#fff6e4' : '#eaf3ff',
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    sizeAttenuation: true,
    blending: THREE.NormalBlending,
    alphaTest: 0.05,
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  globe.add(snow);

  // 玻璃外壳（透明物理 + 菲涅尔边光）
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(R, 64, 44),
    new THREE.MeshPhysicalMaterial({
      color: warm ? '#d9e6df' : '#d6e4f2',
      transparent: true,
      opacity: 0.15,
      roughness: 0.03,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.25,
      depthWrite: false,
    })
  );
  glass.renderOrder = 6;
  globe.add(glass);

  const fresnel = new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.002, 48, 32),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(warm ? '#ffe6bd' : '#cfe4ff') },
        uStrength: { value: 0.55 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float f = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 3.0);
          gl_FragColor = vec4(uColor, f * uStrength);
        }
      `,
    })
  );
  fresnel.renderOrder = 7;
  globe.add(fresnel);

  // 玻璃高光
  const spec = glowSprite(warm ? '#fff4dc' : '#e8f2ff', 0.55, 1);
  spec.scale.set(1.15, 1.5, 1);
  spec.position.set(-0.58, 0.62, 0.86);
  globe.add(spec);
  const spec2 = glowSprite(warm ? '#ffd9a8' : '#bcd8ff', 0.28, 1);
  spec2.scale.set(0.55, 0.9, 1);
  spec2.position.set(0.84, -0.3, 0.72);
  globe.add(spec2);

  // 灯光
  const key = new THREE.DirectionalLight(warm ? '#ffb878' : '#a9c8ff', warm ? 3.3 : 2.5);
  key.position.set(warm ? -3.2 : 4.0, 5.2, 4.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(warm ? '#ffe3bb' : '#e6efff', 1.15);
  fill.position.set(3.6, 2.0, -3.8);
  scene.add(fill);
  const inner = new THREE.PointLight(warm ? '#ffc27a' : '#ffd9a8', warm ? 9 : 6, 4.6, 2);
  inner.position.set(0, globe.position.y - 0.15, 0.15);
  scene.add(inner);
  scene.add(new THREE.HemisphereLight(warm ? '#3a4438' : '#2b3b50', '#080706', 0.55));

  // 状态
  const state = {
    energy: 0,
    shakeAt: -10,
    tiltX: 0,
    tiltY: 0,
    targetTiltX: 0,
    targetTiltY: 0,
    drag: false,
    maxSnowSpeed: 0,
    innerPulse: 1,
    innerIntensity: 0,
    visibleWidth: 0,
    visibleHeight: 0,
    snowSample: [],
  };
  const SPEED_CAP = 3.0;

  function shake(now) {
    state.shakeAt = now;
    state.energy = 1;
    state.maxSnowSpeed = 0;
    if (reduced) {
      // 弱动态：雪静止归位，不做旋涡
      for (let i = 0; i < SNOW; i++) {
        snowPos[i * 3 + 1] = restY[i];
        snowVel[i * 3] = 0;
        snowVel[i * 3 + 1] = 0;
        snowVel[i * 3 + 2] = 0;
      }
      snowGeo.attributes.position.needsUpdate = true;
      state.energy = 0;
      return;
    }
    for (let i = 0; i < SNOW; i++) {
      const px = snowPos[i * 3];
      const pz = snowPos[i * 3 + 2];
      const r2 = Math.hypot(px, pz) || 0.001;
      const s = snowSeed[i];
      // 切向旋流 + 上扬 + 随机（赋值而非累加：重复触发不叠雪速）
      snowVel[i * 3] = (-pz / r2) * (0.7 + s * 0.9) + (s - 0.5) * 0.9;
      snowVel[i * 3 + 1] = 0.7 + s * 1.25;
      snowVel[i * 3 + 2] = (px / r2) * (0.7 + s * 0.9) + ((s * 7) % 1 - 0.5) * 0.9;
    }
  }

  function update(t, dt, ctx) {
    // 入场镜头缓推
    const intro = ctx.introEase;
    const narrow = camera.aspect < 0.7;
    camera.fov = narrow ? 34 : warm ? 32 : 37;
    camera.updateProjectionMatrix();
    const halfF = Math.tan((camera.fov * Math.PI) / 360);
    const needW = narrow ? 3.3 : warm ? 3.7 : 4.6;
    const minDist = needW / 2 / (halfF * Math.max(0.3, camera.aspect));
    const target = narrow ? new THREE.Vector3(0, 1.68, 0) : new THREE.Vector3(0, warm ? 1.52 : 1.5, 0);
    const base = narrow
      ? new THREE.Vector3(0.82, 2.1, 9.0)
      : warm
        ? new THREE.Vector3(0.18, 1.72, lerp(8.5, 6.9, intro))
        : new THREE.Vector3(lerp(2.4, 1.65, intro), 2.35, lerp(11.4, 9.2, intro));
    const dir = base.clone().sub(target);
    const dist = Math.max(dir.length(), minDist);
    dir.normalize();
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    state.visibleWidth = 2 * dist * halfF * camera.aspect;
    state.visibleHeight = 2 * dist * halfF;

    // 拖拽倾斜
    if (!reduced) {
      state.tiltX += (state.targetTiltX - state.tiltX) * Math.min(1, dt * 6);
      state.tiltY += (state.targetTiltY - state.tiltY) * Math.min(1, dt * 6);
    } else {
      state.tiltX = 0;
      state.tiltY = 0;
      state.targetTiltX = 0;
      state.targetTiltY = 0;
    }
    globe.rotation.x = state.tiltX;
    globe.rotation.z = state.tiltY;
    if (!state.drag && !reduced) {
      state.targetTiltX *= Math.pow(0.02, dt);
      state.targetTiltY *= Math.pow(0.02, dt);
    }

    // 雪：旋流 + 弹簧回落（摇起后再漂浮回各自高度）+ 球壁
    const age = (performance.now() - state.shakeAt) / 1000;
    if (!reduced) {
      const swirl = Math.max(0, state.energy) * (1.4 + ctx.pointer.x * 0.5);
      const settle = 1 - Math.min(1, state.energy);
      let peakSpeed = state.maxSnowSpeed;
      for (let i = 0; i < SNOW; i++) {
        const ix = i * 3;
        let x = snowPos[ix];
        let y = snowPos[ix + 1];
        let z = snowPos[ix + 2];
        let vx = snowVel[ix];
        let vy = snowVel[ix + 1];
        let vz = snowVel[ix + 2];
        const s = snowSeed[i];
        // 缓慢扰动 + 旋流 + 回落弹簧
        vx += Math.sin(t * 0.7 + s * 31) * 0.14 * dt + (-z) * swirl * dt * 1.6;
        vz += Math.cos(t * 0.6 + s * 23) * 0.14 * dt + x * swirl * dt * 1.6;
        vy += ((restY[i] - y) * (0.5 + 1.9 * settle) + Math.sin(t * 1.3 + s * 17) * 0.1) * dt;
        // 阻尼
        const damp = Math.pow(0.16, dt);
        vx *= damp;
        vz *= damp;
        vy *= Math.pow(0.3, dt);
        // 速度封顶：连点/反复摇不叠加雪速
        const sp = Math.hypot(vx, vy, vz);
        if (sp > SPEED_CAP) {
          const k = SPEED_CAP / sp;
          vx *= k;
          vy *= k;
          vz *= k;
        }
        if (sp > peakSpeed) peakSpeed = sp;
        x += vx * dt;
        y += vy * dt;
        z += vz * dt;
        // 球壁碰撞
        const rr = Math.hypot(x, y, z);
        if (rr > innerR) {
          const k = innerR / rr;
          x *= k;
          y *= k;
          z *= k;
          const nx = x / innerR;
          const ny = y / innerR;
          const nz = z / innerR;
          const vn = vx * nx + vy * ny + vz * nz;
          if (vn > 0) {
            vx -= nx * vn * 1.5;
            vy -= ny * vn * 1.5;
            vz -= nz * vn * 1.5;
          }
        }
        // 地面
        if (y < floorY) {
          y = floorY + 0.005;
          vy = Math.abs(vy) * 0.18;
          vx *= 0.6;
          vz *= 0.6;
        }
        snowPos[ix] = x;
        snowPos[ix + 1] = y;
        snowPos[ix + 2] = z;
        snowVel[ix] = vx;
        snowVel[ix + 1] = vy;
        snowVel[ix + 2] = vz;
      }
      state.maxSnowSpeed = peakSpeed;
      snowGeo.attributes.position.needsUpdate = true;
      if (age > 0) state.energy = Math.max(0, state.energy - dt * 0.62);
    }

    // 玻璃微晃：shake 时叠加一次小阻尼
    if (!reduced && age >= 0 && age < 1.4) {
      const wob = Math.exp(-age * 3.6) * Math.sin(age * 22) * 0.045;
      globe.rotation.z += wob * (warm ? 1 : 1.1);
    }

    // 灯光呼吸（内灯）；reduced-motion 恒定不呼吸
    const pulse = reduced ? 1 : 1 + Math.sin(t * 0.9) * 0.05;
    state.innerPulse = pulse;
    inner.intensity = (warm ? 9 : 6) * pulse * (0.45 + 0.55 * intro);
    state.innerIntensity = inner.intensity;
    topStar.rotation.y = reduced ? 0 : t * 0.4;

    // 雪粒采样（供 reduced 静止断言）
    const sample = [];
    for (let i = 0; i < SNOW; i += 70) {
      sample.push([
        +snowPos[i * 3].toFixed(3),
        +snowPos[i * 3 + 1].toFixed(3),
        +snowPos[i * 3 + 2].toFixed(3),
      ]);
    }
    state.snowSample = sample;
  }

  function framingInfo() {
    const cy = globe.position.y;
    const l = new THREE.Vector3(-R, cy, 0).project(camera);
    const r = new THREE.Vector3(R, cy, 0).project(camera);
    const spherePx = (Math.abs(r.x - l.x) * window.innerWidth) / 2;
    return {
      spherePx: +spherePx.toFixed(1),
      sphereFrac: +(spherePx / window.innerWidth).toFixed(3),
      visibleWidth: +state.visibleWidth.toFixed(2),
      visibleHeight: +state.visibleHeight.toFixed(2),
      aspect: +camera.aspect.toFixed(3),
    };
  }

  return {
    scene,
    camera,
    cursor: reduced ? 'default' : 'grab',
    update,
    trigger() {
      shake(performance.now());
      return '摇一摇';
    },
    onDrag(dx, dy) {
      if (reduced) return;
      state.targetTiltY = clamp(state.targetTiltY - dx * 0.0022, -0.22, 0.22);
      state.targetTiltX = clamp(state.targetTiltX + dy * 0.0018, -0.16, 0.16);
    },
    onDragStart(v) {
      state.drag = v;
    },
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    inspect() {
      return {
        energy: +state.energy.toFixed(2),
        tilt: { x: +state.tiltX.toFixed(4), y: +state.tiltY.toFixed(4) },
        maxSnowSpeed: +state.maxSnowSpeed.toFixed(3),
        snowSample: state.snowSample,
        snow: SNOW,
        innerPulse: +state.innerPulse.toFixed(3),
        innerIntensity: +state.innerIntensity.toFixed(3),
        framing: framingInfo(),
      };
    },
    testPoints() {
      // 供测试点击使用：球体中心屏幕坐标
      const v = new THREE.Vector3(0, 1.75, 0).project(camera);
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
    },
  };
}

/* ================================================================== */
/* 02 · 毛毡定格橱窗                                                    */
/* ================================================================== */

function feltTierProfile(r, h) {
  return [
    [0, h],
    [r * 0.3, h * 0.93],
    [r * 0.62, h * 0.72],
    [r * 0.88, h * 0.38],
    [r, h * 0.14],
    [r * 0.97, h * 0.04],
    [r * 0.78, -h * 0.015],
    [r * 0.42, h * 0.025],
    [0, h * 0.04],
  ].map(([x, y]) => new THREE.Vector2(x, y));
}

// 在旋成轮廓上取某高度 y 的最大半径（针脚 / 花环贴合用）
function profileRadiusAt(profile, y) {
  let best = 0;
  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i];
    const b = profile[i + 1];
    const lo = Math.min(a.y, b.y);
    const hi = Math.max(a.y, b.y);
    if (y < lo || y > hi) continue;
    const t = hi === lo ? 0 : (y - a.y) / (b.y - a.y);
    best = Math.max(best, a.x + (b.x - a.x) * t);
  }
  return best;
}

function buildFelt(renderer, variant) {
  const warm = variant !== 'taste';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(warm ? '#1c241f' : '#d9dfdb');
  scene.environment = envMap(renderer, warm);
  const camera = new THREE.PerspectiveCamera(warm ? 32 : 36, 1, 0.1, 60);

  const ft = feltTex();
  const feltMat = (color, opts = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      map: ft,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.25,
      ...opts,
    });
  const woodMat = new THREE.MeshStandardMaterial({
    color: warm ? '#6a452a' : '#8b7a66',
    roughness: 0.72,
    metalness: 0.03,
    envMapIntensity: 0.3,
  });
  const cream = '#efe3c8';
  const red = '#b8402c';
  const mustard = '#d9a441';
  const blue = '#4d6d86';
  const greenA = warm ? '#2f6b4f' : '#45645a';
  const greenB = warm ? '#3d7d5d' : '#566f62';

  // 地面布与背景墙
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(9, 0.24, 6),
    new THREE.MeshStandardMaterial({
      map: (() => {
        const t = plaidTex().clone();
        t.needsUpdate = true;
        t.repeat.set(2.2, 1.6);
        return t;
      })(),
      color: warm ? '#d6c2a4' : '#c3cdc9',
      roughness: 0.95,
      metalness: 0,
    })
  );
  table.position.y = -0.12;
  table.receiveShadow = true;
  scene.add(table);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 8),
    new THREE.MeshStandardMaterial({
      color: warm ? '#2b211b' : '#dcd5c6',
      roughness: 0.95,
      metalness: 0,
    })
  );
  wall.position.set(0, 3.4, -2.6);
  scene.add(wall);

  // 背景小窗：A 夜窗（渐变 + 雪点）/ B 晨窗（暖白→冷蓝 + 十字窗棂）
  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 2.5, 0.12),
    new THREE.MeshStandardMaterial({ color: warm ? '#4b3626' : '#f2eee4', roughness: 0.8 })
  );
  windowFrame.position.set(-2.0, 3.5, -2.48);
  scene.add(windowFrame);
  const windowTex = canvasTex(512, 360, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (warm) {
      g.addColorStop(0, '#0e1a2c');
      g.addColorStop(1, '#2a3f5a');
    } else {
      g.addColorStop(0, '#f6f1e2');
      g.addColorStop(1, '#cfe2ea');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    if (warm) {
      ctx.fillStyle = 'rgba(235,244,255,.9)';
      for (const [x, y, r] of [
        [118, 78, 3],
        [352, 128, 2.2],
        [208, 252, 2.6],
      ]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
    } else {
      const rg = ctx.createRadialGradient(120, 90, 10, 120, 90, 300);
      rg.addColorStop(0, 'rgba(255,252,240,.85)');
      rg.addColorStop(1, 'rgba(255,252,240,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
    // 十字窗棂
    ctx.fillStyle = warm ? 'rgba(9,15,25,.88)' : 'rgba(126,120,108,.85)';
    ctx.fillRect(w / 2 - 7, 0, 14, h);
    ctx.fillRect(0, h / 2 - 6, w, 12);
    ctx.strokeStyle = warm ? 'rgba(255,230,190,.18)' : 'rgba(255,255,255,.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
  });
  const windowPane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 1.9),
    new THREE.MeshBasicMaterial({ map: windowTex })
  );
  windowPane.position.set(-2.0, 3.5, -2.4);
  scene.add(windowPane);

  const root = new THREE.Group();
  scene.add(root);

  // 假接触阴影
  function blobShadow(x, z, sx, sz, opacity = 0.28) {
    const s = new THREE.Mesh(
      new THREE.CircleGeometry(1, 28),
      new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity, depthWrite: false })
    );
    s.rotation.x = -Math.PI / 2;
    s.scale.set(sx, sz, 1);
    s.position.set(x, 0.012, z);
    root.add(s);
  }
  blobShadow(-0.1, 0, 1.45, 0.95, warm ? 0.32 : 0.16);

  // 毛毡树
  const tree = new THREE.Group();
  tree.position.set(-0.12, 0.0, 0);
  root.add(tree);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 0.5, 16),
    feltMat(warm ? '#5b3d2a' : '#7c6a56')
  );
  trunk.position.y = 0.3;
  trunk.castShadow = true;
  tree.add(trunk);

  const tiers = [
    { r: 1.08, h: 0.92, y: 0.46, c: greenA },
    { r: 0.86, h: 0.82, y: 1.12, c: greenB },
    { r: 0.64, h: 0.76, y: 1.72, c: greenA },
    { r: 0.42, h: 0.68, y: 2.26, c: greenB },
  ];
  // 缝线用 InstancedMesh 合并：104 个小针脚只占 1 个 draw call
  // 每层针脚落在 y=t.y+0.16h 的层表面，半径取 profile 该高度 ×0.99、朝向沿法线
  const stitchMat = new THREE.MeshStandardMaterial({ color: warm ? '#efe3c8' : '#fbf0d8', roughness: 0.95 });
  const stitchGeo = new THREE.BoxGeometry(0.1, 0.024, 0.03);
  const stitches = new THREE.InstancedMesh(stitchGeo, stitchMat, tiers.length * 26);
  const stitchDummy = new THREE.Object3D();
  const tierProfiles = tiers.map((t) => feltTierProfile(t.r, t.h));
  let stitchIndex = 0;
  for (const [i, t] of tiers.entries()) {
    const profile = tierProfiles[i];
    const geo = new THREE.LatheGeometry(profile, 36);
    const m = new THREE.Mesh(geo, feltMat(t.c));
    m.position.y = t.y;
    m.rotation.y = i * 0.4;
    tree.add(m);
    const n = 26;
    const localY = t.h * 0.16;
    const stR = profileRadiusAt(profile, localY) * 0.99;
    const dySlope = t.h * 0.01;
    const slope =
      (profileRadiusAt(profile, localY + dySlope) - profileRadiusAt(profile, localY - dySlope)) /
      (2 * dySlope);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + i * 0.2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const tangent = new THREE.Vector3(-sa, 0, ca);
      const normal = new THREE.Vector3(ca, -slope, sa).normalize();
      const upSurf = new THREE.Vector3().crossVectors(tangent, normal).normalize();
      stitchDummy.position.set(ca * stR, t.y + localY, sa * stR);
      stitchDummy.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent, normal, upSurf));
      stitchDummy.scale.set(1, 1, 1);
      stitchDummy.updateMatrix();
      stitches.setMatrixAt(stitchIndex++, stitchDummy.matrix);
    }
  }
  stitches.instanceMatrix.needsUpdate = true;
  tree.add(stitches);

  // 树顶星（毛毡）
  const topStar = new THREE.Mesh(
    new THREE.ExtrudeGeometry(starShape(5, 0.26, 0.11), {
      depth: 0.09,
      bevelEnabled: true,
      bevelSize: 0.035,
      bevelThickness: 0.035,
      bevelSegments: 3,
    }),
    feltMat(mustard)
  );
  topStar.position.set(0, 3.12, -0.03);
  tree.add(topStar);

  // 挂件：毛球 / 木珠 / 纽扣
  const ornaments = [];
  const ornSpecs = [
    { kind: 'pom', pos: [-0.78, 0.78, 0.55], c: red, r: 0.15 },
    { kind: 'pom', pos: [0.72, 1.0, 0.42], c: cream, r: 0.14 },
    { kind: 'pom', pos: [-0.22, 0.64, 0.94], c: mustard, r: 0.13 },
    { kind: 'button', pos: [0.42, 1.48, 0.42], c: blue, r: 0.14 },
    { kind: 'button', pos: [-0.55, 1.72, 0.38], c: red, r: 0.12 },
    { kind: 'pom', pos: [0.22, 2.06, 0.4], c: cream, r: 0.12 },
    { kind: 'button', pos: [-0.14, 2.38, 0.3], c: mustard, r: 0.1 },
    { kind: 'pom', pos: [0.6, 0.62, 0.66], c: blue, r: 0.1 },
    { kind: 'pom', pos: [-0.86, 1.2, 0.35], c: mustard, r: 0.1 },
  ];
  for (const o of ornSpecs) {
    let m;
    if (o.kind === 'pom') {
      m = new THREE.Mesh(new THREE.SphereGeometry(o.r, 22, 16), feltMat(o.c));
    } else {
      m = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, 0.045, 24), feltMat(o.c));
      m.rotation.x = Math.PI / 2;
      // 纽扣四孔
      for (const [dx, dy] of [
        [-0.035, -0.035],
        [0.035, -0.035],
        [-0.035, 0.035],
        [0.035, 0.035],
      ]) {
        const hole = new THREE.Mesh(
          new THREE.CircleGeometry(0.014, 8),
          new THREE.MeshBasicMaterial({ color: warm ? '#1c120c' : '#3a3330' })
        );
        hole.position.set(dx, dy, 0.024);
        m.add(hole);
      }
    }
    m.position.set(...o.pos);
    m.userData.base = m.position.clone();
    m.userData.phase = ornaments.length * 0.9;
    tree.add(m);
    ornaments.push(m);
  }

  // 毛线花环（螺旋管）：半径沿四层 profile 包络逐段插值 +0.035，2.2 圈，顶端 y≈2.78
  const envelopeRadiusAt = (y) => {
    let best = 0;
    for (const [i, t] of tiers.entries()) {
      const local = y - t.y;
      if (local < -t.h * 0.015 || local > t.h) continue;
      best = Math.max(best, profileRadiusAt(tierProfiles[i], local));
    }
    return best;
  };
  const garlandCurve = new THREE.CatmullRomCurve3(
    Array.from({ length: 30 }, (_, i) => {
      const k = i / 29;
      const y = lerp(0.72, 2.78, k);
      const r = envelopeRadiusAt(y) + 0.035;
      const a = k * TAU * 2.2 + 0.5;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    })
  );
  const garland = new THREE.Mesh(
    new THREE.TubeGeometry(garlandCurve, 160, 0.03, 8, false),
    feltMat(cream, { roughness: 1 })
  );
  tree.add(garland);

  // 礼盒（树底）
  const gift = new THREE.Group();
  gift.position.set(-1.05, 0, 0.55);
  gift.rotation.y = 0.3;
  const gBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.62), feltMat(blue));
  gBox.position.y = 0.25;
  gift.add(gBox);
  const gLid = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.68), feltMat(cream));
  gLid.position.y = 0.55;
  gift.add(gLid);
  const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.66, 0.7), feltMat(mustard));
  ribbonA.position.y = 0.33;
  gift.add(ribbonA);
  const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.66, 0.12), feltMat(mustard));
  ribbonB.position.y = 0.33;
  gift.add(ribbonB);
  root.add(gift);
  blobShadow(-1.05, 0.6, 0.62, 0.5, 0.22);

  // 小道具：马克杯 + 热气
  const mug = new THREE.Group();
  mug.position.set(1.28, 0, 0.3);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.42, 24), feltMat(cream));
  cup.position.y = 0.21;
  mug.add(cup);
  const cocoa = new THREE.Mesh(
    new THREE.CircleGeometry(0.18, 24),
    new THREE.MeshStandardMaterial({ color: '#5a3420', roughness: 0.5 })
  );
  cocoa.rotation.x = -Math.PI / 2;
  cocoa.position.y = 0.415;
  mug.add(cocoa);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 10, 24, Math.PI * 1.3), feltMat(cream));
  handle.position.set(0.23, 0.22, 0);
  handle.rotation.z = -Math.PI * 0.65;
  mug.add(handle);
  root.add(mug);
  blobShadow(1.28, 0.3, 0.42, 0.36, 0.22);

  const steam = [];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex(),
        color: warm ? '#ffe6c6' : '#fffdf6',
        transparent: true,
        opacity: warm ? 0.7 : 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    s.position.set(1.28, 0.46, 0.3);
    s.userData.phase = i / 3;
    root.add(s);
    steam.push(s);
  }

  // 小粘土瓶树 + 星星罐（背景道具）
  const jar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.28, 0.5, 20),
    new THREE.MeshStandardMaterial({
      color: warm ? '#d9b25f' : '#c9b27b',
      roughness: 0.35,
      metalness: 0.2,
      envMapIntensity: 0.9,
    })
  );
  jar.position.set(1.72, 0.25, -0.55);
  root.add(jar);
  const jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 20), woodMat);
  jarLid.position.set(1.72, 0.55, -0.55);
  root.add(jarLid);
  blobShadow(1.72, -0.45, 0.42, 0.34, 0.2);

  // 灯光
  const key = new THREE.DirectionalLight(warm ? '#ffbf82' : '#e8f2ff', warm ? 2.3 : 2.6);
  key.position.set(warm ? -3.2 : 3.4, 5.4, 4.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(warm ? '#ffe2b8' : '#fff4e2', 0.9);
  fill.position.set(2.6, 2.4, 3.0);
  scene.add(fill);
  const lamp = new THREE.PointLight(warm ? '#ffb765' : '#fff2dc', warm ? 12 : 5, 8, 2);
  lamp.position.set(warm ? -1.6 : 1.6, 2.6, 2.4);
  scene.add(lamp);
  scene.add(new THREE.HemisphereLight(warm ? '#34403a' : '#e8ece8', warm ? '#0a0806' : '#7a7468', warm ? 0.5 : 1.0));

  const state = {
    squishAt: -10,
    phaseAt: -10,
    squashY: 1,
    squashXZ: 1,
    squashAge: 0,
    visibleWidth: 0,
    visibleHeight: 0,
  };

  function update(t, dt, ctx) {
    // 镜头：近景微距 / 远一点的橱窗全景；竖屏（aspect<0.7）统一近景
    const intro = ctx.introEase;
    const narrow = camera.aspect < 0.7;
    camera.fov = narrow ? 36 : warm ? 32 : 36;
    camera.updateProjectionMatrix();
    const halfF = Math.tan((camera.fov * Math.PI) / 360);
    const needW = narrow ? 3.1 : warm ? 4.25 : 5.4;
    const minDist = needW / 2 / (halfF * Math.max(0.3, camera.aspect));
    const target = narrow ? new THREE.Vector3(-0.05, 1.62, 0) : new THREE.Vector3(-0.1, warm ? 1.55 : 1.5, 0);
    const basePos = narrow
      ? new THREE.Vector3(-1.0, 2.25, 9.9)
      : warm
        ? new THREE.Vector3(lerp(2.8, 2.05, intro), 1.95, lerp(8.1, 6.5, intro))
        : new THREE.Vector3(lerp(-2.4, -1.75, intro), 2.45, lerp(11.2, 9.45, intro));
    const dir = basePos.clone().sub(target);
    const dist = Math.max(dir.length(), minDist);
    dir.normalize();
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    state.visibleWidth = 2 * dist * halfF * camera.aspect;
    state.visibleHeight = 2 * dist * halfF;

    // 定格抽帧：主树 10fps、挂件 8fps、热气 6fps，错频避免整屏同步僵住
    const step = (fps, off = 0) => (reduced ? 0 : Math.floor(t * fps + off) / fps);
    const tq = step(10);
    const tq8 = step(8, 0.25);
    const tq6 = step(6, 0.5);

    // 挤压回弹（squash & stretch）：0.12s 压扁 + 0.44s 过冲按 10fps 量化（约 6 pose）
    const now = performance.now();
    const age = (now - state.squishAt) / 1000;
    const age10 = reduced ? age : Math.floor(age * 10) / 10;
    let sy = 1;
    let sxz = 1;
    if (!reduced && age >= 0 && age < 0.6) {
      if (age10 < 0.12) {
        const k = age10 / 0.12;
        sy = 1 - 0.16 * k;
        sxz = 1 + 0.12 * k;
      } else {
        const k = (age10 - 0.12) / 0.44;
        const wob = Math.exp(-4.2 * k) * Math.cos(k * 11) * 0.11;
        sy = 1 + wob;
        sxz = 1 - wob * 0.65;
      }
    } else if (reduced && age >= 0 && age < 0.4) {
      sy = 0.96;
      sxz = 1.03;
    }
    state.squashY = sy;
    state.squashXZ = sxz;
    state.squashAge = Math.max(0, age);
    tree.scale.set(sxz, sy, sxz);
    tree.rotation.z = reduced ? 0 : Math.sin(tq * 1.4) * 0.012;

    // 挂件：8fps 定格轻摆 + 点击后延迟 1–2 帧回弹
    const age8 = reduced ? age : Math.floor(age * 8) / 8;
    for (const [oi, o] of ornaments.entries()) {
      const b = o.userData.base;
      const ph = o.userData.phase;
      const bob = reduced ? 0 : Math.sin(tq8 * 2.2 + ph) * 0.025;
      let kick = 0;
      if (!reduced && age >= 0 && age < 1.0) {
        const delay = 0.125 + (oi % 2) * 0.125;
        const d = age8 - delay;
        if (d >= 0 && d < 0.6) kick = Math.exp(-d * 5) * Math.sin(d * 20) * 0.09;
      }
      o.position.set(b.x, b.y + bob + kick, b.z);
      o.rotation.z = reduced ? 0 : Math.sin(tq8 * 1.8 + ph) * 0.06 + kick * 1.8;
    }
    if (!reduced) {
      topStar.rotation.z = Math.sin(tq * 1.6) * 0.07;
      topStar.position.y = 3.12 + Math.sin(tq * 1.2) * 0.018;
    }

    // 热气：柔光 sprite（6fps 循环 + 挤压上冲），竖向拉伸 1.4
    const age6 = reduced ? age : Math.floor(age * 6) / 6;
    const squashK = !reduced && age >= 0 && age < 1.1 ? Math.exp(-age6 * 2.8) : 0;
    for (const s of steam) {
      const ph = s.userData.phase;
      const k = reduced ? 0.4 : (tq6 * 0.36 + ph) % 1;
      const sz = 0.085 + k * 0.04 + squashK * 0.02;
      s.position.set(
        1.28 + Math.sin(k * 6 + ph * 9) * 0.05,
        0.46 + k * 0.62 + squashK * 0.1,
        0.3
      );
      s.scale.set(sz, sz * 1.4, 1);
      s.material.opacity = (1 - k) * (warm ? 0.7 : 0.85) * (0.4 + 0.6 * intro) * (1 + squashK * 0.35);
    }

    // 入场：整棵树从 0.9 弹到 1，灯慢慢亮（reduced-motion 直接到位）
    const introScale = reduced ? 1 : 0.9 + 0.1 * easeOutBack(clamp((now - ctx.enteredAt) / 1400, 0, 1));
    root.scale.setScalar(introScale);
    lamp.intensity = (warm ? 12 : 5) * (0.35 + 0.65 * intro);
  }

  function framingInfo() {
    const a = new THREE.Vector3(-0.12, 0, 0).project(camera);
    const b = new THREE.Vector3(-0.12, 3.42, -0.03).project(camera);
    const treePx = (Math.abs(a.y - b.y) * window.innerHeight) / 2;
    return {
      treePx: +treePx.toFixed(1),
      treeFrac: +(treePx / window.innerHeight).toFixed(3),
      visibleWidth: +state.visibleWidth.toFixed(2),
      visibleHeight: +state.visibleHeight.toFixed(2),
      aspect: +camera.aspect.toFixed(3),
    };
  }

  return {
    scene,
    camera,
    cursor: 'pointer',
    update,
    trigger() {
      state.squishAt = performance.now();
      state.phaseAt = state.squishAt;
      return '挤一下';
    },
    onDrag() {},
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    inspect() {
      return {
        energy: 0,
        tilt: { x: 0, y: 0 },
        maxSnowSpeed: 0,
        snowSample: [],
        squashAge: +state.squashAge.toFixed(3),
        squashY: +state.squashY.toFixed(3),
        squashXZ: +state.squashXZ.toFixed(3),
        framing: framingInfo(),
      };
    },
    testPoints() {
      const v = new THREE.Vector3(-0.12, 1.6, 0).project(camera);
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
    },
  };
}

/* ================================================================== */
/* 页面外壳与循环                                                       */
/* ================================================================== */

const BUILDERS = { globe: buildGlobe, felt: buildFelt };

const DEFAULT_UI = {
  globe: {
    top: '<span class="r4__brand">ATELIER NOËL</span><span class="r4__meta">OBJET N°01 · VERRE SOUFFLÉ</span>',
    body: `
      <div class="r4__plate">
        <div class="r4__plate-kicker">SNOW GLOBE · 2026</div>
        <h1 class="r4__title">雪境</h1>
        <p class="r4__sub">把这一年的雪与光，封进玻璃里。</p>
        <span class="r4__plate-date">2026 · 12 · 25</span>
      </div>
      <div class="r4__controls">
        <button class="r4__action" type="button" data-label="摇一摇">摇一摇</button>
        <span class="r4__status" role="status" aria-live="polite"></span>
      </div>`,
    action: '摇一摇',
    title: '雪境',
    sub: '把这一年的雪与光，封进玻璃里。',
  },
  felt: {
    top: '<span class="r4__brand">ATELIER NOËL</span><span class="r4__meta">OBJET N°02 · LAINE FEUTRÉE</span>',
    body: `
      <div class="r4__tag">
        <span class="r4__tag-hole" aria-hidden="true"></span>
        <h1 class="r4__title">毛毡圣诞</h1>
        <p class="r4__sub">手作羊毛毡，压下去会回弹。</p>
        <span class="r4__tag-foot">2026 · 12 · 25</span>
      </div>
      <div class="r4__controls">
        <button class="r4__action" type="button">挤一下</button>
        <span class="r4__status" role="status" aria-live="polite"></span>
      </div>`,
    action: '挤一下',
    title: '毛毡圣诞',
    sub: '手作羊毛毡，压下去会回弹。',
  },
};

const STATUS_TEXT = {
  globe: { first: '雪落下来了', settle: '雪已落定' },
  felt: { single: '软乎乎地回弹了' },
};

const HINT_TEXT = {
  globe: '点画面或按按钮摇一摇 · 拖动可轻倾',
  felt: '点画面或按按钮挤一下',
};

const EVENT_DATE = '2026 · 12 · 25';

export function bootRound4({ mode = 'globe', variant = 'impeccable', copy = {} } = {}) {
  const builder = BUILDERS[mode];
  if (!builder) throw new Error(`unknown round4 mode: ${mode}`);
  const root = document.getElementById('app') || document.body;
  root.className = `r4 r4--${mode}`;
  root.dataset.mode = mode;
  root.dataset.variant = variant;

  const ui = DEFAULT_UI[mode];
  const titleTag = copy.title || '';
  root.innerHTML = `
    <canvas class="r4__canvas" role="img" aria-label="3D 圣诞物件：${copy.aria || mode}"></canvas>
    <div class="r4__vignette" aria-hidden="true"></div>
    <div class="r4__grain" aria-hidden="true"></div>
    <div class="r4__top">${ui.top}</div>
    ${ui.body}
    <p class="r4__sr">${copy.sr || '拖拽可轻微转动或视差，点击画面或按按钮触发该物件的唯一动作。'}</p>
  `;
  if (titleTag) {
    const h = root.querySelector('.r4__title');
    if (h) h.textContent = titleTag;
  }

  const canvas = root.querySelector('.r4__canvas');
  const controls = root.querySelector('.r4__controls');
  const actionBtn = root.querySelector('.r4__action');
  const statusEl = root.querySelector('.r4__status');
  let failed = false;

  function showFallback(err) {
    if (failed) return;
    failed = true;
    root.classList.add('is-error');
    root.classList.remove('is-ready', 'is-entered');
    if (controls) {
      controls.hidden = true;
      controls.remove();
    }
    if (actionBtn) {
      actionBtn.disabled = true;
      actionBtn.tabIndex = -1;
    }
    if (canvas && canvas.parentNode) canvas.remove();
    const fb = document.createElement('div');
    fb.className = 'r4__fallback';
    fb.setAttribute('role', 'alert');
    const card = document.createElement('div');
    card.className = 'r4__fallback-card';
    const t = document.createElement('h2');
    t.className = 'r4__fallback-title';
    t.textContent = titleTag || ui.title;
    const p = document.createElement('p');
    p.className = 'r4__fallback-sub';
    p.textContent = ui.sub;
    const d = document.createElement('span');
    d.className = 'r4__fallback-date';
    d.textContent = EVENT_DATE;
    card.append(t, p, d);
    fb.appendChild(card);
    root.appendChild(fb);
    const msg = String(err && err.message ? err.message : err || 'webgl unavailable');
    if (window.__r4 && typeof window.__r4 === 'object') {
      window.__r4.fallback = true;
      window.__r4.error = msg;
    } else {
      window.__r4 = { mode, variant, error: msg, fallback: true };
    }
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    showFallback(err);
    return;
  }

  const dprCap = () => Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.75 : 2);
  let pixelRatio = dprCap();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showFallback(new Error('webglcontextlost'));
  });

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const built = builder(renderer, variant);
  const { scene, camera } = built;
  const baseCursor = built.cursor || 'grab';

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = dprCap();
    if (pr !== pixelRatio) {
      pixelRatio = pr;
      renderer.setPixelRatio(pr);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    built.resize?.(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  const pointer = { x: 0, y: 0 };
  const smooth = { x: 0, y: 0 };
  let down = null;
  let ignoreClickUntil = 0;

  function updatePointer(e) {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }

  canvas.addEventListener('pointermove', (e) => {
    updatePointer(e);
    if (down) {
      const dx = e.clientX - down.lx;
      const dy = e.clientY - down.ly;
      down.maxMove = Math.max(down.maxMove, Math.hypot(e.clientX - down.x, e.clientY - down.y));
      down.lx = e.clientX;
      down.ly = e.clientY;
      built.onDrag?.(dx, dy);
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    updatePointer(e);
    dismissHint();
    canvas.setPointerCapture?.(e.pointerId);
    down = {
      x: e.clientX,
      y: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      maxMove: 0,
      at: performance.now(),
      ignoreClick: performance.now() < ignoreClickUntil,
    };
    built.onDragStart?.(true);
    canvas.style.cursor = baseCursor === 'grab' ? 'grabbing' : baseCursor;
  });
  function onUp(e) {
    if (!down) return;
    const wasDrag = down.maxMove > 10;
    const ignoreClick = down.ignoreClick || performance.now() < ignoreClickUntil;
    down = null;
    built.onDragStart?.(false);
    canvas.style.cursor = baseCursor;
    if (wasDrag) {
      // 拖拽松手后 300ms 内忽略画布点击
      ignoreClickUntil = performance.now() + 300;
      return;
    }
    if (ignoreClick) return;
    runAction();
  }
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => {
    if (!down) return;
    down = null;
    built.onDragStart?.(false);
    canvas.style.cursor = baseCursor;
    ignoreClickUntil = performance.now() + 300;
  });
  window.addEventListener('pointermove', (e) => updatePointer(e), { passive: true });

  let actionCount = 0;
  let lastActionAt = 0;
  let lastTriggerAt = -1e9;
  let statusFadeTimer = 0;
  let statusSettleTimer = 0;
  let statusPaintId = 0;
  let hintTimer = 0;
  let hintShown = false;
  let hintDismissed = false;
  let interacted = false;

  function clearStatusTimers() {
    clearTimeout(statusFadeTimer);
    clearTimeout(statusSettleTimer);
    statusFadeTimer = 0;
    statusSettleTimer = 0;
  }

  function paintStatus(text, fadeMs, replay) {
    if (!statusEl) return;
    const id = ++statusPaintId;
    const apply = () => {
      if (!statusEl || id !== statusPaintId) return;
      statusEl.textContent = text;
      statusEl.classList.remove('is-on');
      void statusEl.offsetWidth;
      statusEl.classList.add('is-on');
      clearTimeout(statusFadeTimer);
      statusFadeTimer = setTimeout(() => {
        if (statusEl && id === statusPaintId) statusEl.classList.remove('is-on');
        statusFadeTimer = 0;
      }, fadeMs);
    };
    if (replay) {
      // 同句重播：先清空文本，再 rAF 写入
      statusEl.textContent = '';
      statusEl.classList.remove('is-on');
      requestAnimationFrame(apply);
    } else {
      apply();
    }
  }

  function playGlobeStatus() {
    clearStatusTimers();
    paintStatus(STATUS_TEXT.globe.first, 2400, false);
    statusSettleTimer = setTimeout(() => {
      statusSettleTimer = 0;
      paintStatus(STATUS_TEXT.globe.settle, 1600, false);
    }, 2800);
  }

  function playFeltStatus() {
    clearStatusTimers();
    paintStatus(STATUS_TEXT.felt.single, 2400, true);
  }

  function dismissHint() {
    if (interacted && hintDismissed) return;
    interacted = true;
    if (hintDismissed) return;
    hintDismissed = true;
    clearTimeout(hintTimer);
    hintTimer = 0;
    if (hintShown) {
      hintShown = false;
      if (statusEl && statusEl.textContent === HINT_TEXT[mode]) {
        statusEl.classList.remove('is-on');
        statusEl.textContent = '';
      }
    }
  }

  function scheduleHint() {
    if (hintDismissed || hintShown) return;
    hintTimer = setTimeout(() => {
      hintTimer = 0;
      if (hintDismissed || actionCount > 0 || !statusEl) return;
      hintShown = true;
      statusEl.textContent = HINT_TEXT[mode];
      statusEl.classList.remove('is-on');
      void statusEl.offsetWidth;
      statusEl.classList.add('is-on');
      hintTimer = setTimeout(() => {
        hintTimer = 0;
        if (!hintShown) return;
        hintShown = false;
        if (statusEl && statusEl.textContent === HINT_TEXT[mode]) {
          statusEl.classList.remove('is-on');
          statusEl.textContent = '';
        }
      }, 8000);
    }, 600);
  }

  window.addEventListener('pointerdown', dismissHint, true);
  window.addEventListener('keydown', dismissHint, true);

  function runAction() {
    if (!built || failed) return;
    dismissHint();
    const now = performance.now();
    actionCount++;
    lastActionAt = now;
    const merged = now - lastTriggerAt < 120;
    lastTriggerAt = now;
    if (!merged) {
      const label = built.trigger();
      if (label) actionBtn.textContent = label;
      if (mode === 'globe') playGlobeStatus();
      else playFeltStatus();
    }
    built.onAction?.(actionCount);
  }
  actionBtn.addEventListener('click', runAction);
  canvas.style.cursor = baseCursor;

  // 到达后 UI 入场
  const startedAt = performance.now();
  let first = true;
  let last = performance.now();
  let statsValue = null;
  let frameNo = 0;

  function draw(now) {
    if (failed) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const t = (now - startedAt) / 1000;
    const introRaw = clamp((now - startedAt) / (reduced ? 180 : 1700), 0, 1);
    const introEase = reduced ? 1 : easeOutCubic(introRaw);
    smooth.x += (pointer.x - smooth.x) * Math.min(1, dt * 3);
    smooth.y += (pointer.y - smooth.y) * Math.min(1, dt * 3);

    built.update(t, dt, {
      introEase,
      reduced,
      introRaw,
      pointer,
      smooth,
      enteredAt: startedAt,
    });

    try {
      renderer.render(scene, camera);
    } catch (err) {
      showFallback(err);
      return;
    }
    frameNo++;

    if (first) {
      first = false;
      root.classList.add('is-ready');
      requestAnimationFrame(() => {
        if (failed) return;
        root.classList.add('is-entered');
        scheduleHint();
      });
    }
    if (frameNo === 4) {
      statsValue = {
        triangles: renderer.info.render.triangles,
        calls: renderer.info.render.calls,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      };
    }
    requestAnimationFrame(draw);
  }

  window.__r4 = {
    mode,
    variant,
    action: ui.action,
    fallback: false,
    error: null,
    get actionCount() {
      return actionCount;
    },
    get lastActionAt() {
      return lastActionAt;
    },
    get stats() {
      return statsValue;
    },
    get pixelRatio() {
      return pixelRatio;
    },
    trigger: runAction,
    inspect() {
      const extra = built.inspect ? built.inspect() : {};
      return {
        energy: 0,
        tilt: { x: 0, y: 0 },
        maxSnowSpeed: 0,
        snowSample: [],
        ...extra,
        mode,
        variant,
        actionCount,
        cursor: baseCursor,
        reduced,
        pixelRatio,
        fallback: failed,
      };
    },
    getScreenTarget() {
      return built.testPoints ? built.testPoints() : null;
    },
    _built: built,
    _renderer: renderer,
  };

  requestAnimationFrame(draw);
}
