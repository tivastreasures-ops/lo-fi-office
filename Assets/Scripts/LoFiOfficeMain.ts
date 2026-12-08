/**
 * LoFiOfficeMain — orchestrator on LoFiOfficeRoot.
 *
 * Owns: wiring UI events -> LoFiOfficeState -> controllers -> UI setters, the UI SFX
 *       helper, the task-input fallback, and the LEAF test API.
 * Expects (@input, wired by bootstrap): the 3 UI modules, 5 controllers, 5 draggables.
 * Must not: create Text / UIKit components, build authored roots, or call any sibling
 *       component from onAwake (everything cross-component runs in onStart).
 */
import { LoFiOfficeWindowControlsUI } from "./LoFiOfficeWindowControlsUI";
import { LoFiOfficeAlbumSleevesUI } from "./LoFiOfficeAlbumSleevesUI";
import { LoFiOfficeTodoPanelUI } from "./LoFiOfficeTodoPanelUI";
import { LoFiOfficeWindowController } from "./LoFiOfficeWindowController";
import { LoFiOfficeAmbienceController } from "./LoFiOfficeAmbienceController";
import { LoFiOfficeRobinController } from "./LoFiOfficeRobinController";
import { LoFiOfficeRecordPlayerController } from "./LoFiOfficeRecordPlayerController";
import { LoFiOfficeCatController } from "./LoFiOfficeCatController";
import { LoFiOfficeDraggable } from "./LoFiOfficeDraggable";
import { LoFiOfficeAudioController } from "./LoFiOfficeAudioController";
import { LoFiOfficeTaskInput } from "./LoFiOfficeTaskInput";
import { LoFiOfficeState, TaskItem } from "./LoFiOfficeState";
import { AlbumId, DEFAULT_SCENE, SceneId, SEED_TASKS, isAlbumId, isSceneId } from "./LoFiOfficeSceneContracts";

@component
export class LoFiOfficeMain extends BaseScriptComponent {
    @input
    @hint("Wireframe every collider for hit-zone debugging (takes effect on preview restart)")
    debugColliders: boolean = false;

    @input
    @hint("Verbose state logging")
    debugLogs: boolean = false;

    // ---- UI modules (passive views) ----
    @input windowControlsUI!: LoFiOfficeWindowControlsUI;
    @input albumSleevesUI!: LoFiOfficeAlbumSleevesUI;
    @input todoPanelUI!: LoFiOfficeTodoPanelUI;

    // ---- controllers ----
    @input windowController!: LoFiOfficeWindowController;
    @input ambienceController!: LoFiOfficeAmbienceController;
    @input robinController!: LoFiOfficeRobinController;
    @input recordPlayerController!: LoFiOfficeRecordPlayerController;
    @input catController!: LoFiOfficeCatController;

    // ---- draggable pieces ----
    @input windowDraggable!: LoFiOfficeDraggable;
    @input recordPlayerDraggable!: LoFiOfficeDraggable;
    @input todoDraggable!: LoFiOfficeDraggable;
    @input catBedDraggable!: LoFiOfficeDraggable;
    @input wandDraggable!: LoFiOfficeDraggable;

    // ---- tunables ----
    @input
    @hint("Tasks shown at start (max 6)")
    seedTasks: string[] = ["Make supply list", "Update bio", "Return calls"];

    @input
    @hint("forest | beach | rain | curtains")
    startScene: string = "forest";

    @input
    @hint("UI click / tick volume")
    sfxVolume: number = 0.8;

    private state: LoFiOfficeState = new LoFiOfficeState();
    private audio: LoFiOfficeAudioController | null = null;
    private taskInput: LoFiOfficeTaskInput | null = null;
    private started = false;
    private refsOk = false;
    private debugWandHeld = false;
    private fallbackTaskCounter = 0;

    onAwake(): void {
        this.refsOk = this.validateRefs();
        // Own-field construction only (children of this SceneObject + plain TS helpers).
        this.audio = new LoFiOfficeAudioController(this.getSceneObject(), this.sfxVolume);
        this.taskInput = new LoFiOfficeTaskInput(this);
        this.createEvent("OnStartEvent").bind(() => this.onStart());
    }

    private validateRefs(): boolean {
        const missing: string[] = [];
        const req: { [k: string]: any } = {
            windowControlsUI: this.windowControlsUI,
            albumSleevesUI: this.albumSleevesUI,
            todoPanelUI: this.todoPanelUI,
            windowController: this.windowController,
            ambienceController: this.ambienceController,
            robinController: this.robinController,
            recordPlayerController: this.recordPlayerController,
            catController: this.catController,
            windowDraggable: this.windowDraggable,
            recordPlayerDraggable: this.recordPlayerDraggable,
            todoDraggable: this.todoDraggable,
            catBedDraggable: this.catBedDraggable,
            wandDraggable: this.wandDraggable,
        };
        for (const k in req) {
            if (!req[k]) missing.push(k);
        }
        if (missing.length > 0) {
            print("LoFiOfficeMain: required @input not wired: " + missing.join(", ") + " — check bootstrap wiring.");
        }
        return missing.length === 0;
    }

    // ------------------------------------------------------------------
    // Start: every cross-component call lives here.
    // ------------------------------------------------------------------
    private onStart(): void {
        if (!this.refsOk) return;
        if (this.debugColliders) {
            // Unit roots are scene-root siblings, so walk each draggable piece (colliders exist after their onAwake).
            const pieces = [this.windowDraggable, this.recordPlayerDraggable, this.todoDraggable, this.catBedDraggable, this.wandDraggable];
            for (const p of pieces) this.setColliderDebugAll(p.getSceneObject(), true);
        }

        this.bindUi();
        this.bindStateToViews();
        this.bindDraggables();

        // Seed state (events fire into bound views).
        this.started = true;
        this.state.setAmbience(this.ambienceController.defaultOn !== false);
        const seeds = this.seedTasks && this.seedTasks.length > 0 ? this.seedTasks : SEED_TASKS;
        this.state.seedTasks(seeds);
        const scene: SceneId = isSceneId(this.startScene) ? this.startScene : DEFAULT_SCENE;
        this.state.setScene(scene);

        // Opening paint (idempotent — covers values equal to the defaults that fired no event).
        this.applyScene(this.state.getScene());
        this.ambienceController.setEnabled(this.state.isAmbienceOn());
        this.windowControlsUI.setAmbienceOn(this.state.isAmbienceOn());
        this.albumSleevesUI.setPlayingAlbum(null);
        this.todoPanelUI.setTasks(this.state.getTasks());
        this.todoPanelUI.setPulseOn(this.state.isPulseOn());
        this.todoPanelUI.setAddTaskEnabled(this.state.canAddTask());
        this.log("started: scene=" + this.state.getScene() + " tasks=" + this.state.getTaskCount());
    }

    private bindUi(): void {
        this.windowControlsUI.onSceneSelected.add((s: string) => {
            this.playClick();
            this.setScene(s);
        });
        this.windowControlsUI.onAmbienceToggled.add((on: boolean) => {
            this.playClick();
            this.setAmbience(on);
        });
        this.albumSleevesUI.onAlbumSelected.add((id: string) => {
            this.playClick();
            this.playAlbum(id);
        });
        this.todoPanelUI.onTaskToggled.add((i: number) => this.toggleTask(i));
        this.todoPanelUI.onAddTaskRequested.add(() => {
            this.playClick();
            this.requestAddTask();
        });
        this.todoPanelUI.onPulseToggled.add((on: boolean) => {
            this.playClick();
            this.setPulse(on);
        });
        this.todoPanelUI.onTaskEditRequested.add((i: number) => {
            this.playClick();
            this.requestEditTask(i);
        });
        this.todoPanelUI.onTaskDeleteRequested.add((i: number) => {
            this.playClick();
            this.deleteTask(i);
        });
    }

    private bindStateToViews(): void {
        this.state.onSceneChanged.add((s: SceneId) => {
            if (this.started) this.applyScene(s);
        });
        this.state.onAmbienceChanged.add((on: boolean) => {
            if (!this.started) return;
            this.ambienceController.setEnabled(on);
            this.windowControlsUI.setAmbienceOn(on);
        });
        this.state.onAlbumChanged.add((id: AlbumId | null) => {
            if (!this.started) return;
            if (id) this.recordPlayerController.playAlbum(id);
            else this.recordPlayerController.stop();
            this.albumSleevesUI.setPlayingAlbum(id);
        });
        this.state.onTasksChanged.add((tasks: TaskItem[]) => {
            if (!this.started) return;
            this.todoPanelUI.setTasks(tasks);
            this.todoPanelUI.setAddTaskEnabled(this.state.canAddTask());
        });
        this.state.onTaskToggled.add((t) => {
            if (!this.started) return;
            this.todoPanelUI.setTaskDone(t.index, t.done);
            if (t.done && this.audio) this.audio.playTaskTick();
        });
        this.state.onPulseChanged.add((on: boolean) => {
            if (this.started) this.todoPanelUI.setPulseOn(on);
        });
    }

    private bindDraggables(): void {
        const all = [
            this.windowDraggable,
            this.recordPlayerDraggable,
            this.todoDraggable,
            this.catBedDraggable,
            this.wandDraggable,
        ];
        for (const d of all) {
            d.onDragStart.add(() => this.catController.wake());
        }
        this.wandDraggable.onDragStart.add(() => this.catController.setWandHeld(true, this.debugWandHeld));
        this.wandDraggable.onDragEnd.add(() => this.catController.setWandHeld(this.debugWandHeld, this.debugWandHeld));
        this.wandDraggable.onClick.add(() => this.catController.setWandHeld(this.debugWandHeld, this.debugWandHeld));
    }

    /** Pushes one scene to window, ambience, robin gate and the scene buttons. */
    private applyScene(scene: SceneId): void {
        this.windowController.setScene(scene);
        this.ambienceController.setScene(scene);
        this.robinController.setForestShown(scene === "forest");
        this.windowControlsUI.setSelectedScene(scene);
    }

    private requestAddTask(): void {
        if (!this.state.canAddTask()) {
            this.todoPanelUI.setAddTaskEnabled(false);
            return;
        }
        const input = this.taskInput;
        if (!input || !input.isAvailable()) {
            this.addFallbackTask("keyboard unavailable");
            return;
        }
        input.requestText(
            (text: string) => this.addTask(text),
            (reason: string) => {
                // Preview often has no AR keyboard: keep Add task useful and safe.
                if (reason !== "cancelled") this.addFallbackTask(reason);
            }
        );
    }

    /** Opens the AR keyboard pre-filled with the task's text; commits a rename. */
    private requestEditTask(index: number): void {
        const current = this.state.getTaskText(index);
        if (current.length === 0) return;
        const input = this.taskInput;
        if (!input || !input.isAvailable()) {
            // Preview usually has no AR keyboard; editing needs real Specs (or editTask via LEAF).
            this.log("edit skipped: keyboard unavailable");
            return;
        }
        input.requestText(
            (text: string) => this.editTask(index, text),
            (reason: string) => this.log("edit cancelled (" + reason + ")"),
            undefined,
            current
        );
    }

    private addFallbackTask(reason: string): void {
        this.fallbackTaskCounter++;
        this.log("task input fallback (" + reason + ")");
        this.addTask("New task " + this.fallbackTaskCounter);
    }

    private playClick(): void {
        if (this.audio) this.audio.playClick();
    }

    private log(msg: string): void {
        if (this.debugLogs) print("LoFiOfficeMain: " + msg);
    }

    // ------------------------------------------------------------------
    // Test API (LEAF) — safe before start (state only) and after.
    // ------------------------------------------------------------------
    setScene(scene: string): void {
        if (!isSceneId(scene)) {
            print("LoFiOfficeMain: unknown scene '" + scene + "'");
            return;
        }
        this.state.setScene(scene);
        // setScene on an unchanged scene still re-syncs the ambience "last open" bookkeeping.
        if (this.started && this.refsOk) this.ambienceController.setScene(scene);
    }

    getScene(): string {
        return this.state.getScene();
    }

    getWindowTextureName(): string {
        return this.refsOk ? this.windowController.getTextureName() : "";
    }

    getAmbienceScene(): string {
        return this.refsOk ? this.ambienceController.getAudibleScene() : this.state.getAmbienceScene();
    }

    toggleAmbience(): void {
        this.setAmbience(!this.state.isAmbienceOn());
    }

    setAmbience(on: boolean): void {
        this.state.setAmbience(on);
    }

    isAmbiencePlaying(): boolean {
        return this.refsOk && this.started ? this.ambienceController.isPlaying() : false;
    }

    playAlbum(albumId: string): void {
        if (!isAlbumId(albumId)) {
            print("LoFiOfficeMain: unknown album '" + albumId + "'");
            return;
        }
        this.state.setPlayingAlbum(albumId);
    }

    getPlayingAlbum(): string | null {
        return this.state.getPlayingAlbum();
    }

    isRecordSpinning(): boolean {
        return this.refsOk && this.started ? this.recordPlayerController.isSpinning() : false;
    }

    toggleTask(index: number): void {
        this.state.toggleTask(index);
    }

    isTaskDone(index: number): boolean {
        return this.state.isTaskDone(index);
    }

    isTaskStruck(index: number): boolean {
        return this.refsOk && this.started ? this.todoPanelUI.isTaskStruck(index) : false;
    }

    getTaskCount(): number {
        return this.state.getTaskCount();
    }

    /** LEAF/test API: rename task at index (keeps its done state). */
    editTask(index: number, text: string): void {
        this.state.renameTask(index, text);
    }

    /** LEAF/test API: remove task at index. */
    deleteTask(index: number): void {
        this.state.deleteTask(index);
    }

    /** LEAF/test API */
    getTaskText(index: number): string {
        return this.state.getTaskText(index);
    }

    addTask(text: string): void {
        this.state.addTask(text);
    }

    setPulse(on: boolean): void {
        this.state.setPulse(on);
    }

    getCatState(): string {
        return this.refsOk && this.started ? this.catController.getCatState() : "sleeping";
    }

    isCatAwake(): boolean {
        return this.refsOk && this.started ? this.catController.isAwake() : false;
    }

    isCatSwatting(): boolean {
        return this.refsOk && this.started ? this.catController.isSwatting() : false;
    }

    debugSetWandHeld(held: boolean): void {
        this.debugWandHeld = held;
        if (this.refsOk && this.started) this.catController.setWandHeld(held, held);
    }

    debugTriggerRobinVisit(): void {
        if (this.refsOk && this.started) this.robinController.triggerVisit();
    }

    isRobinVisiting(): boolean {
        return this.refsOk && this.started ? this.robinController.isVisiting() : false;
    }

    // Hard Rule 6.7 walker: wireframe every collider/body under obj.
    private setColliderDebugAll(obj: SceneObject, enable: boolean): void {
        const c = obj.getComponent("Physics.ColliderComponent") as ColliderComponent | null;
        if (c) c.debugDrawEnabled = enable;
        const b = obj.getComponent("Physics.BodyComponent") as ColliderComponent | null;
        if (b) b.debugDrawEnabled = enable;
        for (let i = 0; i < obj.getChildrenCount(); i++) {
            this.setColliderDebugAll(obj.getChild(i), enable);
        }
    }
}
