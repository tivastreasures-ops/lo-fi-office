/**
 * LoFiOfficeFlipbook — plain TS helpers for textured image quads and sprite-sheet flipbooks.
 *
 * Owns: ImageQuad (MeshBuilder quad + cloned material, UV-rect control) and Flipbook
 *       (frame playback over a cols x rows sheet by rewriting the quad's UVs, so no
 *       material texture-transform parameter is needed).
 * Expects: a base image Material (unlit, alpha-blended) supplied by the caller's @input.
 * Must not: own game state or reach into other components.
 */

export type QuadAnchor = "center" | "bottom";

export class ImageQuad {
    readonly sceneObject: SceneObject;
    readonly visual: RenderMeshVisual;
    readonly material: Material;
    private builder: MeshBuilder;
    private w: number;
    private h: number;
    private anchor: QuadAnchor;

    constructor(
        parent: SceneObject,
        name: string,
        widthCm: number,
        heightCm: number,
        baseMaterial: Material,
        texture: Texture,
        localPos: vec3,
        anchor: QuadAnchor = "center"
    ) {
        this.w = widthCm;
        this.h = heightCm;
        this.anchor = anchor;
        this.sceneObject = global.scene.createSceneObject(name);
        this.sceneObject.setParent(parent);
        const t = this.sceneObject.getTransform();
        t.setLocalPosition(localPos);
        t.setLocalRotation(quat.quatIdentity());
        t.setLocalScale(vec3.one());

        this.builder = new MeshBuilder([
            { name: "position", components: 3 },
            { name: "normal", components: 3 },
            { name: "texture0", components: 2 },
        ]);
        this.builder.topology = MeshTopology.Triangles;
        this.builder.indexType = MeshIndexType.UInt16;
        this.builder.appendVerticesInterleaved(this.vertexData(0, 0, 1, 1));
        this.builder.appendIndices([0, 1, 2, 0, 2, 3]);
        this.builder.updateMesh();

        this.visual = this.sceneObject.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        this.visual.mesh = this.builder.getMesh();
        this.material = baseMaterial.clone();
        this.material.mainPass.twoSided = true;
        this.material.mainPass.baseTex = texture;
        this.visual.mainMaterial = this.material;
    }

    private vertexData(u0: number, v0: number, u1: number, v1: number): number[] {
        const hw = this.w / 2;
        const yMin = this.anchor === "bottom" ? 0 : -this.h / 2;
        const yMax = yMin + this.h;
        // BL, BR, TR, TL — normal +Z (toward the viewer of the parent's front face)
        return [
            -hw, yMin, 0, 0, 0, 1, u0, v0,
            hw, yMin, 0, 0, 0, 1, u1, v0,
            hw, yMax, 0, 0, 0, 1, u1, v1,
            -hw, yMax, 0, 0, 0, 1, u0, v1,
        ];
    }

    /** UV rect in texture space (v = 0 at the bottom). */
    setUvRect(u0: number, v0: number, u1: number, v1: number): void {
        const d = this.vertexData(u0, v0, u1, v1);
        for (let i = 0; i < 4; i++) {
            this.builder.setVertexInterleaved(i, d.slice(i * 8, i * 8 + 8));
        }
        this.builder.updateMesh();
    }

    setTexture(texture: Texture): void {
        this.material.mainPass.baseTex = texture;
    }

    setVisible(visible: boolean): void {
        this.sceneObject.enabled = visible;
    }

    isVisible(): boolean {
        return this.sceneObject.enabled;
    }
}

/**
 * Plays frame ranges of a sprite sheet on an ImageQuad. Frames are row-major from
 * the top-left (frame 0 = top-left cell). start > end plays in reverse.
 * Binds its own UpdateEvent on the owner component — construct it in onAwake.
 */
export class Flipbook {
    private quad: ImageQuad;
    private cols: number;
    private rows: number;
    private frame = -1;
    private playing = false;
    private start = 0;
    private end = 0;
    private loop = false;
    private fps = 8;
    private elapsed = 0;
    private onComplete: (() => void) | null = null;

    constructor(owner: BaseScriptComponent, quad: ImageQuad, texture: Texture, cols: number, rows: number) {
        this.quad = quad;
        this.cols = cols;
        this.rows = rows;
        this.quad.setTexture(texture);
        this.setFrame(0);
        owner.createEvent("UpdateEvent").bind(() => this.tick(getDeltaTime()));
    }

    /** Swap to a different sheet (texture + grid); keeps playback stopped at frame 0. */
    setSheet(texture: Texture, cols: number, rows: number): void {
        this.playing = false;
        this.cols = cols;
        this.rows = rows;
        this.quad.setTexture(texture);
        this.frame = -1;
        this.setFrame(0);
    }

    frameCount(): number {
        return this.cols * this.rows;
    }

    setFrame(index: number): void {
        const n = this.frameCount();
        const i = Math.max(0, Math.min(n - 1, Math.floor(index)));
        if (i === this.frame) return;
        this.frame = i;
        const col = i % this.cols;
        const row = Math.floor(i / this.cols);
        const u0 = col / this.cols;
        const u1 = (col + 1) / this.cols;
        const v1 = 1 - row / this.rows;
        const v0 = 1 - (row + 1) / this.rows;
        this.quad.setUvRect(u0, v0, u1, v1);
    }

    getFrame(): number {
        return this.frame;
    }

    play(start: number, end: number, fps: number, loop: boolean, onComplete?: () => void): void {
        this.start = start;
        this.end = end;
        this.fps = Math.max(0.1, fps);
        this.loop = loop;
        this.elapsed = 0;
        this.onComplete = onComplete || null;
        this.playing = true;
        this.frame = -1;
        this.setFrame(start);
    }

    stop(holdFrame?: number): void {
        this.playing = false;
        if (holdFrame !== undefined) this.setFrame(holdFrame);
    }

    isPlaying(): boolean {
        return this.playing;
    }

    private tick(dt: number): void {
        if (!this.playing || !this.quad.isVisible()) return;
        this.elapsed += dt;
        const len = Math.abs(this.end - this.start) + 1;
        const dir = this.end >= this.start ? 1 : -1;
        let step = Math.floor(this.elapsed * this.fps);
        if (step >= len) {
            if (this.loop) {
                step = step % len;
            } else {
                this.playing = false;
                this.setFrame(this.end);
                const cb = this.onComplete;
                this.onComplete = null;
                if (cb) cb();
                return;
            }
        }
        this.setFrame(this.start + dir * step);
    }
}
