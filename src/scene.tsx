import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Lane } from './domain';

const COLORS: Record<Lane['status'], number> = { open: 0x22c55e, busy: 0xf59e0b, closed: 0x64748b, 'self-checkout': 0x38bdf8 };
const CSS_COLORS: Record<Lane['status'], string> = { open: '#22c55e', busy: '#f59e0b', closed: '#64748b', 'self-checkout': '#38bdf8' };
// spherical presets: [theta, phi, radiusScale, targetX, targetZ]
const CAMERAS: Record<string, [number, number, number, number, number]> = { overview: [0.62, 0.92, 1, 0, 1], lanes: [0, 1.02, 0.72, 0, 7], aisles: [-0.95, 1.0, 0.8, -4, -5] };

// deterministic rng so the crowd looks the same on every load
function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SHIRTS = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7, 0xec4899, 0x14b8a6, 0xf97316, 0xe2e8f0, 0x6366f1, 0x84cc16, 0x06b6d4];
const PANTS = [0x1e3a5f, 0x334155, 0x44403c, 0x365314, 0x581c87, 0x7f1d1d, 0x0f766e];
const SKIN = [0xf2c9a0, 0xe0ac82, 0xc68863, 0x9c6644, 0x6f4a2f, 0xffdbb4];
const HAIR = [0x1c1917, 0x44403c, 0x92400e, 0xd6d3d1, 0x78350f, 0x111827];
const CORRIDORS = [-16.4, -11.4, -6.2, -1.0, 4.2, 9.8]; // walkable x between shelves

interface Person {
  group: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  head: THREE.Group; cart: THREE.Group | null; phase: number;
}
interface Waypoint { x: number; z: number; pause: number; face?: number }
interface Walker {
  p: Person; speed: number; queue: Waypoint[]; pauseLeft: number; heading: number;
  browse: boolean; refill: (w: Walker) => void;
}

export default function StoreScene({ lanes, selected, onSelect, camera }: { lanes: Lane[]; selected: number; onSelect: (id: number) => void; camera: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const state = useRef<{ lanes: Lane[]; selected: number; camera: string }>({ lanes, selected, camera });
  state.current = { lanes, selected, camera };
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setFailed(true);
      return;
    }
    const H = 340;
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(el.clientWidth || 800, H);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none'; // we handle drag/pinch ourselves
    renderer.domElement.style.cursor = 'grab';
    el.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => { e.preventDefault(); setFailed(true); };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1220); renderer.setClearColor(0x0b1220, 1);
    const cam = new THREE.PerspectiveCamera(45, (el.clientWidth || 800) / H, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.15));
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const dir = new THREE.DirectionalLight(0xffffff, 2.2); dir.position.set(10, 18, 8); scene.add(dir);

    // shared geometry/material caches — hundreds of simple meshes, few programs
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const sphereGeo = new THREE.SphereGeometry(0.5, 14, 10);
    const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const mat = (color: number, opts: { emissive?: number; wire?: boolean; rough?: number } = {}) => {
      const key = `${color}|${opts.emissive ?? ''}|${opts.wire ? 1 : 0}`;
      let m = matCache.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({
          color, roughness: opts.rough ?? 0.85, wireframe: !!opts.wire,
          ...(opts.emissive !== undefined ? { emissive: opts.emissive, emissiveIntensity: 0.85 } : {}),
        });
        matCache.set(key, m);
      }
      return m;
    };
    const box = (parent: THREE.Object3D, w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, opts?: { emissive?: number; wire?: boolean }) => {
      const m = new THREE.Mesh(boxGeo, mat(color, opts));
      m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
    };

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 30), new THREE.MeshStandardMaterial({ color: 0x24365e }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const grid = new THREE.GridHelper(46, 23, 0x2b3f66, 0x1e2c4a); grid.position.y = 0.01; scene.add(grid);
    // checkout apron + entrance mat
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(30, 9.5), mat(0x2c4066));
    apron.rotation.x = -Math.PI / 2; apron.position.set(0, 0.02, 10.2); scene.add(apron);
    const mat1 = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), mat(0x14532d));
    mat1.rotation.x = -Math.PI / 2; mat1.position.set(15.5, 0.03, 11.5); scene.add(mat1);
    // entrance doors (right wall) with glowing sign
    box(scene, 0.3, 3.4, 5.6, 0x334155, 18.6, 1.7, 11.5);
    box(scene, 0.16, 2.7, 2.4, 0x7dd3fc, 18.42, 1.35, 10.2, { emissive: 0x0369a1 });
    box(scene, 0.16, 2.7, 2.4, 0x7dd3fc, 18.42, 1.35, 12.8, { emissive: 0x0369a1 });
    box(scene, 0.2, 0.55, 4.6, 0x22c55e, 18.45, 3.25, 11.5, { emissive: 0x15803d });

    const palette = [0x22c55e, 0xef4444, 0xf59e0b, 0x38bdf8, 0xa78bfa, 0xfb7185];
    // shelves + instanced products (one draw call for ~210 items)
    const productMesh = new THREE.InstancedMesh(boxGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), 5 * 42);
    const dummy = new THREE.Object3D(); const tmpColor = new THREE.Color();
    let pi = 0;
    for (let a = 0; a < 5; a++) {
      const x = -14 + a * 5.2;
      box(scene, 1.4, 2.6, 14, 0x52637d, x, 1.3, -5);
      box(scene, 1.7, 0.18, 14.3, 0x64748b, x, 2.68, -5); // shelf cap
      box(scene, 1.8, 0.5, 0.3, palette[a % palette.length], x, 2.95, 2.1, { emissive: palette[a % palette.length] }); // aisle sign
      for (let i = 0; i < 42; i++) {
        dummy.position.set(x + (i % 2 ? 0.78 : -0.78), 0.55 + (i % 4) * 0.62, -11 + Math.floor(i / 4) * 1.15);
        dummy.scale.set(0.32, 0.42, 0.32); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        productMesh.setMatrixAt(pi, dummy.matrix);
        productMesh.setColorAt(pi, tmpColor.setHex(palette[(a + i) % palette.length]));
        pi++;
      }
    }
    scene.add(productMesh);
    // produce tables front-left for browsing interest
    for (let tI = 0; tI < 3; tI++) {
      const tx = -16.5 + tI * 3.4;
      box(scene, 2.8, 0.9, 1.6, 0x475569, tx, 0.45, 4.6);
      for (let i = 0; i < 8; i++) {
        const s = new THREE.Mesh(sphereGeo, mat(palette[(tI + i) % palette.length]));
        s.scale.setScalar(0.42); s.position.set(tx - 1.1 + (i % 4) * 0.72, 1.08, 4.25 + Math.floor(i / 4) * 0.7); scene.add(s);
      }
    }

    const laneMeshes: THREE.Mesh[] = []; const beacons: THREE.Mesh[] = [];
    const laneX = (i: number) => -9 + i * 6;
    state.current.lanes.forEach((lane, i) => {
      const x = laneX(i);
      const add = (mesh: THREE.Mesh) => { mesh.userData.laneId = lane.id; scene.add(mesh); laneMeshes.push(mesh); return mesh; };
      const belt = add(new THREE.Mesh(boxGeo, mat(0x475569))); belt.scale.set(1.6, 0.9, 4.6); belt.position.set(x, 0.45, 8);
      const top = add(new THREE.Mesh(boxGeo, mat(0x111827))); top.scale.set(1.7, 0.12, 4.7); top.position.set(x, 0.96, 8);
      const screen = add(new THREE.Mesh(boxGeo, mat(0x0ea5e9, { emissive: 0x0369a1 }))); screen.scale.set(1.1, 0.8, 0.08);
      screen.position.set(x, 1.75, 6.1); screen.rotation.x = -0.25;
      const pole = new THREE.Mesh(cylGeo, mat(0x94a3b8)); pole.scale.set(0.1, 1.6, 0.1); pole.position.set(x + 0.7, 1.7, 6.1); scene.add(pole);
      const beacon = add(new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: COLORS[lane.status], emissive: COLORS[lane.status], emissiveIntensity: 0.9 })));
      beacon.scale.setScalar(0.48); beacon.position.set(x + 0.7, 2.65, 6.1); beacons.push(beacon);
      // bagging counter + queue rails
      box(scene, 1.7, 0.85, 1.1, 0x64748b, x, 0.43, 5.2);
      if (lane.status !== 'closed') {
        box(scene, 0.08, 0.75, 5.4, 0x94a3b8, x - 1.15, 0.38, 12.6);
        box(scene, 0.08, 0.75, 5.4, 0x94a3b8, x + 1.15, 0.38, 12.6);
      }
    });

    // ---------- people ----------
    const rng = mulberry(20261226);
    const pick = <T,>(arr: T[]) => arr[Math.floor(rng() * arr.length)];
    function makeCart(withGroceries = true): THREE.Group {
      const g = new THREE.Group();
      const basket = new THREE.Mesh(boxGeo, mat(0xcbd5e1, { wire: true }));
      basket.scale.set(0.85, 0.62, 1.15); basket.position.y = 0.72; g.add(basket);
      box(g, 0.9, 0.07, 0.07, 0xef4444, 0, 1.06, -0.62); // handle
      box(g, 0.8, 0.06, 1.05, 0x94a3b8, 0, 0.38, 0); // lower rack
      [[-0.36, -0.45], [0.36, -0.45], [-0.36, 0.45], [0.36, 0.45]].forEach(([wx, wz]) => {
        const wheel = new THREE.Mesh(cylGeo, mat(0x1f2937));
        wheel.scale.set(0.16, 0.07, 0.16); wheel.rotation.z = Math.PI / 2; wheel.position.set(wx, 0.09, wz); g.add(wheel);
      });
      if (withGroceries) for (let i = 0; i < 4; i++) box(g, 0.34, 0.4, 0.34, pick(palette), -0.2 + (i % 2) * 0.4, 0.95, -0.28 + Math.floor(i / 2) * 0.5);
      return g;
    }
    function makePerson(opts: { shirt?: number; pants?: number; cart?: boolean; basket?: boolean; bags?: boolean; apron?: boolean; scale?: number } = {}): Person {
      const g = new THREE.Group();
      const shirt = opts.shirt ?? pick(SHIRTS); const pants = opts.pants ?? pick(PANTS);
      const skin = pick(SKIN); const hair = pick(HAIR);
      const legL = new THREE.Group(); legL.position.set(-0.14, 0.82, 0); g.add(legL);
      const legR = new THREE.Group(); legR.position.set(0.14, 0.82, 0); g.add(legR);
      box(legL, 0.2, 0.82, 0.24, pants, 0, -0.41, 0); box(legR, 0.2, 0.82, 0.24, pants, 0, -0.41, 0);
      box(legL, 0.22, 0.1, 0.34, 0x111827, 0, -0.8, 0.05); box(legR, 0.22, 0.1, 0.34, 0x111827, 0, -0.8, 0.05);
      const torso = new THREE.Mesh(cylGeo, mat(shirt)); torso.scale.set(0.62, 0.78, 0.46); torso.position.y = 1.2; g.add(torso);
      if (opts.apron) box(g, 0.52, 0.66, 0.06, 0x065f46, 0, 1.14, 0.24);
      const head = new THREE.Group(); head.position.y = 1.78; g.add(head);
      const skull = new THREE.Mesh(sphereGeo, mat(skin)); skull.scale.setScalar(0.44); head.add(skull);
      const cap = new THREE.Mesh(sphereGeo, mat(hair)); cap.scale.set(0.46, 0.34, 0.46); cap.position.y = 0.09; head.add(cap);
      const armL = new THREE.Group(); armL.position.set(-0.36, 1.48, 0); g.add(armL);
      const armR = new THREE.Group(); armR.position.set(0.36, 1.48, 0); g.add(armR);
      box(armL, 0.16, 0.68, 0.18, shirt, 0, -0.3, 0); box(armR, 0.16, 0.68, 0.18, shirt, 0, -0.3, 0);
      const handL = new THREE.Mesh(sphereGeo, mat(skin)); handL.scale.setScalar(0.17); handL.position.y = -0.66; armL.add(handL);
      const handR = new THREE.Mesh(sphereGeo, mat(skin)); handR.scale.setScalar(0.17); handR.position.y = -0.66; armR.add(handR);
      let cart: THREE.Group | null = null;
      if (opts.cart) { cart = makeCart(); cart.position.set(0, 0, 1.05); g.add(cart); }
      if (opts.basket) box(armL, 0.42, 0.34, 0.3, 0xdc2626, 0, -0.85, 0.1, { wire: true });
      if (opts.bags) { box(armL, 0.34, 0.46, 0.2, 0xf8fafc, 0, -0.92, 0); box(armR, 0.34, 0.46, 0.2, 0xfde68a, 0, -0.92, 0); }
      g.scale.setScalar(opts.scale ?? 0.94 + rng() * 0.14);
      scene.add(g);
      return { group: g, armL, armR, legL, legR, head, cart, phase: rng() * Math.PI * 2 };
    }
    const angleLerp = (a: number, b: number, t: number) => {
      let d = (b - a) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      return a + d * t;
    };
    // pose a person: walking (speed>0), browsing (reach), or idle sway
    function pose(p: Person, dt: number, speed: number, mode: 'walk' | 'browse' | 'idle' | 'push', t: number) {
      if (speed > 0.05) {
        p.phase += dt * speed * 4.4;
        const s = Math.sin(p.phase);
        p.legL.rotation.x = s * 0.62; p.legR.rotation.x = -s * 0.62;
        p.group.position.y = Math.abs(Math.cos(p.phase)) * 0.055;
        if (mode === 'push') { p.armL.rotation.x = -0.82 + s * 0.05; p.armR.rotation.x = -0.82 - s * 0.05; }
        else { p.armL.rotation.x = -s * 0.55; p.armR.rotation.x = s * 0.55; }
        p.head.rotation.x = 0.06;
      } else if (mode === 'browse') {
        p.legL.rotation.x *= 0.85; p.legR.rotation.x *= 0.85; p.group.position.y = 0;
        p.armR.rotation.x = -1.25 + Math.sin(t * 1.7 + p.phase) * 0.28; // reaching for shelf
        p.armL.rotation.x = p.cart ? -0.82 : -0.25;
        p.head.rotation.x = -0.12 + Math.sin(t * 0.9 + p.phase) * 0.1;
      } else {
        p.legL.rotation.x *= 0.85; p.legR.rotation.x *= 0.85; p.group.position.y = Math.sin(t * 1.6 + p.phase) * 0.012;
        p.armL.rotation.x = p.cart ? -0.82 : Math.sin(t * 1.3 + p.phase) * 0.07;
        p.armR.rotation.x = p.cart ? -0.82 : -Math.sin(t * 1.3 + p.phase) * 0.07;
        p.head.rotation.y = Math.sin(t * 0.55 + p.phase) * 0.3;
      }
    }
    function stepWalker(w: Walker, dt: number, t: number) {
      const pos = w.p.group.position;
      if (w.queue.length === 0) w.refill(w);
      const wp = w.queue[0];
      if (!wp) { pose(w.p, dt, 0, 'idle', t); return; }
      if (w.pauseLeft > 0) {
        w.pauseLeft -= dt;
        if (wp.face !== undefined) w.heading = angleLerp(w.heading, wp.face, Math.min(1, dt * 5));
        w.p.group.rotation.y = w.heading;
        pose(w.p, dt, 0, w.browse ? 'browse' : 'idle', t);
        if (w.pauseLeft <= 0) { w.queue.shift(); w.browse = false; }
        return;
      }
      const dx = wp.x - pos.x, dz = wp.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.22) {
        pos.x = wp.x; pos.z = wp.z;
        if (wp.pause > 0) { w.pauseLeft = wp.pause; w.browse = wp.face !== undefined; }
        else w.queue.shift();
        pose(w.p, dt, 0, 'idle', t);
        return;
      }
      const step = Math.min(dist, w.speed * dt);
      pos.x += (dx / dist) * step; pos.z += (dz / dist) * step;
      w.heading = angleLerp(w.heading, Math.atan2(dx, dz), Math.min(1, dt * 6));
      w.p.group.rotation.y = w.heading;
      pose(w.p, dt, w.speed, w.p.cart ? 'push' : 'walk', t);
    }

    // aisle shoppers: browse stops, cross-aisle turns at both ends
    const shoppers: Walker[] = [];
    const shopperRoute = (w: Walker) => {
      const pos = w.p.group.position;
      const cur = CORRIDORS.reduce((best, c) => (Math.abs(c - pos.x) < Math.abs(best - pos.x) ? c : best), CORRIDORS[0]);
      const stops = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < stops; i++) {
        const z = -10.5 + rng() * 13;
        const face = rng() > 0.5 ? Math.PI / 2 : -Math.PI / 2; // turn to shelf
        w.queue.push({ x: cur, z, pause: 1.6 + rng() * 3.2, face });
      }
      const endZ = rng() > 0.45 ? 4.3 : -13.1;
      const next = pick(CORRIDORS);
      w.queue.push({ x: cur, z: endZ, pause: 0 });
      w.queue.push({ x: next, z: endZ, pause: rng() > 0.7 ? 1.2 : 0, face: endZ > 0 ? Math.PI : 0 });
      if (rng() > 0.6) w.queue.push({ x: next, z: -2 + rng() * 5, pause: 2 + rng() * 2, face: rng() > 0.5 ? Math.PI / 2 : -Math.PI / 2 });
    };
    for (let i = 0; i < 11; i++) {
      const p = makePerson({ cart: i % 3 !== 2, basket: i % 3 === 2 });
      const cx = pick(CORRIDORS);
      p.group.position.set(cx, 0, -11 + rng() * 14);
      const w: Walker = { p, speed: 1.05 + rng() * 0.55, queue: [], pauseLeft: 0, heading: rng() * Math.PI * 2, browse: false, refill: shopperRoute };
      // stagger: start mid-route so store is alive immediately
      shopperRoute(w);
      if (i % 3 === 0 && w.queue[0]) { w.pauseLeft = 1 + rng() * 3; w.browse = true; }
      shoppers.push(w);
    }
    // entrance/exit flow with bags
    const flow: Walker[] = [];
    for (let i = 0; i < 3; i++) {
      const p = makePerson({ bags: i !== 1, cart: i === 1 });
      p.group.position.set(15.5, 0, 11.5);
      const route = (w: Walker) => {
        const c = pick(CORRIDORS.slice(2));
        w.queue.push(
          { x: 13.5, z: 11.5, pause: 0 }, { x: 11.5, z: 6.5, pause: 0 },
          { x: c, z: 4.3, pause: 0 }, { x: c, z: -4 - rng() * 6, pause: 2 + rng() * 2.5, face: Math.PI / 2 },
          { x: c, z: 4.3, pause: 0 }, { x: 12.5, z: 8.5, pause: 0 },
          { x: 15.5, z: 11.5, pause: 1.4, face: Math.PI / 2 }, { x: 17.9, z: 11.5, pause: 0.8, face: Math.PI / 2 },
        );
      };
      const w: Walker = { p, speed: 1.25 + rng() * 0.4, queue: [], pauseLeft: i * 2.2, heading: -Math.PI / 2, browse: false, refill: route };
      route(w);
      // offset each walker along its route
      for (let s = 0; s < i * 2 && w.queue.length > 1; s++) { const wp = w.queue.shift()!; p.group.position.set(wp.x, 0, wp.z); }
      flow.push(w);
    }
    // restock staff with pallet jack, back aisle <-> shelf
    interface Staff { w: Walker; crate: THREE.Group }
    const staff: Staff[] = [];
    for (let i = 0; i < 2; i++) {
      const p = makePerson({ shirt: 0x065f46, pants: 0x1f2937, apron: true });
      const jack = new THREE.Group();
      box(jack, 0.14, 0.1, 1.5, 0xf59e0b, -0.3, 0.12, 0.4); box(jack, 0.14, 0.1, 1.5, 0xf59e0b, 0.3, 0.12, 0.4);
      box(jack, 1.0, 0.14, 1.3, 0xb45309, 0, 0.24, 0.45); // pallet
      box(jack, 0.85, 0.7, 0.85, 0xd6a35c, 0, 0.66, 0.45);
      box(jack, 0.7, 0.55, 0.7, 0xc98f4e, 0, 1.28, 0.45);
      box(jack, 0.08, 0.08, 0.9, 0x374151, 0, 0.85, -0.55); // handle toward staff
      jack.position.set(0, 0, 1.25); p.group.add(jack);
      const aisleX = CORRIDORS[i + 1];
      p.group.position.set(aisleX, 0, -13.2);
      const route = (w: Walker) => {
        const z = -9 + rng() * 9;
        w.queue.push(
          { x: aisleX, z, pause: 3.2, face: i % 2 ? Math.PI / 2 : -Math.PI / 2 },
          { x: aisleX, z: -13.2, pause: 2.0, face: Math.PI },
          { x: CORRIDORS[i + 2], z: -13.2, pause: 0 },
          { x: CORRIDORS[i + 2], z: -6 - rng() * 5, pause: 3.2, face: -Math.PI / 2 },
          { x: CORRIDORS[i + 2], z: -13.2, pause: 1.6, face: Math.PI },
          { x: aisleX, z: -13.2, pause: 0 },
        );
      };
      const w: Walker = { p, speed: 0.95, queue: [], pauseLeft: i * 3, heading: 0, browse: false, refill: route };
      route(w);
      staff.push({ w, crate: jack });
    }

    // cashiers + self-checkout user + belt items
    interface Cashier { p: Person; laneIdx: number }
    const cashiers: Cashier[] = [];
    const beltItems: { mesh: THREE.Mesh; laneIdx: number; off: number; xOff: number }[] = [];
    state.current.lanes.forEach((lane, i) => {
      const x = laneX(i);
      if (lane.status === 'open' || lane.status === 'busy') {
        const p = makePerson({ shirt: 0x065f46, pants: 0x1f2937, apron: true });
        p.group.position.set(x + 1.45, 0, 6.9); p.group.rotation.y = -Math.PI / 2.4;
        cashiers.push({ p, laneIdx: i });
      }
      if (lane.status === 'self-checkout') {
        const p = makePerson({ cart: true });
        p.group.position.set(x - 1.5, 0, 7.6); p.group.rotation.y = Math.PI / 2;
        cashiers.push({ p, laneIdx: i });
      }
      if (lane.status !== 'closed') {
        for (let k = 0; k < 6; k++) {
          const m = box(scene, 0.34, 0.4, 0.34, palette[(i + k) % palette.length], x, 1.22, 8);
          beltItems.push({ mesh: m, laneIdx: i, off: k * 0.62, xOff: (k % 2 ? 0.3 : -0.3) });
        }
      }
    });

    // checkout queues: advance, unload at belt, exit with bags, rejoin at back
    interface Queuer { p: Person; laneIdx: number; slot: number; mode: 'queue' | 'checkout' | 'exit' | 'enter'; timer: number; heading: number }
    const queuers: Queuer[] = [];
    const queuePos = (laneIdx: number, slot: number) => ({ x: laneX(laneIdx), z: 11.6 + slot * 1.95 });
    state.current.lanes.forEach((lane, i) => {
      const count = lane.status === 'closed' ? 0 : Math.min(4, Math.max(lane.queue, lane.status === 'busy' ? 3 : 1));
      for (let s = 0; s < count; s++) {
        const p = makePerson({ cart: s % 3 !== 2, basket: s % 3 === 2 });
        const pos = s === 0 ? { x: laneX(i) - 1.55, z: 8.6 } : queuePos(i, s - 1);
        p.group.position.set(pos.x, 0, pos.z);
        p.group.rotation.y = s === 0 ? Math.PI / 2 : Math.PI;
        queuers.push({ p, laneIdx: i, slot: s, mode: s === 0 ? 'checkout' : 'queue', timer: 5 + i * 2.5 + s, heading: p.group.rotation.y });
      }
    });
    const laneTimers = state.current.lanes.map((_, i) => 6 + i * 3);
    function stepQueuers(dt: number, t: number) {
      const lanesNow = state.current.lanes;
      queuers.forEach((q) => {
        const lane = lanesNow[q.laneIdx];
        const active = lane && lane.status !== 'closed';
        q.p.group.visible = !!active;
        if (!active) return;
        const pos = q.p.group.position;
        let target: { x: number; z: number } | null = null;
        let face: number | null = null;
        if (q.mode === 'checkout') {
          target = { x: laneX(q.laneIdx) - 1.55, z: 8.6 }; face = Math.PI / 2;
          q.timer -= dt;
          // unloading: reach to cart, place on belt
          if (Math.hypot(target.x - pos.x, target.z - pos.z) < 0.3) {
            q.p.legL.rotation.x *= 0.85; q.p.legR.rotation.x *= 0.85; pos.y = 0;
            q.p.armR.rotation.x = -1.15 + Math.sin(t * 3.1 + q.p.phase) * 0.45;
            q.p.armL.rotation.x = -0.7 + Math.cos(t * 3.1 + q.p.phase) * 0.3;
            q.p.head.rotation.x = 0.18;
          }
          if (q.timer <= 0) { q.mode = 'exit'; }
        } else if (q.mode === 'exit') {
          target = { x: 17.6, z: 11.5 };
          if (Math.hypot(target.x - pos.x, target.z - pos.z) < 0.6) {
            // respawn at entrance, walk to back of this lane's queue
            pos.set(17.6, 0, 10.2);
            q.mode = 'enter';
            const others = queuers.filter((o) => o.laneIdx === q.laneIdx && o !== q && o.mode !== 'exit' && o.mode !== 'enter');
            q.slot = others.length + 1;
          }
        } else if (q.mode === 'enter') {
          const back = queuePos(q.laneIdx, Math.max(0, q.slot - 1));
          target = { x: back.x, z: Math.max(back.z, 12.4) };
          if (Math.hypot(target.x - pos.x, target.z - pos.z) < 0.35) q.mode = 'queue';
        } else {
          const qp = queuePos(q.laneIdx, Math.max(0, q.slot - 1));
          target = qp; face = Math.PI;
        }
        if (!target) return;
        const dx = target.x - pos.x, dz = target.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.14 && q.mode !== 'checkout') {
          const speed = q.mode === 'exit' || q.mode === 'enter' ? 1.7 : 0.85;
          const step = Math.min(dist, speed * dt);
          pos.x += (dx / dist) * step; pos.z += (dz / dist) * step;
          q.heading = angleLerp(q.heading, Math.atan2(dx, dz), Math.min(1, dt * 6));
          q.p.group.rotation.y = q.heading;
          pose(q.p, dt, speed, q.p.cart ? 'push' : 'walk', t);
        } else if (q.mode !== 'checkout') {
          if (face !== null) { q.heading = angleLerp(q.heading, face, Math.min(1, dt * 5)); q.p.group.rotation.y = q.heading; }
          pose(q.p, dt, 0, 'idle', t);
        } else {
          q.heading = angleLerp(q.heading, face ?? q.heading, Math.min(1, dt * 5));
          q.p.group.rotation.y = q.heading;
          if (dist > 0.14) {
            const step = Math.min(dist, 1.1 * dt);
            pos.x += (dx / dist) * step; pos.z += (dz / dist) * step;
            pose(q.p, dt, 1.1, q.p.cart ? 'push' : 'walk', t);
          }
        }
      });
      // promote next in line when checkout frees up (busy lanes cycle slower = longer wait)
      lanesNow.forEach((lane, i) => {
        if (lane.status === 'closed') return;
        laneTimers[i] -= dt;
        const inLane = queuers.filter((q) => q.laneIdx === i);
        const checking = inLane.some((q) => q.mode === 'checkout');
        if (!checking && laneTimers[i] <= 0) {
          const next = inLane.filter((q) => q.mode === 'queue').sort((a, b) => a.slot - b.slot)[0];
          if (next) {
            next.mode = 'checkout';
            next.timer = lane.status === 'busy' ? 9 : lane.status === 'self-checkout' ? 7 : 6;
            inLane.forEach((q) => { if (q.mode === 'queue') q.slot = Math.max(1, q.slot - 1); });
            next.slot = 0;
          }
          laneTimers[i] = 1.2;
        }
      });
    }

    const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
    // Orbit state (custom, touch-first): drag rotates, pinch/wheel zooms, tap selects lane
    const baseRadius = () => ((el.clientWidth || 800) / H < 1.2 ? 40 : 34);
    let theta = 0.62, phi = 0.92, radius = baseRadius();
    let thetaGoal = theta, phiGoal = phi, radiusGoal = radius;
    const target = new THREE.Vector3(0, 1, 1); const targetGoal = target.clone();
    let lastCamera = '';
    const applyPreset = (name: string) => {
      const c = CAMERAS[name] ?? CAMERAS.overview;
      thetaGoal = c[0]; phiGoal = c[1]; radiusGoal = baseRadius() * c[2]; targetGoal.set(c[3], 1, c[4]);
    };
    applyPreset(state.current.camera); theta = thetaGoal; phi = phiGoal; radius = radiusGoal; target.copy(targetGoal); lastCamera = state.current.camera;
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0, pinchDist = 0;
    const onDown = (e: PointerEvent) => { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; pinchDist = 0; try { renderer.domElement.setPointerCapture(e.pointerId); } catch { /* iOS older */ } };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId); if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const pts = [...pointers.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchDist > 0 && d > 0) radiusGoal = THREE.MathUtils.clamp(radiusGoal * (pinchDist / d), 16, 70);
        pinchDist = d; moved += 10; return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      thetaGoal -= dx * 0.006;
      phiGoal = THREE.MathUtils.clamp(phiGoal - dy * 0.005, 0.3, 1.35);
    };
    const onUp = (e: PointerEvent) => {
      const wasTap = pointers.size === 1 && moved < 8;
      pointers.delete(e.pointerId); pinchDist = 0;
      if (!wasTap) return;
      const r = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, cam);
      const hit = ray.intersectObjects(laneMeshes)[0];
      if (hit) selectRef.current(hit.object.userData.laneId);
    };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); radiusGoal = THREE.MathUtils.clamp(radiusGoal + e.deltaY * 0.04, 16, 70); };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointercancel', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const resize = () => {
      const w = el.clientWidth || 800;
      renderer.setSize(w, H);
      cam.aspect = w / H;
      cam.updateProjectionMatrix();
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(el);
    window.addEventListener('resize', resize);
    resize();

    let raf = 0; const clock = new THREE.Clock();
    let simTime = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const rawDt = clock.getDelta();
      const dt = reducedMotion || document.hidden ? 0 : Math.min(rawDt, 0.05);
      simTime += dt;
      const t = simTime; const s = state.current;
      beacons.forEach((b, i) => { const lane = s.lanes[i]; if (!lane) return; (b.material as THREE.MeshStandardMaterial).color.setHex(COLORS[lane.status]); (b.material as THREE.MeshStandardMaterial).emissive.setHex(COLORS[lane.status]); b.scale.setScalar(reducedMotion ? 0.62 : lane.id === s.selected ? 0.7 + Math.sin(t * 5) * 0.08 : 0.48); });
      if (dt > 0) {
        shoppers.forEach((w) => stepWalker(w, dt, t));
        flow.forEach((w) => stepWalker(w, dt, t));
        staff.forEach(({ w }) => {
          stepWalker(w, dt, t);
          // while paused at shelf, lift arms as if stocking
          if (w.pauseLeft > 0) { w.p.armR.rotation.x = -1.5 + Math.sin(t * 2.4 + w.p.phase) * 0.35; w.p.armL.rotation.x = -1.1 + Math.cos(t * 2.4 + w.p.phase) * 0.3; }
        });
        stepQueuers(dt, t);
        cashiers.forEach(({ p, laneIdx }) => {
          const lane = s.lanes[laneIdx];
          const active = lane && lane.status !== 'closed';
          p.group.visible = !!active;
          if (!active) return;
          // scan motion: arm sweeps item across scanner, torso twists, head tracks belt
          p.armR.rotation.x = -1.05 + Math.sin(t * 3.4 + p.phase) * 0.5;
          p.armR.rotation.z = Math.cos(t * 3.4 + p.phase) * 0.35;
          p.armL.rotation.x = -0.55 + Math.sin(t * 1.7 + p.phase) * 0.2;
          p.group.rotation.y = (lane.status === 'self-checkout' ? Math.PI / 2 : -Math.PI / 2.4) + Math.sin(t * 1.7 + p.phase) * 0.16;
          p.head.rotation.x = 0.22;
          p.group.position.y = Math.abs(Math.sin(t * 3.4 + p.phase)) * 0.02;
        });
        beltItems.forEach((item) => {
          const lane = s.lanes[item.laneIdx];
          const active = lane && lane.status !== 'closed';
          item.mesh.visible = !!active;
          if (!active) return;
          const travel = ((t * 0.62 + item.off) % 3.7);
          item.mesh.position.set(laneX(item.laneIdx) + item.xOff, 1.22, 9.9 - travel);
          item.mesh.rotation.y = Math.sin(item.off * 7) * 0.3;
        });
      }
      if (s.camera !== lastCamera) { lastCamera = s.camera; applyPreset(s.camera); }
      theta += (thetaGoal - theta) * 0.12; phi += (phiGoal - phi) * 0.12; radius += (radiusGoal - radius) * 0.12;
      target.lerp(targetGoal, 0.12);
      cam.position.set(
        target.x + radius * Math.sin(phi) * Math.sin(theta),
        target.y + radius * Math.cos(phi),
        target.z + radius * Math.sin(phi) * Math.cos(theta),
      );
      cam.lookAt(target);
      renderer.render(scene, cam);
    };
    try { animate(); } catch { setFailed(true); }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointercancel', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry && mesh.geometry !== boxGeo && mesh.geometry !== sphereGeo && mesh.geometry !== cylGeo) mesh.geometry.dispose();
        const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else if (m && ![...matCache.values()].includes(m as THREE.MeshStandardMaterial)) m.dispose();
      });
      boxGeo.dispose(); sphereGeo.dispose(); cylGeo.dispose();
      matCache.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss(); // release the WebGL context so tab switches don't exhaust the browser cap
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    // 2D fallback map — same lanes, still clickable, when WebGL is unavailable/lost
    return (
      <div className="w-full overflow-hidden rounded-xl bg-[#0b1220] p-4" style={{ minHeight: 340 }}>
        <p className="mb-3 text-sm font-bold text-slate-300">Store floor (2D view — 3D unavailable on this device) · tap a lane</p>
        <div className="mb-4 grid grid-cols-5 gap-2">
          {['Produce', 'Bakery', 'Dairy', 'Meat', 'Pantry'].map((a) => (
            <div key={a} className="rounded-lg bg-slate-700/70 px-2 py-6 text-center text-xs font-bold text-slate-200">{a}<br /><span className="font-normal text-slate-400">aisle</span></div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {lanes.map((l) => (
            <button key={l.id} onClick={() => onSelect(l.id)} className={`rounded-lg border-2 p-3 text-left text-white ${selected === l.id ? 'border-emerald-400 bg-slate-700' : 'border-slate-600 bg-slate-800'}`}>
              <span className="mr-2 inline-block h-3 w-3 rounded-full" style={{ background: CSS_COLORS[l.status] }} />
              <b>Lane {l.id}</b> · {l.status}
              <br /><span className="text-xs text-slate-400">{l.cashier} · queue {l.queue}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="relative w-full overflow-hidden rounded-xl bg-[#0b1220]" style={{ height: 340 }}>
      <div ref={ref} className="absolute inset-0" />
      <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-slate-200">Live store · drag to rotate · pinch to zoom · tap a lane</span>
    </div>
  );
}
