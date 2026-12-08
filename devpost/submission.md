# Lo-Fi Office

**A cozy lo-fi room you can place around your real desk, on Specs.**

- Video: <!-- YouTube link (public, under 3 minutes) -->
- Repo: <!-- GitHub link -->

---

## Inspiration

I'm at my day job, sitting at a dreary desk. I miss my cats and I have a lot to do. I wanted the feeling of a lo-fi study stream (rainy window, a record spinning, a sleepy cat) without putting one more screen between me and my work.

On a laptop, a "cozy room" is just another window fighting for attention. On glasses, the room can sit *around* my real desk: I keep my hands busy unpacking materials and turn my head when I want to look at the window or change the record. And only the wearer sees it, so it's my quiet space even in a shared office.

## What it does

Lo-Fi Office drops four pieces of a cozy room in front of you. You drag each one to wherever you want it: on the counter, in mid-air, stacked, even on the ceiling. Each piece stays there.

- **Window:** pick Forest, Beach or Rain, or close the curtains. Each scene is an animated painted window with matching spatial ambience coming from the window's position. Rain gets occasional thunder. The ambience keeps playing when the curtains are closed, and has its own on/off toggle.
- **Robin:** while the forest scene is showing, a little robin drops by every few minutes, perches on the window, and flies off again.
- **Record player:** tap one of three album sleeves. The tonearm swings onto the record, the record spins, and that album loops.
- **Cat:** sleeps on its bed by default. It wakes up and looks at you when you move things around. Pick up the wand toy and bring it close, and it bats at it. Leave it alone for a while and it dozes off again.
- **To-do list:** tap a task to strike it through. Add, edit and delete tasks with the Specs AR keyboard. An optional soft pulse reminds you the list is there.

## How I built it

- I started the idea as a **Three.js WebXR prototype in Replit** and painted or collected all the art and sound there: window sprite sheets, cat and robin flipbooks, album sleeves, the record player models, ambience and lo-fi tracks.
- I ported it to **Lens Studio 5.25 for Specs**, building with an AI agent toolkit (CLAD in Claude Code) from a design brief I wrote first: the one spatial moment, where every piece lives, what the hands do, and five "done" criteria.
- **TypeScript** components: one main controller plus separate controllers for the window, ambience, record player, cat, robin, flipbooks, draggable pieces and the task list.
- **Spectacles Interaction Kit** for pinch-to-grab and drag on every piece, and **Spectacles UI Kit** for all buttons and panels, so everything works with real hands on device and with the mouse in Interactive Preview.
- All characters and windows are **sprite-sheet flipbooks** (4x2 and 5x2 frames) on quads, which keeps it light on the glasses' GPU.
- **LEAF automated tests:** seven scenarios that drive the real lens in preview: switch every window scene, toggle ambience (including with curtains closed), drag the wand to the cat, strike / edit / delete a task, play a record, and a **reachability test** where an IK avatar presses one control on each panel the way a standing person would. **All 7 pass.**

## Challenges I ran into

This was a much harder build than it looks.

- **Porting from the web to Specs.** Nothing carried over except the art and audio files. Every behavior had to be rebuilt in Lens Studio's component model, with world units in centimeters and an additive display where black is transparent.
- **The 3D model files were swapped.** `record_player.glb` was actually the tonearm and `record_arm.glb` was the whole turntable, and each had been normalized to about 95 units on its own longest axis, so they didn't share a scale or a pivot. The first build showed a giant floating tonearm. I fixed it in the scene without touching the original files.
- **White squares instead of art.** The image material wasn't sampling its texture (a missing shader define), so every sprite rendered as a blank white quad until that was found.
- **Readability on an additive display.** My light pastel UI text was unreadable on the cream panels, and dark colors just disappear on Specs. I deepened the panel backings to cocoa and mauve so light text reads clearly. The font also had no ✕ glyph, so "delete" is a plain "X".
- **Sprite sheets vs. 3D props.** I had planned a 3D cat bed and window frame, but the sprite sheets already draw them, so I cut the 3D versions and resized and re-placed everything around the flipbooks.
- **Lens Studio kept freezing.** Hidden permission dialogs ("Trust and Load" for the icon atlas and for the LEAF test plugin) blocked the editor with no visible window, so saves and recompiles timed out over and over. One scene edit crashed Lens Studio before it saved. Later the editor reopened on a blank temp project and hung for over an hour until I force-quit it.
- **Testing a drag that isn't a real hand.** The cat test kept failing even though the cat worked. LEAF's simulated hand starts its ray at the camera, which tricks the grab system's "depth stretch" feature into flinging the wand about a meter toward your face. I turned stretch off only for the simulated drag. Real hands aren't affected.
- **The reachability test found a real design bug.** From a natural hand position, the to-do panel's grab area blocked the ray to the window buttons, and the record player's deep grab box blocked the album sleeves. Pointing at a sleeve would have grabbed the whole record player instead. I raised the window 10 cm and moved the sleeves in front of the turntable, and the IK avatar can now press every panel.
- **No Specs device.** Everything was designed and verified in Lens Studio's preview, so comfort and real hand tracking are still unproven.

## Accomplishments that I'm proud of

- It actually feels like the room I imagined: warm, pastel, honey-wood, nothing dark.
- Every piece can be picked up and placed anywhere, and click vs. drag is tuned so that tapping a button doesn't nudge the piece.
- All five done criteria from my design brief are covered by automated tests that pass, plus a sixth test for edit/delete and a seventh for physical reachability.
- I reused 100% of my own art and audio from the original prototype.

## What I learned

- Designing for glasses starts with *where* things live and *what the hands are doing*, not with screens.
- Additive displays change your color palette: dark means invisible, and contrast has to come from deeper backings, not dark text.
- Grab areas are invisible but they matter. Two overlapping colliders can make a button unreachable even though it looks fine.
- Automated tests with a simulated body catch layout problems you'd never notice clicking around with a mouse.

## What's next for Lo-Fi Office

- Test on real Specs: comfort over a workday, real hand tracking with busy hands, and how often the robin can visit before it's distracting.
- Poke to *use* and pinch to *move*, which feels more natural on glasses.
- Remember the room layout and the task list between sessions.
- Volume controls for music and ambience, and more window scenes and albums.

## Built with

Lens Studio 5.25 · Specs (Spectacles) · TypeScript · Spectacles Interaction Kit 4.0 · Spectacles UI Kit 4.0 · LEAF 4.0 (automated Lens testing) · Claude Code + CLAD agent toolkit · original prototype in Three.js / WebXR on Replit
