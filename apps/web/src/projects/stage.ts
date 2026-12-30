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

export interface Stage {
  dimensions: Vector3;
  reset: () => void;
  photo: () => Promise<Blob>;
  dispose: () => void;
}

/** Monta a cena. O STL não diz a unidade: Fusion e SolidWorks exportam em milímetros, e o Z é para cima. */
export function createStage(container: HTMLElement, data: ArrayBuffer): Stage {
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
    camera.position.set(-radius * 1.6, -radius * 2.35, radius * 1.8);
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

  /** O que está na tela, sobre a cor do tapete, para servir de foto do projeto */
  const photo = () => {
    grid.visible = false;
    renderer.render(scene, camera);
    const { width, height } = renderer.domElement;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#12383f';
    context.fillRect(0, 0, width, height);
    context.drawImage(renderer.domElement, 0, 0);
    grid.visible = true;
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('foto'))), 'image/jpeg', 0.9),
    );
  };

  return {
    dimensions,
    reset,
    photo,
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

/** Foto de um STL sem mostrar o 3D na tela: a capa de um projeto cadastrado sem foto. */
export async function photoOfStl(file: Blob): Promise<Blob> {
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-9999px;width:960px;height:720px';
  document.body.append(container);
  try {
    const stage = createStage(container, await file.arrayBuffer());
    try {
      return await stage.photo();
    } finally {
      stage.dispose();
    }
  } finally {
    container.remove();
  }
}
