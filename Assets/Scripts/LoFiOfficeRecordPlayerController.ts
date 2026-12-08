/**
 * LoFiOfficeRecordPlayerController — record player on RecordPlayerUnit.
 *
 * Owns: lavender label disc spin (PlatterSpin), tonearm swing tween, album music loop,
 *       NeedleDrop SFX.
 * Expects: RecordPlayerUnit root is bottom-anchored (local y=0 base, glb top face y=12);
 *          the record_player.glb is placed by the bootstrap — not instantiated here.
 * Must not: touch sibling components, use text components, or import UIKit.
 */

import {
    AlbumId,
    ALBUM_TRACKS,
    SFX_NEEDLE_DROP,
    RECORD_LABEL_TEXTURE,
    RECORD_ARM_PREFAB,
} from "./LoFiOfficeSceneContracts";
import { ImageQuad } from "./LoFiOfficeFlipbook";

const DEG2RAD = Math.PI / 180;

interface ArmPhase {
    from: number;
    to: number;
    duration: number;
}

@component
export class LoFiOfficeRecordPlayerController extends BaseScriptComponent {
    @input imageMaterial: Material;
    @input @allowUndefined armPivot: SceneObject;
    @input musicVolume: number = 0.6;
    @input platterRpm: number = 33;
    @input armPlayYawDeg: number = 25;
    @input armSwingSec: number = 0.8;
    // Real placed record_player.glb is ~35 x 6.3 x 7.9 cm (skeleton step), top face at unit-local y ~6.3.
    @input labelDiameterCm: number = 7;
    @input labelCenterCm: vec3 = new vec3(0, 6.6, 0);
    @input armPivotLocalCm: vec3 = new vec3(13, 6, -10);
    @input
    @hint("Equivalent mesh scale for record_arm.glb (default 100 = native ~95 cm); 18.934 => ~18 cm. Applied as a wrapper factor /100")
    armMeshScale: number = 18.934;

    private ready = false;
    private platter: SceneObject | null = null;
    private label: ImageQuad | null = null;
    private armObj: SceneObject | null = null;
    private armRest: quat = quat.quatIdentity();
    private armYaw = 0; // radians, about local Y on top of rest
    private platterAngle = 0;

    private musicAudio: AudioComponent | null = null;
    private needleAudio: AudioComponent | null = null;

    private playing: AlbumId | null = null;
    private spinning = false;

    // Arm tween state
    private phases: ArmPhase[] = [];
    private phaseT = 0;
    private onArmDone: (() => void) | null = null;

    onAwake(): void {
        if (!this.imageMaterial) {
            print("[LoFiOfficeRecordPlayerController] ERROR: imageMaterial @input is not set");
            return;
        }
        const root = this.getSceneObject();

        // Platter + record label
        this.platter = global.scene.createSceneObject("PlatterSpin");
        this.platter.setParent(root);
        const pt = this.platter.getTransform();
        pt.setLocalPosition(this.labelCenterCm);
        pt.setLocalRotation(quat.quatIdentity());
        pt.setLocalScale(vec3.one());

        this.label = new ImageQuad(
            this.platter,
            "RecordLabel",
            this.labelDiameterCm,
            this.labelDiameterCm,
            this.imageMaterial,
            RECORD_LABEL_TEXTURE,
            new vec3(0, 0, 0),
            "center"
        );
        this.label.sceneObject.getTransform().setLocalRotation(quat.angleAxis(-Math.PI / 2, vec3.right()));

        // Tonearm: use the wired pivot (bootstrap 'RecordArm' wrapper) or create one; fill it with
        // record_arm.glb when it has no mesh child yet (skeleton could not instantiate the prefab).
        let pivot: SceneObject;
        if (this.armPivot && !isNull(this.armPivot)) {
            pivot = this.armPivot;
        } else {
            pivot = global.scene.createSceneObject("RecordArmPivot");
            pivot.setParent(root);
            const t = pivot.getTransform();
            t.setLocalPosition(this.armPivotLocalCm);
            t.setLocalRotation(quat.quatIdentity());
            t.setLocalScale(vec3.one());
            print("[LoFiOfficeRecordPlayerController] armPivot not wired; created RecordArmPivot");
        }
        if (pivot.getChildrenCount() === 0) {
            try {
                // Scale a wrapper, never the prefab instance (keeps the GLB's baked 100x import scale).
                const wrap = global.scene.createSceneObject("RecordArmScale");
                wrap.setParent(pivot);
                const k = this.armMeshScale / 100;
                wrap.getTransform().setLocalScale(new vec3(k, k, k));
                RECORD_ARM_PREFAB.instantiate(wrap).name = "RecordArmMesh";
            } catch (e) {
                print("[LoFiOfficeRecordPlayerController] ERROR: record_arm instantiate failed: " + e);
            }
        }
        this.armObj = pivot;
        this.armRest = this.armObj.getTransform().getLocalRotation();
        this.armYaw = 0;

        // Audio
        const musicObj = global.scene.createSceneObject("MusicAudio");
        musicObj.setParent(root);
        this.musicAudio = musicObj.createComponent("Component.AudioComponent") as AudioComponent;
        try {
            this.musicAudio.playbackMode = Audio.PlaybackMode.LowPower;
            this.musicAudio.volume = this.musicVolume;
        } catch (e) {
            print("[LoFiOfficeRecordPlayerController] MusicAudio setup failed: " + e);
        }

        const needleObj = global.scene.createSceneObject("NeedleAudio");
        needleObj.setParent(root);
        this.needleAudio = needleObj.createComponent("Component.AudioComponent") as AudioComponent;
        try {
            this.needleAudio.playbackMode = Audio.PlaybackMode.LowLatency;
            this.needleAudio.audioTrack = SFX_NEEDLE_DROP;
            this.needleAudio.volume = 0.8;
        } catch (e) {
            print("[LoFiOfficeRecordPlayerController] NeedleAudio setup failed: " + e);
        }

        this.createEvent("UpdateEvent").bind(() => this.onUpdate(getDeltaTime()));
        this.ready = true;
    }

    playAlbum(id: AlbumId): void {
        if (!this.ready) return;
        if (this.playing === id) return;
        const switching = this.playing !== null;
        this.playing = id;
        this.spinning = true;
        this.stopMusic();

        const target = this.armPlayYawDeg * DEG2RAD;
        const dur = Math.max(0.01, this.armSwingSec);
        const phases: ArmPhase[] = [];
        if (switching && Math.abs(this.armYaw) > 1e-4) {
            const back = this.armYaw * 0.6; // swing back 40%, then re-drop
            phases.push({ from: this.armYaw, to: back, duration: dur * 0.4 });
            phases.push({ from: back, to: target, duration: dur * 0.6 });
        } else {
            phases.push({ from: this.armYaw, to: target, duration: dur });
        }
        this.startArm(phases, () => this.dropNeedle(id));
    }

    stop(): void {
        if (!this.ready) return;
        this.stopMusic();
        this.spinning = false;
        this.playing = null;
        this.startArm([{ from: this.armYaw, to: 0, duration: Math.max(0.01, this.armSwingSec) }], null);
    }

    getPlayingAlbum(): AlbumId | null {
        return this.playing;
    }

    isSpinning(): boolean {
        return this.spinning;
    }

    // -----------------------------------------------------------------------

    private dropNeedle(id: AlbumId): void {
        if (this.playing !== id) return;
        try {
            if (this.needleAudio) {
                if (this.needleAudio.isPlaying()) this.needleAudio.stop(false);
                this.needleAudio.play(1);
            }
        } catch (e) {
            print("[LoFiOfficeRecordPlayerController] NeedleDrop play failed: " + e);
        }
        try {
            if (this.musicAudio) {
                this.musicAudio.audioTrack = ALBUM_TRACKS[id];
                this.musicAudio.volume = this.musicVolume;
                this.musicAudio.play(-1);
            }
        } catch (e) {
            print("[LoFiOfficeRecordPlayerController] music play failed: " + e);
        }
        this.spinning = true;
    }

    private stopMusic(): void {
        try {
            if (this.musicAudio && this.musicAudio.isPlaying()) this.musicAudio.stop(false);
        } catch (e) {
            print("[LoFiOfficeRecordPlayerController] music stop failed: " + e);
        }
    }

    private startArm(phases: ArmPhase[], onDone: (() => void) | null): void {
        this.phases = phases;
        this.phaseT = 0;
        this.onArmDone = onDone;
    }

    private applyArm(): void {
        if (!this.armObj || isNull(this.armObj)) return;
        const r = this.armRest.multiply(quat.angleAxis(this.armYaw, vec3.up()));
        this.armObj.getTransform().setLocalRotation(r);
    }

    private onUpdate(dt: number): void {
        // Spin
        if (this.spinning && this.platter) {
            this.platterAngle += (this.platterRpm * 2 * Math.PI / 60) * dt;
            if (this.platterAngle > Math.PI * 2) this.platterAngle -= Math.PI * 2;
            this.platter.getTransform().setLocalRotation(quat.angleAxis(this.platterAngle, vec3.up()));
        }

        // Arm tween
        if (this.phases.length > 0) {
            const p = this.phases[0];
            this.phaseT += dt;
            const u = Math.min(1, this.phaseT / p.duration);
            const s = u * u * (3 - 2 * u);
            this.armYaw = p.from + (p.to - p.from) * s;
            this.applyArm();
            if (u >= 1) {
                this.phases.shift();
                this.phaseT = 0;
                if (this.phases.length === 0) {
                    const cb = this.onArmDone;
                    this.onArmDone = null;
                    if (cb) cb();
                }
            }
        }
    }
}
