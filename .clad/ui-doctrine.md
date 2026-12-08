# Lo-Fi Office UI doctrine (shared by all UI module agents) — READ FULLY FIRST

## Versions (verified)
- Lens Studio 5.25.1.26112106; UIKit 4.0.1; InteractionKit 4.0.0; Motion 4.0.0; Icons 4.0.0.
- Checked-in `UIKitHelpers.ts` is stamped UIKit 4.0.0 -> version MISMATCH -> NOT copied. Do NOT import any
  `UIKitHelpers`. Each module is self-contained (private helper functions inside its own file).
- Contract: `specs-build-ui/references/uikit-4.0.md` (rules summarized below). Package sources (read-only) are
  under `Cache/TypeScript/Src/Packages/UIKit.lspkg/Scripts/` — check there before using any symbol not listed here.

## Verified imports (use exactly these)
```ts
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"          // new Event<T>(); evt.invoke(v); evt.publicApi()
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment, TextSizing, IconLayout} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexDirection, FlexJustify, FlexAlign, FlexAlignSelf} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer, setTransformZOffset} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"
```
Verified members:
- `Button`: `setVariant({theme:"System3", shape:"Rectangle"|"Capsule"|"Round", style:"Primary"|"Secondary"|"Ghost"|"Prism"|"PrismGhost"})`
  BEFORE `initialize()`; `setIsToggleable(true)` BEFORE `initialize()`; `size: vec3` (cm); `initialize(): boolean`;
  `onTriggerUp: PublicApi<InteractorEvent>`; `isOn` get/set (toggle visual state; setting from code is the
  "external" path); `inactive` get/set (boolean); `onValueChange: PublicApi<number>`.
- `addContentToElement(obj, {text?, leadingIcon?: Texture, iconLayout?, textAlignment?, textSizing?, textSize?, spacing?, autoResize?, sizeOverride?: vec2})`
  returns `ElementContent`. On the returned content (live props): `text`, `textSize`, `leadingIcon: Texture|null`,
  `leadingIconSize: number` (cm, single number), `useTextColorOverride: boolean`, `textColorOverride: vec4`,
  `wrapText`, `zOffset`, `opacity`. There is NO strikethrough and NO `textColor` field.
- `FlexLayout`: `direction`, `justifyContent`, `alignItems`, `width`, `height`, `rowGap`, `columnGap`, `gap` (set),
  `paddingTop/Right/Bottom/Left`, `refreshChildren()`, `markDirty()`. `refreshChildren()` SKIPS disabled children
  (`if (!child.enabled) continue`) — so hide a pooled row by `sceneObject.enabled = false` then `refreshChildren()`.
- `FlexItem`: `overrideWidth`, `overrideHeight`, `flexGrow`, `flexShrink`, `alignSelf`, `margin*`, `setFlex(g,s,b)`.
- `RoundedRectangle` (light surface): `size: vec2`, `cornerRadius`, `backgroundColor: vec4`, `opacity`,
  `useTexture: boolean`, `texture: Texture`, `border: boolean`, `borderSize`, `borderColor: vec4`, `initialize()`,
  `renderOrder`.
- `new CanvasController(hostSceneObject).ensure(new vec2(w, h))` — Canvas on the panel host (rule 2).

## Rules (from references/uikit-4.0.md — apply all)
1. Layout = Flex, never absolute X/Y. `localPosition` is ONLY for a small +Z depth offset (`setTransformZOffset`).
2. Depth separation BY CONSTRUCTION: the panel host gets `new CanvasController(host).ensure(size)`. Backing
   RoundedRectangle at z=0; the node that begins the next stacked coplanar layer (the Flex content container)
   gets ONE absolute +Z of 0.1 cm; overlays on top of buttons (strike lines, sleeve art) +0.6 cm relative to their
   cell (in front of the 1 cm-deep button face). Never stagger Z per nesting level.
3. Init order: `setVariant` / `setIsToggleable` BEFORE `initialize()`; call `initialize()` yourself, then wire
   `onTriggerUp` immediately after. Never defer wiring into an UpdateEvent retry loop.
4. Text size is a font number (~28-48), not cm. Standalone (non-button) labels need explicit `sizeOverride`.
5. Cross-axis fill needs `alignItems: FlexAlign.Stretch` (or explicit overrideWidth/Height) — otherwise scale 0.
   Call `refreshChildren()` after adding/enabling/disabling rows.
6. Children inherit parent layer: ALWAYS `createChildSceneObjectWithParentLayer(name, parent)`, never raw
   `global.scene.createSceneObject`.
7. Theme: only `"System3"`. Never System2 / PrimaryNeutral / Special. No writes to any `_private` UIKit field.
8. Icons: only the icon-step paths listed below (or text-only). Never type any other `requireAsset` path; never call
   `requireAsset` at module top level — only inside the build method, wrapped in try/catch, null on failure.
9. Do NOT use `Frame` (the unit roots carry `LoFiOfficeDraggable` = Interactable + InteractableManipulation; a
   Frame's own translate/scale would fight it). Backing = one pastel `RoundedRectangle`.

## Module skeleton (same for every module)
- `@component export class <ClassName> extends BaseScriptComponent`, file `Assets/Scripts/<ClassName>.ts`.
- The script is attached (by the bootstrap step) to its scene-authored unit root SceneObject (`WindowControls`,
  `AlbumSleeves`, `TodoUnit`). The module builds its UIKit subtree under ONE child host
  `<ClassName>Panel` created with `createChildSceneObjectWithParentLayer(..., this.sceneObject)` at local (0,0,0.5)
  (0.5 cm in front of the root so it sits in front of any root collider/mesh), scale 1.
- Events: `private xEvent = new Event<T>()` + `public readonly onX: PublicApi<T> = this.xEvent.publicApi()` as
  FIELD initializers (subscribable at any time, before build). For `PublicApi<void>` use `new Event<void>()` and
  `invoke()`.
- Build in `this.createEvent("OnStartEvent").bind(() => this.build())` (UIKit/IK init-order rule). Setters may be
  called by `LoFiOfficeMain` BEFORE build: every setter ALWAYS stores state in private fields and calls
  `this.applyState()` only `if (this.built)`; `build()` ends with `applyState()`. Setters must never throw before
  build. Wrap `build()` in try/catch and `print("[<ClassName>] build failed: " + e)` on failure.
- Lifecycle logs: `print("[<ClassName>] built")` at end of build (bootstrap/verify look for it).
- Selection highlight for toggle-style buttons: buttons are `setIsToggleable(true)`; on `onTriggerUp` the module
  (a) updates its own state optimistically, (b) invokes its event, (c) re-syncs every button's `isOn` from state ONE
  frame later via a single reusable `DelayedCallbackEvent` (`this.syncEvt = this.createEvent("DelayedCallbackEvent")`,
  bound once to `applyState`; trigger with `this.syncEvt.reset(0)`), so the IK toggle state machine finishes first.
  This is one bounded callback, not a retry loop. Click SFX are NOT played by UI (set `button.playAudio = false`
  is NOT required — leave UIKit default).
- Public exposure: `@input` with `@hint` for user-relevant visual knobs only (colors, periods, textures). Any
  `@input` Texture is `@allowUndefined` with code fallback.
- No gameplay logic, no scene lookups outside own subtree, no audio.

## Theme (light pastels, additive display — nothing dark)
Additive: black = transparent, white = boldest. Pastel backings at partial opacity so near-white text reads.
- Text: theme default (near white). Where you override text color use `TEXT = new vec4(1, 0.98, 0.95, 1)`.
- CREAM   = vec4(1.00, 0.95, 0.85, 1)  — todo panel backing (opacity 0.40)
- BLUSH   = vec4(1.00, 0.78, 0.83, 1)
- LAVENDER= vec4(0.80, 0.74, 1.00, 1)  — window control row backing (opacity 0.40)
- SAGE    = vec4(0.72, 0.90, 0.75, 1)
- BUTTER  = vec4(1.00, 0.92, 0.60, 1)  — highlight / default pulseColor / playing-sleeve border
- HONEY   = vec4(0.96, 0.80, 0.55, 1)  — panel border color
- Corner radius: backing 1.5 cm; buttons use shape defaults (Capsule for window row, Rectangle elsewhere).
- Button style: "Secondary" normal buttons; row buttons in the to-do list "Ghost"; toggled state is the
  highlight (UIKit's toggled visual). Backing border: `border = true, borderSize = 0.25, borderColor = HONEY`.

## Icons (from icon step; text-only for any icon not listed as verified)
icon.json had not been written when modules were dispatched; these PNGs were written by the IconSelector
(icon step) and verified on disk (>10 KB each). Use ONLY these:
| icon | requireAsset path (from Assets/Scripts) |
|---|---|
| forest | "../Icons/forest.png" |
| beach_access | "../Icons/beach_access.png" |
| rainy | "../Icons/rainy.png" |
| curtains_closed | "../Icons/curtains_closed.png" |
| volume_up | "../Icons/volume_up.png" |
| check_circle | "../Icons/check_circle.png" |
| add | NOT available -> text-only (expose @input Texture, null fallback) |
| auto_awesome | NOT available -> text-only (expose @input Texture, null fallback) |

Load pattern (inside build only):
```ts
private loadIcon(input: Texture | undefined, path: string | null): Texture | null {
  if (input) return input
  if (!path) return null
  try { return requireAsset(path) as Texture } catch (e) { print("[X] icon missing: " + path); return null }
}
```
`requireAsset` path is relative to the script file (`Assets/Scripts/`), i.e. `"../Icons/forest.png"`.
Each icon is also exposed as an `@input @allowUndefined` Texture so a designer can swap it.
Leading icon on a button face: pass `leadingIcon` to `addContentToElement`, then `content.leadingIconSize = 2.2`.

## Verification the module agent does
Read every UIKit file it imports from (to confirm members), self-review against the rules above. Do not run a
TypeScript recompile — the parent ui step recompiles the whole set once all modules are written.
