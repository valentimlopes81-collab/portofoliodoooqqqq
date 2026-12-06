/* ============================================================
   DOOOQQQQ — interactive 3D chrome logo (home hero)

   The mesh (assets/3d/logo.bin.gz) is generated offline from
   assets/img/logo.png: the logo's silhouette is "inflated" into
   round liquid-chrome tubes, front and back, so it is a real
   object — perspective is real and from behind it reads mirrored.

   Drag (mouse or finger, sideways) to spin it; it keeps the
   momentum and settles back into a slow idle turn. Vertical
   swipes still scroll the page on phones. Rendering pauses when
   the hero is off screen or the tab is hidden.

   Works with nav.js (in-page navigation): window.DQHero.sync()
   mounts the scene when a #hero3d element exists and disposes it
   when it is gone. If WebGL is unavailable the 2D logo stays.
   ============================================================ */

import * as THREE from '../vendor/three/three.module.min.js';
import { MeshoptDecoder } from '../vendor/three/meshopt_decoder.module.js';

const MESH_URL = new URL('../3d/logo.dqm', import.meta.url).href;
let meshDataPromise = null;
let current = null; // { el, dispose }

/* ---------------- mesh loading ----------------
   logo.dqm = 40-byte header + three meshoptimizer-encoded streams:
   int16 positions (quantised to the per-axis extent), 16-bit
   octahedral normals and the triangle index buffer. */

async function fetchMeshData() {
  const [res] = await Promise.all([fetch(MESH_URL), MeshoptDecoder.ready]);
  if (!res.ok) throw new Error('mesh ' + res.status);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'DQ3M') throw new Error('bad mesh');
  const qmax = dv.getUint32(4, true);
  const nv = dv.getUint32(8, true);
  const nf = dv.getUint32(12, true);
  const ext = [dv.getFloat32(16, true), dv.getFloat32(20, true), dv.getFloat32(24, true)];
  const lp = dv.getUint32(28, true), ln = dv.getUint32(32, true), li = dv.getUint32(36, true);
  let off = 40;
  const posBytes = new Uint8Array(nv * 8);
  MeshoptDecoder.decodeVertexBuffer(posBytes, nv, 8, new Uint8Array(buf, off, lp)); off += lp;
  const norBytes = new Uint8Array(nv * 8);
  MeshoptDecoder.decodeVertexBuffer(norBytes, nv, 8, new Uint8Array(buf, off, ln), 'OCTAHEDRAL'); off += ln;
  const idxBytes = new Uint8Array(nf * 3 * 4);
  MeshoptDecoder.decodeIndexBuffer(idxBytes, nf * 3, 4, new Uint8Array(buf, off, li));

  const qp = new Int16Array(posBytes.buffer);
  const qn = new Int16Array(norBytes.buffer);
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    pos[i * 3] = (qp[i * 4] / qmax) * ext[0];
    pos[i * 3 + 1] = (qp[i * 4 + 1] / qmax) * ext[1];
    pos[i * 3 + 2] = (qp[i * 4 + 2] / qmax) * ext[2];
    const x = qn[i * 4], y = qn[i * 4 + 1], z = qn[i * 4 + 2];
    const l = Math.hypot(x, y, z) || 1;
    nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l;
  }
  const index = nv < 65536 ? new Uint16Array(new Uint32Array(idxBytes.buffer)) : new Uint32Array(idxBytes.buffer);
  return { pos, nor, index, ext };
}

/* ---------------- studio environments (reflections) ----------------
   Chrome is only as good as what it reflects, so instead of a generic
   room we light it like a product shot: soft boxes and thin strip
   lights that draw crisp highlight lines along the tubes. */

function studioScene(light) {
  const scene = new THREE.Scene();
  const plane = new THREE.PlaneGeometry(1, 1);
  const grey = (v) => new THREE.Color(v, v, v);
  const basic = (v) => new THREE.MeshBasicMaterial({ color: grey(v), side: THREE.DoubleSide });

  // Classic chrome: a bright "sky" above a dark "ground" with a crisp
  // horizon between them, so every tube gets a light top and a dark belly.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(20, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: grey(light ? 1.05 : 0.05), side: THREE.BackSide })
  );
  const ground = new THREE.Mesh(
    new THREE.SphereGeometry(20, 48, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: grey(light ? 0.035 : 0.0), side: THREE.BackSide })
  );
  sky.position.y = ground.position.y = -1.2;
  scene.add(sky, ground);

  const lamp = (w, h, x, y, z, v) => {
    const m = new THREE.Mesh(plane, basic(v));
    m.scale.set(w, h, 1);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
    return m;
  };

  // soft box overhead, slightly in front of the logo
  lamp(10, 6, 0, 10, 4, light ? 2.6 : 3.4);
  // tall strip lights: these draw the long vertical highlight lines
  lamp(1.1, 14, -9, 1, 4, light ? 3.2 : 6.5);
  lamp(1.1, 14, 9, 1, 3, light ? 3.0 : 5.5);
  lamp(0.8, 12, -6, 0, -9, light ? 2.2 : 4.0);
  lamp(0.8, 12, 7, 0, -8, light ? 2.2 : 3.5);
  // a bright horizon band right at camera height
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 16, 0.6, 64, 1, true),
    new THREE.MeshBasicMaterial({ color: grey(light ? 2.4 : 3.2), side: THREE.BackSide })
  );
  ring.position.y = -1.0;
  scene.add(ring);
  // fill behind the camera so faces turned to the viewer read silver
  lamp(16, 7, 0, 2.5, 13, light ? 0.9 : 0.75);
  if (light) {
    // black flags: give the silver contrast against a white page
    lamp(3.5, 14, -12, 0, 9, 0.0);
    lamp(3.5, 14, 12, 0, -1, 0.0);
    lamp(10, 2.2, 0, 5, 12, 0.0);
  }
  scene.userData.dispose = () => {
    scene.traverse((o) => { if (o.material) o.material.dispose(); if (o.geometry && o.geometry !== plane) o.geometry.dispose(); });
    plane.dispose();
  };
  return scene;
}

/* ---------------- the scene ---------------- */

function mount(el) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hero3d__canvas';
  canvas.setAttribute('aria-hidden', 'true');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    return null; // no WebGL — the 2D logo stays visible
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  el.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envs = {};
  const envFor = (theme) => {
    if (!envs[theme]) {
      const s = studioScene(theme === 'light');
      envs[theme] = pmrem.fromScene(s, 0.02).texture;
      s.userData.dispose();
    }
    return envs[theme];
  };
  const themeNow = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  scene.environment = envFor(themeNow());

  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 1.0,
    roughness: 0.07,
    envMapIntensity: 1.0,
  });

  const pivot = new THREE.Group();
  scene.add(pivot);
  let mesh = null;
  let disposed = false;
  let raf = 0;
  let visible = true;

  /* --- sizing: keep the logo big but always inside the frame --- */
  let w = 1, h = 1;
  function fit() {
    const r = el.getBoundingClientRect();
    w = Math.max(1, Math.round(r.width));
    h = Math.max(1, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, w < 700 ? 2 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Logo is 2 units tall and ~1.8 wide. Fill ~33% of the height on
    // desktop (~30% on phones), at most ~42% of the width on narrow screens.
    // Keep in step with .hero3d__fallback in style.css.
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fracH = w < 700 ? 0.3 : 0.33;
    const distH = 2 / (fracH * 2 * t);
    const distW = 1.9 / (0.42 * 2 * t * camera.aspect);
    camera.position.set(0, 0, Math.max(distH, distW));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    if (!raf) render();
  }

  /* --- interaction: drag to spin with momentum (Palace-style) --- */
  const IDLE = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.08 : 0.32; // rad/s idle spin
  let yaw = 0, pitch = 0;        // starts face-on, matching the 2D logo it replaces
  let vYaw = IDLE, vPitch = 0;
  let dragging = false, lastX = 0, lastY = 0, lastT = 0;
  let hoverX = 0, hoverY = 0, tiltX = 0, tiltY = 0;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  function onDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    dragging = true;
    lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
    vYaw = 0; vPitch = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    el.classList.add('is-grabbing');
  }
  function onMove(e) {
    if (finePointer) {
      const r = el.getBoundingClientRect();
      hoverX = ((e.clientX - r.left) / r.width) * 2 - 1;
      hoverY = ((e.clientY - r.top) / r.height) * 2 - 1;
    }
    if (!dragging) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastT) / 1000;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY; lastT = now;
    const k = 5.2 / Math.max(320, Math.min(w, 1200)); // rad per px
    yaw += dx * k;
    pitch = THREE.MathUtils.clamp(pitch + dy * k, -0.85, 0.85);
    // smoothed release velocity
    vYaw = vYaw * 0.6 + ((dx * k) / dt) * 0.4;
    vPitch = vPitch * 0.6 + ((dy * k) / dt) * 0.4;
    wake();
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    if (performance.now() - lastT > 90) { vYaw *= 0.2; vPitch *= 0.2; } // held still before release
    vYaw = THREE.MathUtils.clamp(vYaw, -14, 14);
    vPitch = THREE.MathUtils.clamp(vPitch, -6, 6);
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    el.classList.remove('is-grabbing');
  }
  function onLeave() { hoverX = 0; hoverY = 0; }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);

  /* --- loop --- */
  let prev = performance.now();
  function step(now) {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (!dragging) {
      // momentum decays back to the idle spin (keeps its direction)
      const target = Math.sign(vYaw || 1) * IDLE;
      vYaw += (target - vYaw) * (1 - Math.exp(-dt * 1.6));
      yaw += vYaw * dt;
      // pitch springs back to upright
      vPitch += (-pitch * 18 - vPitch * 5.5) * dt;
      pitch += vPitch * dt;
    }
    tiltX += (hoverY * 0.12 - tiltX) * (1 - Math.exp(-dt * 4));
    tiltY += (hoverX * 0.18 - tiltY) * (1 - Math.exp(-dt * 4));
    pivot.rotation.set(pitch + tiltX, yaw + tiltY, 0, 'YXZ');
    // a slow float so it feels suspended
    pivot.position.y = Math.sin(now / 1600) * 0.025;
  }
  function render() { renderer.render(scene, camera); }
  function loop(now) {
    raf = 0;
    if (disposed) return;
    step(now);
    render();
    if (visible && !document.hidden) raf = requestAnimationFrame(loop);
  }
  function wake() {
    if (!raf && !disposed && visible && !document.hidden) {
      prev = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }

  const io = new IntersectionObserver((entries) => {
    visible = entries.some((en) => en.isIntersecting);
    if (visible) wake();
  });
  io.observe(el);
  const onVis = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', onVis);
  const ro = new ResizeObserver(fit);
  ro.observe(el);

  const mo = new MutationObserver(() => {
    scene.environment = envFor(themeNow());
    if (!raf) render();
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  if (!meshDataPromise) meshDataPromise = fetchMeshData().catch((e) => { meshDataPromise = null; throw e; });
  meshDataPromise.then((d) => {
    if (disposed) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
    geo.setIndex(new THREE.BufferAttribute(d.index, 1));
    geo.computeBoundingSphere();
    mesh = new THREE.Mesh(geo, material);
    pivot.add(mesh);
    fit();
    prev = performance.now();
    step(prev);
    render();
    // reveal on the next frame so the first paint is the finished model
    requestAnimationFrame(() => { if (!disposed) el.classList.add('is-ready'); });
    wake();
  }).catch(() => { /* keep the 2D logo */ });

  fit();

  function dispose() {
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    io.disconnect(); ro.disconnect(); mo.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    if (mesh) mesh.geometry.dispose();
    material.dispose();
    Object.values(envs).forEach((t) => t.dispose());
    pmrem.dispose();
    renderer.dispose();
    try { renderer.forceContextLoss(); } catch (e) {}
    canvas.remove();
  }
  return { el, dispose };
}

function sync() {
  const el = document.getElementById('hero3d');
  if (current && (!el || current.el !== el || !document.contains(current.el))) {
    current.dispose();
    current = null;
  }
  if (el && !current) current = mount(el);
}

window.DQHero = { sync };
sync();
