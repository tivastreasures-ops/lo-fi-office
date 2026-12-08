/**
 * LoFiOfficeState — plain TS single source of truth for Lo-Fi Office.
 *
 * Owns: scene, lastOpenScene, ambienceOn, playingAlbum, tasks[{text,done}], pulseOn,
 *       and change events. Every setter returns whether anything changed.
 * Expects: no @inputs (constructed by LoFiOfficeMain).
 * Must not: touch the scene, audio, or any UI module.
 */
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { AlbumId, MAX_TASKS, SceneId, DEFAULT_SCENE } from "./LoFiOfficeSceneContracts";

export interface TaskItem {
    text: string;
    done: boolean;
}

export interface TaskToggle {
    index: number;
    done: boolean;
}

export class LoFiOfficeState {
    private scene: SceneId = DEFAULT_SCENE;
    private lastOpenScene: SceneId = DEFAULT_SCENE;
    private ambienceOn = true;
    private playingAlbum: AlbumId | null = null;
    private tasks: TaskItem[] = [];
    private pulseOn = false;

    private sceneChangedEvent = new Event<SceneId>();
    private ambienceChangedEvent = new Event<boolean>();
    private albumChangedEvent = new Event<AlbumId | null>();
    private tasksChangedEvent = new Event<TaskItem[]>();
    private taskToggledEvent = new Event<TaskToggle>();
    private pulseChangedEvent = new Event<boolean>();

    readonly onSceneChanged: PublicApi<SceneId> = this.sceneChangedEvent.publicApi();
    readonly onAmbienceChanged: PublicApi<boolean> = this.ambienceChangedEvent.publicApi();
    readonly onAlbumChanged: PublicApi<AlbumId | null> = this.albumChangedEvent.publicApi();
    readonly onTasksChanged: PublicApi<TaskItem[]> = this.tasksChangedEvent.publicApi();
    readonly onTaskToggled: PublicApi<TaskToggle> = this.taskToggledEvent.publicApi();
    readonly onPulseChanged: PublicApi<boolean> = this.pulseChangedEvent.publicApi();

    // ---- scene ----
    getScene(): SceneId {
        return this.scene;
    }

    /** The scene whose ambience is audible: curtains keeps the last open scene. */
    getAmbienceScene(): SceneId {
        return this.scene === "curtains" ? this.lastOpenScene : this.scene;
    }

    setScene(scene: SceneId): boolean {
        if (scene !== "curtains") this.lastOpenScene = scene;
        if (scene === this.scene) return false;
        this.scene = scene;
        this.sceneChangedEvent.invoke(scene);
        return true;
    }

    // ---- ambience ----
    isAmbienceOn(): boolean {
        return this.ambienceOn;
    }

    setAmbience(on: boolean): boolean {
        if (on === this.ambienceOn) return false;
        this.ambienceOn = on;
        this.ambienceChangedEvent.invoke(on);
        return true;
    }

    // ---- album ----
    getPlayingAlbum(): AlbumId | null {
        return this.playingAlbum;
    }

    setPlayingAlbum(id: AlbumId | null): boolean {
        if (id === this.playingAlbum) return false;
        this.playingAlbum = id;
        this.albumChangedEvent.invoke(id);
        return true;
    }

    // ---- tasks ----
    getTasks(): TaskItem[] {
        return this.tasks.map((t) => ({ text: t.text, done: t.done }));
    }

    getTaskCount(): number {
        return this.tasks.length;
    }

    isTaskDone(index: number): boolean {
        return index >= 0 && index < this.tasks.length ? this.tasks[index].done : false;
    }

    /** Replaces the list (trimmed to MAX_TASKS) and emits onTasksChanged. */
    seedTasks(texts: string[]): void {
        this.tasks = [];
        for (let i = 0; i < texts.length && this.tasks.length < MAX_TASKS; i++) {
            const t = (texts[i] || "").trim();
            if (t.length > 0) this.tasks.push({ text: t, done: false });
        }
        this.tasksChangedEvent.invoke(this.getTasks());
    }

    /** Flips done; returns the new done value, or null for a bad index. */
    toggleTask(index: number): boolean | null {
        if (index < 0 || index >= this.tasks.length) return null;
        const task = this.tasks[index];
        task.done = !task.done;
        this.taskToggledEvent.invoke({ index: index, done: task.done });
        return task.done;
    }

    /** Replaces a task's text (keeps its done flag). Emits onTasksChanged. */
    renameTask(index: number, text: string): boolean {
        const t = (text || "").trim();
        if (index < 0 || index >= this.tasks.length || t.length === 0) return false;
        this.tasks[index].text = t;
        this.tasksChangedEvent.invoke(this.getTasks());
        return true;
    }

    /** Removes a task. Emits onTasksChanged. */
    deleteTask(index: number): boolean {
        if (index < 0 || index >= this.tasks.length) return false;
        this.tasks.splice(index, 1);
        this.tasksChangedEvent.invoke(this.getTasks());
        return true;
    }

    getTaskText(index: number): string {
        return index >= 0 && index < this.tasks.length ? this.tasks[index].text : "";
    }

    canAddTask(): boolean {
        return this.tasks.length < MAX_TASKS;
    }

    addTask(text: string): boolean {
        const t = (text || "").trim();
        if (t.length === 0 || !this.canAddTask()) return false;
        this.tasks.push({ text: t, done: false });
        this.tasksChangedEvent.invoke(this.getTasks());
        return true;
    }

    // ---- pulse ----
    isPulseOn(): boolean {
        return this.pulseOn;
    }

    setPulse(on: boolean): boolean {
        if (on === this.pulseOn) return false;
        this.pulseOn = on;
        this.pulseChangedEvent.invoke(on);
        return true;
    }
}
