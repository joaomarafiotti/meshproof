// 3D preview. If WebGL is not available the rest of the app keeps working.
import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

interface Stage {
  setMesh(positions: Float32Array | null): void;
  dispose(): void;
}

function createStage(container: HTMLElement): Stage {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 5000);
  camera.up.set(0, 0, 1); // STL parts are modelled with Z up

  // Studio lighting: soft sky, a key light, a cool fill and a warm rim.
  scene.add(new HemisphereLight(new Color('#ffffff'), new Color('#20242b'), 0.9));
  scene.add(new AmbientLight(new Color('#ffffff'), 0.25));
  const key = new DirectionalLight(new Color('#ffffff'), 2.4);
  key.position.set(1, -1.3, 1.7);
  const fill = new DirectionalLight(new Color('#bcd2ff'), 0.9);
  fill.position.set(-1.6, -0.4, 0.8);
  const rim = new DirectionalLight(new Color('#ffd9b8'), 1.2);
  rim.position.set(0.3, 1.6, 0.5);
  scene.add(key, fill, rim);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.1;
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
  });

  const group = new Group();
  scene.add(group);

  const clear = () => {
    for (const child of [...group.children]) {
      group.remove(child);
      const object = child as Mesh | LineSegments;
      object.geometry.dispose();
      (Array.isArray(object.material) ? object.material : [object.material]).forEach((m) => m.dispose());
    }
  };

  const setMesh = (positions: Float32Array | null) => {
    clear();
    if (!positions || positions.length === 0) return;

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions.slice(), 3));
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const centre = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    // Display only: centre the part and bring it to a common size.
    const scale = 100 / Math.max(size.x, size.y, size.z, 1e-9);
    geometry.translate(-centre.x, -centre.y, -centre.z);
    geometry.scale(scale, scale, scale);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();

    const mesh = new Mesh(
      geometry,
      new MeshStandardMaterial({
        color: new Color('#d9dde3'),
        metalness: 0.12,
        roughness: 0.52,
        flatShading: true,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    );
    const edges = new LineSegments(
      new EdgesGeometry(geometry, 24),
      new LineBasicMaterial({ color: new Color('#0c0e11'), transparent: true, opacity: 0.6 }),
    );
    group.add(mesh, edges);

    radius = geometry.boundingSphere?.radius ?? 60;
    frame(true);
    controls.autoRotate = true;
  };

  // Keeps the whole part in view, also in a tall (portrait) viewport.
  let radius = 60;
  const frame = (reset: boolean) => {
    const distance = (radius / Math.sin((camera.fov * Math.PI) / 360) / Math.min(1, camera.aspect)) * 1.12;
    const direction = reset
      ? new Vector3(1, -1.35, 0.95).normalize()
      : camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).add(direction.multiplyScalar(distance));
    camera.near = distance / 100;
    camera.far = distance * 10;
    camera.updateProjectionMatrix();
    if (reset) controls.target.set(0, 0, 0);
    controls.update();
  };

  const resize = () => {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    const previous = camera.aspect;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (Math.abs(previous - camera.aspect) > 0.01) frame(false);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  let handle = 0;
  const loop = () => {
    controls.update();
    renderer.render(scene, camera);
    handle = requestAnimationFrame(loop);
  };
  handle = requestAnimationFrame(loop);

  return {
    setMesh,
    dispose() {
      cancelAnimationFrame(handle);
      observer.disconnect();
      clear();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export function Viewer({ positions, description }: { positions: Float32Array | null; description: string }) {
  const container = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef(positions);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!container.current) return;
    try {
      stage.current = createStage(container.current);
      stage.current.setMesh(latest.current);
    } catch {
      setFailed(true);
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    latest.current = positions;
    stage.current?.setMesh(positions);
  }, [positions]);

  return (
    <div className="viewer" role="img" aria-label={description}>
      <div ref={container} className="viewer-canvas" />
      {failed && (
        <p className="viewer-fallback">
          3D preview is not available in this browser. File identification, license checks and receipts still work.
        </p>
      )}
    </div>
  );
}
