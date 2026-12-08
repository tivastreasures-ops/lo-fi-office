/**
 * LoFiOfficeRobinController — occasional robin visits on the window sill (forest scene only).
 *
 * Owns: the RobinVisual pivot + RobinSprite billboard quad under RobinPerch, the visit
 *       timer, and the fly-in / perch / fly-off sequence (flipbook on robin-5x2.png).
 * Expects: to sit on RobinPerch (local origin = landing point on the sill top, local +Z
 *          toward the user). imageMaterial = unlit alpha-blended image material.
 * Must not: call into sibling components in onAwake; read scene state on its own — the
 *           window controller drives it via setForestShown().
 *
 * Frames: row 0 (0-4) = flying flap loop; row 1 (5-9) = perched idle/hop loop.
 */

import { ROBIN_SHEET, SHEET_GRID } from "./LoFiOfficeSceneContracts";
import { ImageQuad, Flipbook } from "./LoFiOfficeFlipbook";

type RobinPhase = "idle" | "flyIn" | "perch" | "flyOff";

const FLY_IN_SEC = 1.6;
const FLY_OFF_SEC = 1.4;
const FLY_IN_FROM = new vec3(45, 30, 15);
const FLY_OFF_TO = new vec3(-45, 30, 15);
const LANDING = new vec3(0, 0, 0);
const SPRITE_Z_OFFSET = 0.2;

@component
export class LoFiOfficeRobinController extends BaseScriptComponent {
    @input
    @hint("Unlit, alpha-blended image material (cloned per quad)")
    imageMaterial: Material;

    @input
    @hint("Minimum seconds between robin visits while the forest scene is shown")
    visitMinSec: number = 60;

    @input
    @hint("Maximum seconds between robin visits while the forest scene is shown")
    visitMaxSec: number = 180;

    @input
    @hint("Flipbook frames per second while flying (perched plays at half)")
    flipbookFps: number = 10;

    @input
    @hint("Robin sprite size in cm (square)")
    robinSizeCm: number = 10;

    @input
    @hint("Seconds the robin stays perched on the sill")
    perchSec: number = 6;

    private ready = false;
    private pivot: SceneObject = null;
    private pivotT: Transform = null;
    private quad: ImageQuad = null;
    private flipbook: Flipbook = null;
    private timerEvent: DelayedCallbackEvent = null;

    private forestShown = false;
    private timerArmed = false;
    private visiting = false;
    private phase: RobinPhase = "idle";
    private phaseElapsed = 0;

    onAwake(): void {
        if (!this.imageMaterial) {
            print("[LoFiOfficeRobinController] ERROR: imageMaterial @input is not set — robin disabled.");
            return;
        }

        const root = this.getSceneObject();
        this.pivot = global.scene.createSceneObject("RobinVisual");
        this.pivot.setParent(root);
        this.pivotT = this.pivot.getTransform();
        this.pivotT.setLocalPosition(LANDING);
        this.pivotT.setLocalRotation(quat.quatIdentity());
        this.pivotT.setLocalScale(vec3.one());

        const size = Math.max(0.1, this.robinSizeCm);
        this.quad = new ImageQuad(
            this.pivot,
            "RobinSprite",
            size,
            size,
            this.imageMaterial,
            ROBIN_SHEET,
            new vec3(0, 0, SPRITE_Z_OFFSET),
            "bottom"
        );
        this.flipbook = new Flipbook(this, this.quad, ROBIN_SHEET, SHEET_GRID.robin.cols, SHEET_GRID.robin.rows);
        this.flipbook.setFrame(5);
        this.quad.setVisible(false);

        this.createEvent("UpdateEvent").bind(() => this.onUpdate(getDeltaTime()));

        this.timerEvent = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent;
        this.timerEvent.bind(() => this.onTimer());

        this.ready = true;
    }

    // ------------------------------------------------------------------ public API

    setForestShown(shown: boolean): void {
        if (!this.ready) return;
        this.forestShown = shown;
        if (shown) {
            if (!this.visiting && !this.timerArmed) this.scheduleVisit();
        } else {
            this.cancelTimer();
            if (this.visiting) this.resetRobin();
        }
    }

    /** Debug hook: starts a visit now regardless of scene (no-op if already visiting). */
    triggerVisit(): void {
        if (!this.ready || this.visiting) return;
        this.cancelTimer();
        this.startVisit();
    }

    isVisiting(): boolean {
        return this.visiting;
    }

    // ------------------------------------------------------------------ timer

    private scheduleVisit(): void {
        const lo = Math.max(0, Math.min(this.visitMinSec, this.visitMaxSec));
        const hi = Math.max(lo, Math.max(this.visitMinSec, this.visitMaxSec));
        const delay = lo + Math.random() * (hi - lo);
        this.timerArmed = true;
        this.timerEvent.reset(delay);
    }

    private cancelTimer(): void {
        // DelayedCallbackEvent has no cancel; the armed flag makes a stale fire a no-op.
        this.timerArmed = false;
    }

    private onTimer(): void {
        if (!this.timerArmed) return;
        this.timerArmed = false;
        if (!this.forestShown || this.visiting) return;
        this.startVisit();
    }

    // ------------------------------------------------------------------ visit sequence

    private startVisit(): void {
        this.visiting = true;
        this.enterPhase("flyIn");
        this.quad.setVisible(true);
    }

    private enterPhase(phase: RobinPhase): void {
        this.phase = phase;
        this.phaseElapsed = 0;
        const fps = Math.max(0.1, this.flipbookFps);
        if (phase === "flyIn") {
            this.pivotT.setLocalPosition(FLY_IN_FROM);
            this.setFacing(LANDING.x - FLY_IN_FROM.x);
            this.flipbook.play(0, 4, fps, true);
        } else if (phase === "perch") {
            this.pivotT.setLocalPosition(LANDING);
            this.flipbook.play(5, 9, fps * 0.5, true);
        } else if (phase === "flyOff") {
            this.pivotT.setLocalPosition(LANDING);
            this.setFacing(FLY_OFF_TO.x - LANDING.x);
            this.flipbook.play(0, 4, fps, true);
        }
    }

    private onUpdate(dt: number): void {
        if (!this.visiting) return;
        this.phaseElapsed += dt;

        if (this.phase === "flyIn") {
            const t = Math.min(1, this.phaseElapsed / FLY_IN_SEC);
            const e = 1 - Math.pow(1 - t, 3); // ease-out
            this.pivotT.setLocalPosition(vec3.lerp(FLY_IN_FROM, LANDING, e));
            if (t >= 1) this.enterPhase("perch");
        } else if (this.phase === "perch") {
            if (this.phaseElapsed >= Math.max(0, this.perchSec)) this.enterPhase("flyOff");
        } else if (this.phase === "flyOff") {
            const t = Math.min(1, this.phaseElapsed / FLY_OFF_SEC);
            const e = t * t * t; // ease-in
            this.pivotT.setLocalPosition(vec3.lerp(LANDING, FLY_OFF_TO, e));
            if (t >= 1) this.finishVisit();
        }
    }

    private finishVisit(): void {
        this.resetRobin();
        if (this.forestShown && !this.timerArmed) this.scheduleVisit();
    }

    /** Immediately hide and reset the robin to its resting state. */
    private resetRobin(): void {
        this.flipbook.stop(5);
        this.quad.setVisible(false);
        this.phase = "idle";
        this.phaseElapsed = 0;
        this.visiting = false;
        this.pivotT.setLocalPosition(LANDING);
        this.setFacing(1);
    }

    /** Mirror the pivot horizontally when travelling toward -X so the sprite faces travel. */
    private setFacing(dirX: number): void {
        const sx = dirX < 0 ? -1 : 1;
        this.pivotT.setLocalScale(new vec3(sx, 1, 1));
    }
}
