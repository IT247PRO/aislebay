import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { Lane } from './domain';

const COLORS: Record<Lane['status'], number> = { open: 0x22c55e, busy: 0xf59e0b, closed: 0x64748b, 'self-checkout': 0x38bdf8 };

export default function StoreScene({ lanes, selected, onSelect, camera }: { lanes: Lane[]; selected: number; onSelect: (id: number) => void; camera: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useRef<{ lanes: Lane[]; selected: number; camera: string }>({ lanes, selected, camera });
  state.current = { lanes, selected, camera };
  useEffect(() => {
    const el = ref.current!; const W = el.clientWidth || 800, H = 340;
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(W, H); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1220); scene.fog = new THREE.Fog(0x0b1220, 30, 70);
    const cam = new THREE.PerspectiveCamera(45, W / H, 0.1, 200);
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const dir = new THREE.DirectionalLight(0xffffff, 1.6); dir.position.set(10, 18, 8); scene.add(dir);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 30), new THREE.MeshStandardMaterial({ color: 0x16213a }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const grid = new THREE.GridHelper(46, 23, 0x2b3f66, 0x1e2c4a); grid.position.y = 0.01; scene.add(grid);
    // shelving aisles with colorful product boxes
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
    // checkout lanes (clickable)
    const laneMeshes: THREE.Mesh[] = []; const beacons: THREE.Mesh[] = [];
    lanes.forEach((lane, i) => {
      const x = -9 + i * 6;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 4.6), new THREE.MeshStandardMaterial({ color: 0x475569 }));
      belt.position.set(x, 0.45, 8); belt.userData.laneId = lane.id; scene.add(belt); laneMeshes.push(belt);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 4.7), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      top.position.set(x, 0.96, 8); scene.add(top);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.08), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1 }));
      screen.position.set(x, 1.75, 6.1); screen.rotation.x = -0.25; scene.add(screen);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
      pole.position.set(x + 0.7, 1.7, 6.1); scene.add(pole);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), new THREE.MeshStandardMaterial({ color: COLORS[lane.status], emissive: COLORS[lane.status], emissiveIntensity: 0.9 }));
      beacon.position.set(x + 0.7, 2.65, 6.1); scene.add(beacon); beacons.push(beacon);
      for (let q = 0; q < lane.queue; q++) { // queue carts
        const cart = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 1.2), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, wireframe: true }));
        cart.position.set(x, 0.55, 11.4 + q * 1.7); scene.add(cart);
      }
    });
    const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
    const click = (e: MouseEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, cam);
      const hit = ray.intersectObjects(laneMeshes)[0];
      if (hit) onSelect(hit.object.userData.laneId);
    };
    renderer.domElement.addEventListener('click', click);
    let raf = 0; const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate); const t = clock.getElapsedTime(); const s = state.current;
      beacons.forEach((b, i) => { const lane = s.lanes[i]; (b.material as THREE.MeshStandardMaterial).color.setHex(COLORS[lane.status]); (b.material as THREE.MeshStandardMaterial).emissive.setHex(COLORS[lane.status]); b.scale.setScalar(lane.id === s.selected ? 1.45 + Math.sin(t * 5) * 0.15 : 1); });
      const target: number[] = s.camera === 'lanes' ? [0, 9, 24] : s.camera === 'aisles' ? [-16, 7, 8] : [17, 15, 21];
      cam.position.lerp(new THREE.Vector3(target[0], target[1], target[2]), 0.04);
      cam.lookAt(s.camera === 'aisles' ? [-4, 1, -5] : [0, 1, 4]);
      renderer.render(scene, cam);
    }; animate();
    return () => { cancelAnimationFrame(raf); renderer.domElement.removeEventListener('click', click); renderer.dispose(); el.removeChild(renderer.domElement); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={ref} className="w-full overflow-hidden rounded-xl" style={{ height: 340 }} />;
}
