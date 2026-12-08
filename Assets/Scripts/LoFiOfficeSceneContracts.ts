/**
 * LoFiOfficeSceneContracts — stable names + fixed asset manifest for Lo-Fi Office.
 *
 * Owns: scene / album ids, seed tasks, limits, and every fixed internal asset
 *       (requireAsset string literals live HERE so controllers import typed handles).
 * Expects: no @inputs (plain module).
 * Must not: touch the scene, hold mutable state, or import any *UI.ts module.
 */

export type SceneId = "forest" | "beach" | "rain" | "curtains";
export type AlbumId = "beach" | "flower" | "moon";

export const SCENE_IDS: SceneId[] = ["forest", "beach", "rain", "curtains"];
export const OPEN_SCENE_IDS: SceneId[] = ["forest", "beach", "rain"];
export const ALBUM_IDS: AlbumId[] = ["beach", "flower", "moon"];

export const DEFAULT_SCENE: SceneId = "forest";
export const MAX_TASKS = 6;
export const SEED_TASKS: string[] = ["Make supply list", "Update bio", "Return calls"];

export function isSceneId(s: string): s is SceneId {
    return SCENE_IDS.indexOf(s as SceneId) >= 0;
}

export function isAlbumId(s: string): s is AlbumId {
    return ALBUM_IDS.indexOf(s as AlbumId) >= 0;
}

/** Scene-root names created by the bootstrap (for logs / lookups only). */
export const ROOT_NAMES = {
    main: "LoFiOfficeRoot",
    window: "WindowUnit",
    windowControls: "WindowControls",
    robinPerch: "RobinPerch",
    recordPlayer: "RecordPlayerUnit",
    albumSleeves: "AlbumSleeves",
    todo: "TodoUnit",
    catBed: "CatBedUnit",
    catWand: "CatWand",
};

// ---------------------------------------------------------------------------
// Fixed asset manifest (requireAsset — string literals, paths relative to this file)
// ---------------------------------------------------------------------------

export const WINDOW_TEXTURES: { [k in SceneId]: Texture } = {
    forest: requireAsset("../forest_window.png") as Texture,
    beach: requireAsset("../beach_window.png") as Texture,
    rain: requireAsset("../rain_window.png") as Texture,
    curtains: requireAsset("../curtains_window.png") as Texture,
};

export const WINDOW_TEXTURE_NAMES: { [k in SceneId]: string } = {
    forest: "forest_window",
    beach: "beach_window",
    rain: "rain_window",
    curtains: "curtains_window",
};

/** Ambience layers per OPEN scene (curtains keeps the last open scene's audio). */
export const AMBIENCE_TRACKS: { [k in SceneId]: AudioTrackAsset[] } = {
    forest: [requireAsset("../forest_sfx.mp3") as AudioTrackAsset],
    beach: [
        requireAsset("../beach_sfx.mp3") as AudioTrackAsset,
        requireAsset("../beach_sfx_2.mp3") as AudioTrackAsset,
    ],
    rain: [
        requireAsset("../rain_1_sfx.mp3") as AudioTrackAsset,
        requireAsset("../rain_2_sfx.mp3") as AudioTrackAsset,
    ],
    curtains: [],
};

export const THUNDER_TRACKS: AudioTrackAsset[] = [
    requireAsset("../thunder_1_sfx.mp3") as AudioTrackAsset,
    requireAsset("../thunder_2_sfx.mp3") as AudioTrackAsset,
    requireAsset("../thunder_3_sfx.mp3") as AudioTrackAsset,
];

export const ALBUM_TRACKS: { [k in AlbumId]: AudioTrackAsset } = {
    beach: requireAsset("../beach_album_lofi.mp3") as AudioTrackAsset,
    flower: requireAsset("../flower_album_lofi.mp3") as AudioTrackAsset,
    moon: requireAsset("../rain_album_lofi.mp3") as AudioTrackAsset,
};

export const SFX_BUTTON_CLICK = requireAsset("../GeneratedSFX/ButtonClick.wav") as AudioTrackAsset;
export const SFX_TASK_TICK = requireAsset("../GeneratedSFX/TaskTick.wav") as AudioTrackAsset;
export const SFX_NEEDLE_DROP = requireAsset("../GeneratedSFX/NeedleDrop.wav") as AudioTrackAsset;

export const RECORD_LABEL_TEXTURE = requireAsset("../lavender_record.png") as Texture;
// NOTE: the provided GLB names are swapped — record_player.glb holds the tonearm.
export const RECORD_ARM_PREFAB = requireAsset("../record_player.glb") as ObjectPrefab;

export const CAT_WAKE_SLEEP_SHEET = requireAsset("../cat-wake-sleep-4x2.png") as Texture;
export const CAT_SWAT_SHEET = requireAsset("../cat-swat-5x2.png") as Texture;
export const ROBIN_SHEET = requireAsset("../robin-5x2.png") as Texture;
export const CAT_WAND_TEXTURE = requireAsset("../cat_toy_wand.png") as Texture;

/** Sprite-sheet grids (cols x rows), frames numbered row-major from the top-left. */
export const SHEET_GRID = {
    catWakeSleep: { cols: 4, rows: 2 },
    catSwat: { cols: 5, rows: 2 },
    robin: { cols: 5, rows: 2 },
};
