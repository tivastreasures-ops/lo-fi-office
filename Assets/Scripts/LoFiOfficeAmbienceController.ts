/**
 * LoFiOfficeAmbienceController — spatial ambience coming from the window.
 *
 * Owns: two looping ambience layers (A/B) + random thunder one-shots over rain,
 *       all as child AudioComponents under WindowUnit.
 * Expects: @inputs ambienceVolume, thunderMinSec, thunderMaxSec, defaultOn.
 * Must not: auto-play (Main seeds state from `defaultOn` via setEnabled), touch
 *           any sibling component, or throw.
 */
import { SceneId, AMBIENCE_TRACKS, THUNDER_TRACKS } from "./LoFiOfficeSceneContracts";

const SPATIAL_MIN_CM = 50;
const SPATIAL_MAX_CM = 600;
const LAYER_B_GAIN = 0.8;

@component
export class LoFiOfficeAmbienceController extends BaseScriptComponent {
    @input
    @hint("Base volume for ambience layers and thunder (0..1)")
    ambienceVolume: number = 0.7;

    @input
    @hint("Minimum seconds between thunder one-shots (rain only)")
    thunderMinSec: number = 20;

    @input
    @hint("Maximum seconds between thunder one-shots (rain only)")
    thunderMaxSec: number = 60;

    @input
    @hint("Main reads this to seed the initial enabled state; this script never auto-plays from it")
    defaultOn: boolean = true;

    private layerA: AudioComponent | null = null;
    private layerB: AudioComponent | null = null;
    private thunder: AudioComponent | null = null;

    private thunderEvent: DelayedCallbackEvent | null = null;
    private thunderArmed: boolean = false;

    private ambienceEnabled: boolean = false;
    private audibleScene: SceneId = "forest";
    /** Scene whose tracks are currently assigned to the layers (null = none yet). */
    private loadedScene: SceneId | null = null;
    private layerAStarted: boolean = false;
    private layerBStarted: boolean = false;

    onAwake(): void {
        const root = this.getSceneObject();
        this.layerA = this.makeAudioChild(root, "AmbienceLayerA");
        this.layerB = this.makeAudioChild(root, "AmbienceLayerB");
        this.thunder = this.makeAudioChild(root, "Thunder");

        this.thunderEvent = this.createEvent("DelayedCallbackEvent");
        this.thunderEvent.bind(() => this.onThunderTick());
    }

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------

    setScene(scene: SceneId): void {
        if (scene === "curtains") {
            // Curtains keep the last open scene audible; nothing changes.
            return;
        }
        if (scene === this.audibleScene && this.loadedScene === scene) {
            return;
        }
        this.audibleScene = scene;
        if (this.ambienceEnabled) {
            this.startLayers();
            this.updateThunderSchedule();
        }
    }

    setEnabled(on: boolean): void {
        if (on === this.ambienceEnabled) {
            return;
        }
        this.ambienceEnabled = on;
        if (on) {
            this.startLayers();
            this.updateThunderSchedule();
        } else {
            this.stopAll();
        }
    }

    isEnabled(): boolean {
        return this.ambienceEnabled;
    }

    isPlaying(): boolean {
        if (!this.ambienceEnabled) {
            return false;
        }
        if (this.layerAStarted || this.layerBStarted) {
            return true;
        }
        return this.safeIsPlaying(this.layerA) || this.safeIsPlaying(this.layerB);
    }

    getAudibleScene(): SceneId {
        return this.audibleScene;
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    private makeAudioChild(parent: SceneObject, name: string): AudioComponent | null {
        try {
            const obj = global.scene.createSceneObject(name);
            obj.setParent(parent);
            const audio = obj.createComponent("Component.AudioComponent") as AudioComponent;
            try {
                audio.playbackMode = Audio.PlaybackMode.LowPower;
            } catch (e) {
                print("[LoFiOfficeAmbienceController] WARN playbackMode not set on " + name + ": " + e);
            }
            try {
                const spatial = audio.spatialAudio;
                if (spatial) {
                    spatial.enabled = true;
                    const dist = spatial.distanceEffect;
                    if (dist) {
                        dist.enabled = true;
                        dist.minDistance = SPATIAL_MIN_CM;
                        dist.maxDistance = SPATIAL_MAX_CM;
                    }
                }
            } catch (e) {
                print("[LoFiOfficeAmbienceController] WARN spatial audio unavailable on " + name + ", continuing non-spatial: " + e);
            }
            return audio;
        } catch (e) {
            print("[LoFiOfficeAmbienceController] WARN could not create audio child " + name + ": " + e);
            return null;
        }
    }

    private startLayers(): void {
        const tracks = AMBIENCE_TRACKS[this.audibleScene] || [];
        const vol = this.clampVolume(this.ambienceVolume);

        this.layerAStarted = this.playLayer(this.layerA, tracks.length > 0 ? tracks[0] : null, vol, "A");
        this.layerBStarted = this.playLayer(this.layerB, tracks.length > 1 ? tracks[1] : null, vol * LAYER_B_GAIN, "B");
        this.loadedScene = this.audibleScene;
    }

    /** Assigns `track` (or stops when null) and loops it; returns true when started. */
    private playLayer(audio: AudioComponent | null, track: AudioTrackAsset | null, volume: number, label: string): boolean {
        if (!audio) {
            return false;
        }
        this.safeStop(audio, false);
        if (!track) {
            return false;
        }
        try {
            audio.audioTrack = track;
            audio.volume = volume;
            audio.play(-1);
            return true;
        } catch (e) {
            print("[LoFiOfficeAmbienceController] WARN layer " + label + " play failed (" + this.audibleScene + "): " + e);
            return false;
        }
    }

    private stopAll(): void {
        this.safeStop(this.layerA, true);
        this.safeStop(this.layerB, true);
        this.safeStop(this.thunder, true);
        this.layerAStarted = false;
        this.layerBStarted = false;
        this.thunderArmed = false;
    }

    private updateThunderSchedule(): void {
        if (this.ambienceEnabled && this.audibleScene === "rain") {
            if (!this.thunderArmed) {
                this.scheduleThunder();
            }
        } else {
            this.thunderArmed = false;
        }
    }

    private scheduleThunder(): void {
        if (!this.thunderEvent) {
            return;
        }
        let lo = Math.max(1, this.thunderMinSec);
        let hi = Math.max(lo, this.thunderMaxSec);
        const delay = lo + Math.random() * (hi - lo);
        this.thunderArmed = true;
        this.thunderEvent.reset(delay);
    }

    private onThunderTick(): void {
        if (!this.thunderArmed) {
            return;
        }
        if (!(this.ambienceEnabled && this.audibleScene === "rain")) {
            this.thunderArmed = false;
            return;
        }
        if (this.thunder && THUNDER_TRACKS.length > 0) {
            const track = THUNDER_TRACKS[Math.floor(Math.random() * THUNDER_TRACKS.length)];
            try {
                this.safeStop(this.thunder, false);
                this.thunder.audioTrack = track;
                this.thunder.volume = this.clampVolume(this.ambienceVolume);
                this.thunder.play(1);
            } catch (e) {
                print("[LoFiOfficeAmbienceController] WARN thunder play failed: " + e);
            }
        }
        this.scheduleThunder();
    }

    private safeStop(audio: AudioComponent | null, fade: boolean): void {
        if (!audio) {
            return;
        }
        try {
            // Only stop a live, enabled component that has a track and is actually playing;
            // stop() on a disabled / idle / track-less AudioComponent throws (e.g. during lens reset).
            if (!audio.audioTrack) {
                return;
            }
            if (!audio.enabled || !audio.isEnabledInHierarchy) {
                return;
            }
            if (!audio.isPlaying()) {
                return;
            }
            audio.stop(fade);
        } catch (e) {
            print("[LoFiOfficeAmbienceController] WARN stop failed: " + e);
        }
    }

    private safeIsPlaying(audio: AudioComponent | null): boolean {
        if (!audio) {
            return false;
        }
        try {
            return audio.isPlaying();
        } catch (e) {
            return false;
        }
    }

    private clampVolume(v: number): number {
        if (typeof v !== "number" || isNaN(v)) {
            return 0.7;
        }
        return Math.min(1, Math.max(0, v));
    }
}
