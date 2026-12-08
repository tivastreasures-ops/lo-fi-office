/**
 * LoFiOfficeCatController — the sleepy cat in the cat bed.
 *
 * Owns: a billboarded cat sprite (CatSpritePivot/CatSprite) drawn with its own bed (no 3D bed mesh)
 *       cushion, its sleep / wake / awake / swat state machine, the cat toy wand
 *       visual + WandTip on the CatWand root, and the wand-tip distance check.
 * Expects: imageMaterial (unlit alpha-blended base material). wandRoot optional;
 *          another script drags it and calls setWandHeld().
 * Must not: import UIKit, create text components, or touch sibling components in onAwake.
 */

import { ImageQuad, Flipbook } from "./LoFiOfficeFlipbook";
import {
    CAT_WAKE_SLEEP_SHEET,
    CAT_SWAT_SHEET,
    CAT_WAND_TEXTURE,
    SHEET_GRID,
} from "./LoFiOfficeSceneContracts";
import WorldCameraFinderProvider from "InteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider";

type CatState = "sleeping" | "waking" | "awake" | "swatting" | "falling_asleep";

const AWAKE_FRAME = 7;

@component
export class LoFiOfficeCatController extends BaseScriptComponent {
    @input
    @hint("Unlit alpha-blended base material for the cat + wand quads")
    imageMaterial: Material;

    @input
    @allowUndefined
    @hint("CatWand scene root (draggable); wand visual + WandTip are built under it")
    wandRoot: SceneObject;

    @input
    @hint("Wand tip distance (cm) to the cat's chest that triggers a swat")
    swatRadiusCm: number = 40;

    @input
    @hint("Seconds awake without the wand before the cat falls asleep")
    idleSleepSec: number = 10;

    @input
    @hint("Base flipbook frame rate")
    flipbookFps: number = 8;

    // Fixed layout constants (demoted from @inputs; values unchanged).
    private readonly spriteWidthCm: number = 40; // sprite sheet draws the bed; ~40 cm per brief
    private readonly spriteHeightCm: number = 27; // 3:2 cell aspect (543x362 px)
    /** Sprite pivot (bottom of sprite) in CatBedUnit local space, cm */
    private readonly spriteLocalPosCm: vec3 = new vec3(0, 0, 0); // no 3D bed; sprite sits on the unit base
    private readonly wandWidthCm: number = 35;
    private readonly wandHeightCm: number = 12;
    /** Wand tip offset in CatWand local space, cm */
    private readonly wandTipLocalCm: vec3 = new vec3(15, 0, 0);

    private ready = false;
    private pivot: SceneObject | null = null;
    private sprite: ImageQuad | null = null;
    private flipbook: Flipbook | null = null;
    private wandVisual: ImageQuad | null = null;
    private wandTip: SceneObject | null = null;

    private state: CatState = "sleeping";
    private wandHeld = false;
    private forceInRange = false;
    private idleTimer = 0;

    private cameraResolved = false;
    private cameraTransform: Transform | null = null;

    onAwake(): void {
        if (!this.imageMaterial) {
            print("[LoFiOfficeCatController] ERROR: imageMaterial is not wired — cat disabled");
            return;
        }

        const owner = this.getSceneObject();
        this.pivot = global.scene.createSceneObject("CatSpritePivot");
        this.pivot.setParent(owner);
        const pt = this.pivot.getTransform();
        pt.setLocalPosition(this.spriteLocalPosCm);
        pt.setLocalRotation(quat.quatIdentity());
        pt.setLocalScale(vec3.one());

        this.sprite = new ImageQuad(
            this.pivot,
            "CatSprite",
            this.spriteWidthCm,
            this.spriteHeightCm,
            this.imageMaterial,
            CAT_WAKE_SLEEP_SHEET,
            new vec3(0, 0, 0),
            "bottom"
        );
        this.flipbook = new Flipbook(
            this,
            this.sprite,
            CAT_WAKE_SLEEP_SHEET,
            SHEET_GRID.catWakeSleep.cols,
            SHEET_GRID.catWakeSleep.rows
        );

        if (this.wandRoot && !isNull(this.wandRoot)) {
            this.wandVisual = new ImageQuad(
                this.wandRoot,
                "CatWandVisual",
                this.wandWidthCm,
                this.wandHeightCm,
                this.imageMaterial,
                CAT_WAND_TEXTURE,
                new vec3(0, 0, 0.1),
                "center"
            );
            this.wandTip = global.scene.createSceneObject("WandTip");
            this.wandTip.setParent(this.wandRoot);
            this.wandTip.getTransform().setLocalPosition(this.wandTipLocalCm);
        }

        this.ready = true;
        this.enterSleeping();
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    // ------------------------------------------------------------------ API

    wake(): void {
        if (!this.ready) return;
        this.idleTimer = 0;
        if (this.state === "sleeping" || this.state === "falling_asleep") {
            this.enterWaking();
        }
    }

    setWandHeld(held: boolean, forceInRange?: boolean): void {
        this.wandHeld = held;
        this.forceInRange = held && !!forceInRange;
        if (!this.ready) return;
        this.idleTimer = 0;
        if (held) {
            if (this.forceInRange) {
                // Deterministic debug path: skip the waking animation.
                if (this.state !== "swatting") this.enterSwatting();
            } else {
                this.wake();
            }
        } else if (this.state === "swatting") {
            this.enterAwake();
        }
    }

    getCatState(): string {
        return this.state;
    }

    isAwake(): boolean {
        return this.state !== "sleeping";
    }

    isSwatting(): boolean {
        return this.state === "swatting";
    }

    // ------------------------------------------------------------ states

    private enterSleeping(): void {
        this.state = "sleeping";
        this.flipbook!.setSheet(CAT_WAKE_SLEEP_SHEET, SHEET_GRID.catWakeSleep.cols, SHEET_GRID.catWakeSleep.rows);
        this.flipbook!.play(0, 1, this.flipbookFps * 0.25, true);
    }

    private enterWaking(): void {
        this.state = "waking";
        this.flipbook!.setSheet(CAT_WAKE_SLEEP_SHEET, SHEET_GRID.catWakeSleep.cols, SHEET_GRID.catWakeSleep.rows);
        this.flipbook!.play(0, AWAKE_FRAME, this.flipbookFps, false, () => {
            if (this.state === "waking") this.enterAwake();
        });
    }

    private enterAwake(): void {
        this.state = "awake";
        this.idleTimer = 0;
        this.flipbook!.setSheet(CAT_WAKE_SLEEP_SHEET, SHEET_GRID.catWakeSleep.cols, SHEET_GRID.catWakeSleep.rows);
        this.flipbook!.stop(AWAKE_FRAME);
    }

    private enterSwatting(): void {
        this.state = "swatting";
        this.flipbook!.setSheet(CAT_SWAT_SHEET, SHEET_GRID.catSwat.cols, SHEET_GRID.catSwat.rows);
        this.flipbook!.play(0, SHEET_GRID.catSwat.cols * SHEET_GRID.catSwat.rows - 1, this.flipbookFps, true);
    }

    private enterFallingAsleep(): void {
        this.state = "falling_asleep";
        this.flipbook!.setSheet(CAT_WAKE_SLEEP_SHEET, SHEET_GRID.catWakeSleep.cols, SHEET_GRID.catWakeSleep.rows);
        this.flipbook!.play(AWAKE_FRAME, 0, this.flipbookFps, false, () => {
            if (this.state === "falling_asleep") this.enterSleeping();
        });
    }

    // ------------------------------------------------------------ update

    private isInRange(): boolean {
        if (!this.wandHeld) return false;
        if (this.forceInRange) return true;
        if (!this.wandTip || !this.pivot) return false;
        const tip = this.wandTip.getTransform().getWorldPosition();
        const chest = this.pivot
            .getTransform()
            .getWorldPosition()
            .add(new vec3(0, this.spriteHeightCm / 2, 0));
        return tip.distance(chest) <= this.swatRadiusCm;
    }

    private onUpdate(): void {
        if (!this.ready) return;
        const dt = getDeltaTime();

        const inRange = this.isInRange();
        if (inRange && (this.state === "awake" || this.state === "waking")) {
            this.enterSwatting();
        } else if (this.state === "swatting" && !inRange) {
            this.enterAwake();
        }

        if (this.state === "awake" && !this.wandHeld) {
            this.idleTimer += dt;
            if (this.idleTimer >= this.idleSleepSec) {
                this.enterFallingAsleep();
            }
        } else if (this.wandHeld) {
            this.idleTimer = 0;
        }

        this.billboard();
    }

    private billboard(): void {
        if (!this.cameraResolved) {
            this.cameraResolved = true;
            try {
                const provider = WorldCameraFinderProvider.getInstance();
                this.cameraTransform = provider ? provider.getTransform() : null;
            } catch (e) {
                print("[LoFiOfficeCatController] camera provider unavailable, billboard off: " + e);
                this.cameraTransform = null;
            }
        }
        if (!this.cameraTransform || !this.pivot) return;
        const pt = this.pivot.getTransform();
        const d = this.cameraTransform.getWorldPosition().sub(pt.getWorldPosition());
        if (Math.abs(d.x) < 1e-4 && Math.abs(d.z) < 1e-4) return;
        const yaw = Math.atan2(d.x, d.z);
        pt.setWorldRotation(quat.angleAxis(yaw, vec3.up()));
    }
}
