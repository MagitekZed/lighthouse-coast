import type { Geometry, Mesh, Shader } from 'pixi.js';

/**
 * Throws a mesh away with the geometry and buffers only it uses. Pixi (8.19) lets go of a
 * geometry's vertex arrays when it is unloaded but not when it is destroyed, hence both.
 */
export function discardMesh(mesh: Mesh<Geometry, Shader>): void {
  const { geometry } = mesh;
  mesh.destroy();
  geometry.unload();
  geometry.destroy(true);
}
