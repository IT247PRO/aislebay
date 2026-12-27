import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Lane } from './domain';

const COLORS: Record<Lane['status'], number> = { open: 0x22c55e, busy: 0xf59e0b, closed: 0x64748b, 'self-checkout': 0x38bdf8 };
const CSS_COLORS: Record<Lane['status'], string> = { open: '#22c55e', busy: '#f59e0b', closed: '#64748b', 'self-checkout': '#38bdf8' };
const CAMERAS: Record<string, [number, number, number]> = { overview: [17, 15, 21], lanes: [0, 9, 24], aisles: [-16, 7, 8] };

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(el.clientWidth || 800, H);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'manipulation';
    el.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => { e.preventDefault(); setFailed(true); };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1220); scene.fog = new THREE.Fog(0x0b1220, 34, 75);
    const cam = new THREE.PerspectiveCamera(45, (el.clientWidth || 800) / H, 0.1, 200);
    const start = CAMERAS[state.current.camera] ?? CAMERAS.overview;
    cam.position.set(start[0], start[1], start[2]); // start at the viewpoint, not inside the geometry
    cam.lookAt(0, 1, 4);
    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const dir = new THREE.DirectionalLight(0xffffff, 1.8); dir.position.set(10, 18, 8); scene.add(dir);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 30), new THREE.MeshStandardMaterial({ color: 0x16213a }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const grid = new THREE.GridHelper(46, 23, 0x2b3f66, 0x1e2c4a); grid.position.y = 0.01; scene.add(grid);
    const palette = [0x22c55e, 0xef4444, 0xf59e0b, 0x38bdf8, 0xa78bfa, 0xfb7185];
    for (let a = 0; a < 5; a++) {
      const x = -14 + a * 5.2;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 14), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      shelf.position.set(x, 1.3, -5); scene.add(shelf);
      for (let i = 0; i < 42; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), new THREE.MeshStandardMaterial({ color: palette[(a + i) % palette.length] }));
        b.position.set(x + (i % 2 ? 0.78 : -0.78), 0.55 + (i % 4) * 0.62, -11 + Math.floor(i / 4) * 1.15); scene.add(b);
      }
    }
    const laneMeshes: THREE.Mesh[] = []; const beacons: THREE.Mesh[] = [];
    state.current.lanes.forEach((lane, i) => {
      const x = -9 + i * 6;
      const add = (mesh: THREE.Mesh) => { mesh.userData.laneId = lane.id; scene.add(mesh); laneMeshes.push(mesh); return mesh; };
      const belt = add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 4.6), new THREE.MeshStandardMaterial({ color: 0x475569 })));
      belt.position.set(x, 0.45, 8);
      const top = add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 4.7), new THREE.MeshStandardMaterial({ color: 0x111827 })));
      top.position.set(x, 0.96, 8);
      const screen = add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.08), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1 })));
      screen.position.set(x, 1.75, 6.1); screen.rotation.x = -0.25;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
      pole.position.set(x + 0.7, 1.7, 6.1); scene.add(pole);
      const beacon = add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), new THREE.MeshStandardMaterial({ color: COLORS[lane.status], emissive: COLORS[lane.status], emissiveIntensity: 0.9 })));
      beacon.position.set(x + 0.7, 2.65, 6.1); beacons.push(beacon);
      for (let q = 0; q < lane.queue; q++) {
        const cart = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 1.2), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, wireframe: true }));
        cart.position.set(x, 0.55, 11.4 + q * 1.7); scene.add(cart);
      }
    });
    const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
    const tap = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, cam);
      const hit = ray.intersectObjects(laneMeshes)[0];
      if (hit) selectRef.current(hit.object.userData.laneId);
    };
    renderer.domElement.addEventListener('pointerdown', tap);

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
    const targetVec = new THREE.Vector3();
    const animate = () => {
      raf = requestAnimationFrame(animate); const t = clock.getElapsedTime(); const s = state.current;
      beacons.forEach((b, i) => { const lane = s.lanes[i]; if (!lane) return; (b.material as THREE.MeshStandardMaterial).color.setHex(COLORS[lane.status]); (b.material as THREE.MeshStandardMaterial).emissive.setHex(COLORS[lane.status]); b.scale.setScalar(lane.id === s.selected ? 1.45 + Math.sin(t * 5) * 0.15 : 1); });
      const target = CAMERAS[s.camera] ?? CAMERAS.overview;
      cam.position.lerp(targetVec.set(target[0], target[1], target[2]), 0.06);
      cam.lookAt(s.camera === 'aisles' ? -4 : 0, 1, s.camera === 'aisles' ? -5 : 4);
      renderer.render(scene, cam);
    };
    try { animate(); } catch { setFailed(true); }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      renderer.domElement.removeEventListener('pointerdown', tap);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose()); else mat?.dispose?.();
      });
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
  return <div ref={ref} className="w-full overflow-hidden rounded-xl bg-[#0b1220]" style={{ height: 340 }} />;
}
