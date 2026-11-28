// 3D preview on a build-plate grid. If WebGL is not available the rest of the
// app keeps working.
import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Fog,
  GridHelper,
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
  type Material,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Icon } from './ui.tsx';

interface Stage {
  setMesh(positions: Float32Array | null): void;
  resetView(): void;
  dispose(): void;
}

const BACKDROP = new Color('#10141a');

function createStage(container: HTMLElement): Stage {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  const fog = new Fog(BACKDROP, 100, 1000);
  scene.fog = fog;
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
  controls.autoRotateSpeed = 0.5;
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
      (Array.isArray(object.material) ? object.material : [object.material]).forEach((m: Material) => m.dispose());
    }
  };

  // Frames the part for the current view: wide enough for a full turn about
  // the vertical axis, tall enough for its height seen from this elevation.
  let radius = 60; // bounding sphere
  let radiusXY = 60; // largest horizontal reach from the centre
  let halfZ = 30;
  const frame = (reset: boolean) => {
    if (reset) controls.target.set(0, 0, 0);
    const direction = reset
      ? new Vector3(1, -1.35, 0.95).normalize()
      : camera.position.clone().sub(controls.target).normalize();
    const elevation = Math.asin(Math.min(1, Math.abs(direction.z)));
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const forWidth = radiusXY / (tan * camera.aspect);
    const forHeight = (radiusXY * Math.sin(elevation) + halfZ * Math.cos(elevation)) / tan;
    const fitted = (Math.max(forWidth, forHeight) + radiusXY * Math.cos(elevation)) * 1.07;
    const distance = Math.max(fitted, (radius / Math.sin((camera.fov * Math.PI) / 360)) * 0.6);
    camera.position.copy(controls.target).add(direction.multiplyScalar(distance));
    camera.near = distance / 100;
    camera.far = distance * 14;
    camera.updateProjectionMatrix();
    // The plate fades into the backdrop; the part itself stays clear.
    fog.near = distance * 1.45;
    fog.far = distance * 3.4;
    controls.update();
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
        color: new Color('#dfe3e8'),
        metalness: 0.1,
        roughness: 0.5,
        flatShading: true,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
        fog: false,
      }),
    );
    const edges = new LineSegments(
      new EdgesGeometry(geometry, 24),
      new LineBasicMaterial({ color: new Color('#0c0e11'), transparent: true, opacity: 0.7, fog: false }),
    );

    // Build plate: a grid just under the part, like a slicer's bed.
    const plate = new GridHelper(400, 40, new Color('#4a5464'), new Color('#2a313c'));
    plate.rotation.x = Math.PI / 2;
    plate.position.z = -(size.z * scale) / 2 - 0.4;
    const plateMaterial = plate.material as Material;
    plateMaterial.transparent = true;
    plateMaterial.opacity = 0.85;

    group.add(plate, mesh, edges);

    radius = geometry.boundingSphere?.radius ?? 60;
    radiusXY = Math.hypot(size.x * scale, size.y * scale) / 2;
    halfZ = (size.z * scale) / 2;
    frame(true);
    controls.autoRotate = true;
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
    resetView() {
      frame(true);
      controls.autoRotate = true;
    },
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
      {failed ? (
        <p className="viewer-fallback">
          3D preview is not available in this browser. File identification, license checks and receipts still work.
        </p>
      ) : (
        <button type="button" className="viewer-reset" onClick={() => stage.current?.resetView()} aria-label="Reset the 3D view">
          <Icon name="refresh" size={14} />
          <span className="viewer-reset-label">Reset view</span>
        </button>
      )}
    </div>
  );
}
