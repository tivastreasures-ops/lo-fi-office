/**
 * LoFiOfficeWindowController — the window scene image on WindowUnit.
 *
 * Owns: the "WindowSceneImage" quad (child of WindowUnit, center-anchored,
 *       facing local +Z) and its looping flipbook. Every window texture
 *       (forest / beach / rain / curtains) is a 4x2 animation sheet whose
 *       frames already draw the wooden frame, curtains and sill — so no 3D
 *       frame is built.
 * Expects: imageMaterial (unlit alpha-blended; cloned per quad by ImageQuad).
 * Must not: gate the robin (Main does that) or call sibling components from onAwake.
 */

import { SceneId, DEFAULT_SCENE, WINDOW_TEXTURES, WINDOW_TEXTURE_NAMES } from "./LoFiOfficeSceneContracts";
import { ImageQuad, Flipbook } from "./LoFiOfficeFlipbook";

const WINDOW_SHEET_COLS = 4;
const WINDOW_SHEET_ROWS = 2;
/** Frame height / width per sheet (cell pixel aspect). Scenes 362x543, curtains 384x512. */
const FRAME_ASPECT: { [k in SceneId]: number } = {
    forest: 1.5,
    beach: 1.5,
    rain: 1.5,
    curtains: 4 / 3,
};

@component
export class LoFiOfficeWindowController extends BaseScriptComponent {
    @input
    @hint("Unlit alpha-blended image material (cloned per quad)")
    imageMaterial: Material;

    @input
    @hint("Window width in cm; height follows the art's frame aspect")
    imageWidthCm: number = 40;

    @input
    @hint("Window animation speed (frames per second)")
    animationFps: number = 4;

    private quad: ImageQuad | null = null;
    private flipbook: Flipbook | null = null;
    private currentScene: SceneId = DEFAULT_SCENE;

    onAwake(): void {
        if (!this.imageMaterial) {
            print("[LoFiOfficeWindowController] ERROR: imageMaterial is not set; window image will not be created.");
            return;
        }
        const baseHeight = this.imageWidthCm * FRAME_ASPECT.forest;
        this.quad = new ImageQuad(
            this.getSceneObject(),
            "WindowSceneImage",
            this.imageWidthCm,
            baseHeight,
            this.imageMaterial,
            WINDOW_TEXTURES[this.currentScene],
            new vec3(0, 0, 0),
            "center"
        );
        this.flipbook = new Flipbook(this, this.quad, WINDOW_TEXTURES[this.currentScene], WINDOW_SHEET_COLS, WINDOW_SHEET_ROWS);
        this.applyScene();
    }

    /** Swap the window sheet. Safe before the quad exists: stored and applied on creation. */
    setScene(scene: SceneId): void {
        const tex = WINDOW_TEXTURES[scene];
        if (!tex) {
            print("[LoFiOfficeWindowController] WARN: no window texture for scene '" + scene + "'");
            return;
        }
        this.currentScene = scene;
        this.applyScene();
    }

    getScene(): SceneId {
        return this.currentScene;
    }

    getTextureName(): string {
        return WINDOW_TEXTURE_NAMES[this.currentScene];
    }

    private applyScene(): void {
        if (!this.quad || !this.flipbook) return;
        const tex = WINDOW_TEXTURES[this.currentScene];
        this.flipbook.setSheet(tex, WINDOW_SHEET_COLS, WINDOW_SHEET_ROWS);
        // Keep the art's proportions: the quad is built at the scene aspect; scale Y for curtains.
        const yScale = FRAME_ASPECT[this.currentScene] / FRAME_ASPECT.forest;
        this.quad.sceneObject.getTransform().setLocalScale(new vec3(1, yScale, 1));
        this.flipbook.play(0, WINDOW_SHEET_COLS * WINDOW_SHEET_ROWS - 1, this.animationFps, true);
    }
}
