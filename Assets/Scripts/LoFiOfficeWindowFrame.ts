/**
 * LoFiOfficeWindowFrame
 *
 * Static, procedurally built honey-wood window frame (MeshBuilder).
 * Local space, centimetres, front face toward +Z:
 *   - Outer frame: 64 (x) x 52 (y) x 5 (z), centred on the origin
 *     -> x [-32, 32], y [-26, 26], z [-2.5, 2.5]
 *   - Opening: 60 x 45, centred -> x [-30, 30], y [-22.5, 22.5]
 *   - Sill: runs the full 64 cm width along the bottom, top surface at
 *     y = -22.5 (perch height for the robin), bottom flush at y = -26,
 *     and protrudes `sillProtrusion` cm forward of the front face (+Z).
 *
 * The RenderMeshVisual is created at runtime; wire a vertex-colour material
 * (e.g. vertexBaseColorMaterial) to `material`.
 */

type RGBA = [number, number, number, number];
type V3 = [number, number, number];

// Fixed frame dimensions (cm).
const OUTER_W = 64;
const OUTER_H = 52;
const DEPTH = 5;
const OPEN_W = 60;
const OPEN_H = 45;

// Per-face brightness so the frame reads as 3D under an unlit vertex-colour material.
const SHADE_FRONT = 1.0;
const SHADE_TOP = 1.06;
const SHADE_SIDE = 0.84;
const SHADE_BOTTOM = 0.7;
const SHADE_BACK = 0.78;

@component
export class LoFiOfficeWindowFrame extends BaseScriptComponent {
  @input
  @hint("Vertex-colour material (vertexBaseColorMaterial)")
  @allowUndefined
  material: Material;

  @input
  @hint("Honey-wood colour of the frame rails")
  @widget(new ColorWidget())
  frameColor: vec4 = new vec4(0.86, 0.62, 0.34, 1);

  @input
  @hint("Colour of the sill (slightly lighter honey wood)")
  @widget(new ColorWidget())
  sillColor: vec4 = new vec4(0.92, 0.71, 0.44, 1);

  @input
  @hint("How far the sill sticks out in front of the frame (cm)")
  sillProtrusion: number = 4;

  private meshVisual: RenderMeshVisual;

  onAwake(): void {
    this.build();
  }

  /** Top surface of the sill in local space (cm); a perch point for the robin. */
  getSillTopY(): number {
    return -OPEN_H / 2;
  }

  /** Local-space Z centre of the sill top (front-to-back midpoint). */
  getSillCentreZ(): number {
    const zBack = -DEPTH / 2;
    const zFront = DEPTH / 2 + Math.max(0, this.sillProtrusion);
    return (zBack + zFront) / 2;
  }

  getMeshVisual(): RenderMeshVisual {
    return this.meshVisual;
  }

  private build(): void {
    const builder = new MeshBuilder([
      { name: "position", components: 3 },
      { name: "normal", components: 3, normalized: true },
      { name: "color", components: 4 },
    ]);
    builder.topology = MeshTopology.Triangles;
    builder.indexType = MeshIndexType.UInt16;

    const frame: RGBA = [this.frameColor.r, this.frameColor.g, this.frameColor.b, this.frameColor.a];
    const sill: RGBA = [this.sillColor.r, this.sillColor.g, this.sillColor.b, this.sillColor.a];

    const ox = OUTER_W / 2; // 32
    const oy = OUTER_H / 2; // 26
    const ix = OPEN_W / 2; // 30
    const iy = OPEN_H / 2; // 22.5
    const hd = DEPTH / 2; // 2.5
    const railW = ox - ix; // 2
    const topH = oy - iy; // 3.5

    const indices: number[] = [];
    let vi = 0;

    // Side rails: from sill top up to the outer top edge.
    const sideH = oy - -iy; // 48.5
    const sideCy = (oy + -iy) / 2; // 1.75
    vi = addBox(builder, indices, -(ix + railW / 2), sideCy, 0, railW / 2, sideH / 2, hd, frame, vi);
    vi = addBox(builder, indices, ix + railW / 2, sideCy, 0, railW / 2, sideH / 2, hd, frame, vi);

    // Top rail between the side rails.
    vi = addBox(builder, indices, 0, iy + topH / 2, 0, ix, topH / 2, hd, frame, vi);

    // Sill: full outer width, y [-26, -22.5], z from back face to protruding front lip.
    const protrude = Math.max(0, this.sillProtrusion);
    const sillZ0 = -hd;
    const sillZ1 = hd + protrude;
    const sillH = oy - iy; // 3.5
    vi = addBox(
      builder,
      indices,
      0,
      -iy - sillH / 2,
      (sillZ0 + sillZ1) / 2,
      ox,
      sillH / 2,
      (sillZ1 - sillZ0) / 2,
      sill,
      vi
    );

    builder.appendIndices(indices);

    const rmv = this.sceneObject.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    rmv.mesh = builder.getMesh();
    if (this.material) {
      rmv.mainMaterial = this.material;
    } else {
      print("LoFiOfficeWindowFrame: no material assigned; frame will not render.");
    }
    builder.updateMesh();
    this.meshVisual = rmv;
  }
}

/**
 * Axis-aligned box with 24 vertices (per-face normals), CCW winding from outside.
 * Each face's colour is scaled by a shade factor for unlit readability.
 */
function addBox(
  builder: MeshBuilder,
  indices: number[],
  cx: number,
  cy: number,
  cz: number,
  hw: number,
  hh: number,
  hd: number,
  color: RGBA,
  baseIdx: number
): number {
  const x0 = cx - hw,
    x1 = cx + hw;
  const y0 = cy - hh,
    y1 = cy + hh;
  const z0 = cz - hd,
    z1 = cz + hd;

  const verts: number[] = [];
  let vi = baseIdx;

  const face = (p0: V3, p1: V3, p2: V3, p3: V3, n: V3, shade: number) => {
    const c: RGBA = [
      Math.min(1, color[0] * shade),
      Math.min(1, color[1] * shade),
      Math.min(1, color[2] * shade),
      color[3],
    ];
    verts.push(...p0, ...n, ...c, ...p1, ...n, ...c, ...p2, ...n, ...c, ...p3, ...n, ...c);
    indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    vi += 4;
  };

  face([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], SHADE_SIDE); // +X
  face([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0], SHADE_SIDE); // -X
  face([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], SHADE_TOP); // +Y
  face([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0], SHADE_BOTTOM); // -Y
  face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], SHADE_FRONT); // +Z
  face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], SHADE_BACK); // -Z

  builder.appendVerticesInterleaved(verts);
  return vi;
}
