// Load a .glb file. Returns the glTF scene, or null when the file is missing or broken.
import * as THREE from 'three';

export async function loadGLB(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); // only loaded when needed
    const loader = new GLTFLoader();
    // decode textures through <img> instead of fetch(blob:), which strict page policies block
    loader.register((parser) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'img-textures' }; });
    return (await loader.parseAsync(buf, '')).scene;
  } catch (e) { console.warn('Modell konnte nicht geladen werden:', url, e); return null; }
}
