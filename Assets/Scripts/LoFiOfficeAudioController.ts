// LoFiOfficeAudioController.ts
// Plain TS class (not a @component) for non-spatial UI SFX.
// Constructed by LoFiOfficeMain in its onAwake with Main's SceneObject as host.
// Only creates its own child SceneObjects + AudioComponents; never throws.

import { SFX_BUTTON_CLICK, SFX_TASK_TICK } from "./LoFiOfficeSceneContracts";

export class LoFiOfficeAudioController {
    private clickAudio: AudioComponent | null = null;
    private tickAudio: AudioComponent | null = null;
    private volume: number;

    constructor(host: SceneObject, volume: number = 0.8) {
        this.volume = LoFiOfficeAudioController.clamp01(volume);
        this.clickAudio = this.makeSource(host, "UiClickAudio", SFX_BUTTON_CLICK);
        this.tickAudio = this.makeSource(host, "UiTaskTickAudio", SFX_TASK_TICK);
    }

    playClick(): void {
        this.playOn(this.clickAudio, "click");
    }

    playTaskTick(): void {
        this.playOn(this.tickAudio, "task tick");
    }

    setVolume(v: number): void {
        this.volume = LoFiOfficeAudioController.clamp01(v);
        const sources = [this.clickAudio, this.tickAudio];
        for (const src of sources) {
            if (!src) continue;
            try {
                src.volume = this.volume;
            } catch (e) {
                print("[LoFiOfficeAudioController] WARN: setVolume failed: " + e);
            }
        }
    }

    private makeSource(host: SceneObject, name: string, track: AudioTrackAsset): AudioComponent | null {
        if (!host) {
            print("[LoFiOfficeAudioController] WARN: no host SceneObject; " + name + " not created");
            return null;
        }
        try {
            const obj = global.scene.createSceneObject(name);
            obj.setParent(host);
            const audio = obj.createComponent("Component.AudioComponent") as AudioComponent;
            if (track) {
                audio.audioTrack = track;
            } else {
                print("[LoFiOfficeAudioController] WARN: missing audio track for " + name);
            }
            try {
                audio.playbackMode = Audio.PlaybackMode.LowLatency;
            } catch (e) {
                print("[LoFiOfficeAudioController] WARN: LowLatency playbackMode unavailable for " + name + ": " + e);
            }
            audio.volume = this.volume;
            return audio;
        } catch (e) {
            print("[LoFiOfficeAudioController] WARN: failed to create " + name + ": " + e);
            return null;
        }
    }

    private playOn(audio: AudioComponent | null, label: string): void {
        if (!audio || !audio.audioTrack) return;
        try {
            if (audio.isPlaying()) {
                audio.stop(false);
            }
            audio.play(1);
        } catch (e) {
            print("[LoFiOfficeAudioController] WARN: play " + label + " failed: " + e);
        }
    }

    private static clamp01(v: number): number {
        if (typeof v !== "number" || isNaN(v)) return 0.8;
        return Math.max(0, Math.min(1, v));
    }
}
