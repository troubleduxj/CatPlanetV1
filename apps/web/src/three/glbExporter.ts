import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

export function safeGlbFilename(name: string, fallback = 'cat-planet'): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${slug || fallback}.glb`;
}

function triggerBinaryDownload(buffer: ArrayBuffer, filename: string): void {
  const blob = new Blob([buffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

/**
 * Builds a clean glTF-compatible clone of a live Three.js Object3D:
 * - strips Lights, Points, Sprites, and custom ShaderMaterials (unsupported by glTF)
 * - expands InstancedMesh nodes into standard Meshes with baked instance colors/matrices
 * without mutating the live scene graph.
 */
function buildCleanExportGroup(source: THREE.Object3D, name: string): {
  root: THREE.Group;
  cleanup: () => void;
} {
  const exportRoot = new THREE.Group();
  exportRoot.name = name;
  source.updateMatrixWorld(true);

  const createdMaterials: THREE.Material[] = [];
  const mat4 = new THREE.Matrix4();
  const color = new THREE.Color();

  source.traverse((obj) => {
    if (
      (obj as THREE.Light).isLight ||
      (obj as THREE.Points).isPoints ||
      (obj as THREE.Sprite).isSprite
    ) {
      return;
    }

    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      const inst = obj as THREE.InstancedMesh;
      const baseMat = (
        Array.isArray(inst.material) ? inst.material[0] : inst.material
      ) as THREE.MeshStandardMaterial | undefined;
      if (!baseMat || (baseMat as unknown as THREE.ShaderMaterial).isShaderMaterial) return;

      const group = new THREE.Group();
      group.name = inst.name || 'InstancedDecor';
      const count = Math.min(inst.count, 180);
      const colorCache = new Map<string, THREE.MeshStandardMaterial>();

      for (let i = 0; i < count; i++) {
        inst.getMatrixAt(i, mat4);
        let matToUse = baseMat;
        if (inst.instanceColor) {
          inst.getColorAt(i, color);
          const hex = color.getHexString();
          let cached = colorCache.get(hex);
          if (!cached) {
            cached = baseMat.clone();
            cached.color.copy(color);
            colorCache.set(hex, cached);
            createdMaterials.push(cached);
          }
          matToUse = cached;
        }
        const m = new THREE.Mesh(inst.geometry, matToUse);
        m.applyMatrix4(inst.matrixWorld);
        m.applyMatrix4(mat4);
        group.add(m);
      }

      exportRoot.add(group);
      return;
    }

    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry && mesh.material) {
      const exportOverride = mesh.userData?.exportMaterial as THREE.Material | undefined;
      const mat = exportOverride ?? (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material);
      if (!mat || (mat as THREE.ShaderMaterial).isShaderMaterial) return;
      const cloned = new THREE.Mesh(mesh.geometry, mat);
      cloned.name = mesh.name || 'Mesh';
      cloned.applyMatrix4(mesh.matrixWorld);
      exportRoot.add(cloned);
    }
  });

  return {
    root: exportRoot,
    cleanup: () => {
      createdMaterials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Exports a live Three.js planet group to a standard binary `.glb` file
 * compatible with Blender, macOS QuickLook, and 3D print slicers.
 */
export async function exportObjectToGlb(
  source: THREE.Object3D,
  planetName: string,
): Promise<void> {
  const { root, cleanup } = buildCleanExportGroup(source, `Planet_${safeGlbFilename(planetName)}`);
  const exporter = new GLTFExporter();
  try {
    const buffer = (await exporter.parseAsync(root, { binary: true })) as ArrayBuffer;
    triggerBinaryDownload(buffer, safeGlbFilename(planetName));
  } finally {
    cleanup();
  }
}
