import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  DoubleSide,
  GridHelper,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

import { Button, ErrorMessage } from '../components/ui';

const size = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 0 });

interface Stage {
  dimensions: Vector3;
  reset: () => void;
  dispose: () => void;
}

/** Monta a cena. O STL não diz a unidade: Fusion e SolidWorks exportam em milímetros, e o Z é para cima. */
function createStage(container: HTMLElement, data: ArrayBuffer): Stage {
  const geometry = new STLLoader().parse(data);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new Box3();
  const dimensions = box.getSize(new Vector3());
  const radius = dimensions.length() / 2;
  if (!(radius > 0)) throw new Error('STL vazio');
  const center = box.getCenter(new Vector3());
  geometry.translate(-center.x, -center.y, -box.min.z);

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'block touch-none';
  container.append(renderer.domElement);

  const scene = new Scene();
  const material = new MeshStandardMaterial({ side: DoubleSide, color: new Color('#ea580c'), metalness: 0.15, roughness: 0.55 });
  const step = 10 ** Math.floor(Math.log10(radius));
  const cells = Math.ceil((radius * 3) / step);
  const grid = new GridHelper(cells * step, cells, '#94a3b8', '#94a3b8');
  grid.rotation.x = Math.PI / 2;
  grid.material.transparent = true;
  grid.material.opacity = 0.25;
  const key = new DirectionalLight('#ffffff', 2.4);
  key.position.set(-1, -1.5, 2.5);
  const rim = new DirectionalLight('#bfdbfe', 1.2);
  rim.position.set(2, 1.5, 0.5);
  scene.add(new Mesh(geometry, material), grid, key, rim, new HemisphereLight('#ffffff', '#64748b', 1.1), new AmbientLight('#ffffff', 0.25));

  const camera = new PerspectiveCamera(35, 1, radius / 100, radius * 40);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = radius;
  controls.maxDistance = radius * 12;
  // Gira sozinho até a pessoa pegar o modelo
  controls.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => (controls.autoRotate = false));

  const reset = () => {
    camera.position.set(-radius * 2, -radius * 2.9, radius * 2.2);
    controls.target.set(0, 0, dimensions.z / 2);
    controls.update();
  };
  const resize = () => {
    const { clientWidth, clientHeight } = container;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  reset();
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    dimensions,
    reset,
    dispose: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      geometry.dispose();
      material.dispose();
      grid.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** O three.js só é baixado quando há um modelo para mostrar (este arquivo é carregado sob demanda). */
export default function StlViewer({ file, name }: { file: Blob; name: string }) {
  const container = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [state, setState] = useState<{ dimensions?: Vector3; error?: string }>({});

  useEffect(() => {
    let cancelled = false;
    void file
      .arrayBuffer()
      .then((data) => {
        if (cancelled || !container.current) return;
        stage.current = createStage(container.current, data);
        setState({ dimensions: stage.current.dimensions });
      })
      .catch(() => {
        if (!cancelled) setState({ error: 'Não consegui abrir este 3D. Confira se é um STL válido e se o navegador permite WebGL.' });
      });
    return () => {
      cancelled = true;
      stage.current?.dispose();
      stage.current = null;
    };
  }, [file]);

  if (state.error) return <ErrorMessage>{state.error}</ErrorMessage>;
  return (
    <div className="relative h-full min-h-80">
      <div ref={container} role="img" aria-label={`Modelo 3D: ${name}`} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
        <span>
          {state.dimensions &&
            `${size(state.dimensions.x)} x ${size(state.dimensions.y)} x ${size(state.dimensions.z)} mm (largura, comprimento, altura)`}
        </span>
        <Button variant="secondary" className="pointer-events-auto px-2.5" onClick={() => stage.current?.reset()}>
          <RotateCcw size={14} /> Centralizar
        </Button>
      </div>
    </div>
  );
}
