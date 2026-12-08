---
status: approved
---

# Design brief: Lo-Fi Office

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
I'm at my day job sitting at my dreary desk. I miss my cats and have a lot to do. I put on my Specs while I'm unpacking round table materials. I see my lo-fi window set to the woods, so a little bird visits me every now and then. I set my record player on the counter and pick a groovy song. The cat is sleeping, but I pick up the cat toy and play with it for a moment to laugh at it swatting. My to-do list is in front of me so I don't forget my other tasks.

## Why it belongs on glasses
- Uses: draws in the world, leaves your body free.
- Why it's better than the phone or laptop version: the cozy room is placed around my real desk, and each piece stays where I put it. I can keep my hands busy unpacking and turn my head to see the window or record player. A laptop version would be one more screen in the way of my work. And anyone using this wants the quiet lo-fi without necessarily having everyone see it: only the wearer sees the room.

## Product or overlay
- Type: product. The cozy room is the experience.
- What the real version would sense: nothing. Pieces are placed by hand and stay fixed in the room (world-anchored) for the session.
- Stand-in for the preview: none needed. Real counters and desks aren't detected; the user drags each piece to wherever they want, in mid-air, stacked, or even on the ceiling.

## Existing art and sound (port from Replit)
The learner started this as a Three.js WebXR build in Replit (`lofi-room`, https://replit.com/@tivastreasures/lofi-room, files in `artifacts/lofi-room/public/`). Reuse these files with their filenames unchanged. They are already imported directly into `Assets/`.
- Window scenes: `forest_window.png`, `beach_window.png`, `rain_window.png`, and `curtains_window.png` (the closed window).
- Ambience: `forest_sfx.mp3`; `beach_sfx.mp3`, `beach_sfx_2.mp3`; `rain_1_sfx.mp3`, `rain_2_sfx.mp3`; `thunder_1_sfx.mp3` to `thunder_3_sfx.mp3`, used as occasional thunder over rain (default).
- Record player: `record_player.glb`, `record_arm.glb`, `lavender_record.png` (record label).
- Albums: `beach_album_lofi.mp3` + `beach_sleeve.png`; `flower_album_lofi.mp3` + `flower_sleeve.png`; `rain_album_lofi.mp3` + `moon_sleeve.png` (default pairing).
- Cat: `cat-wake-sleep-4x2.png` (sleep and wake, 4x2 frames) and `cat-swat-5x2.png` (swatting, 5x2 frames), shown as flipbook sprites on a cat bed.
- Cat toy: `cat_toy_wand.png`.
- Robin: `robin-5x2.png` (5x2 frames).
- Style: warm light, pastel and honey-wood tones, nothing dark.

## Where things live
- Where the user is looking during the main task: down and forward at their desk, where they're unpacking.
- Every piece can be dragged anywhere and stays fixed in the room where it's dropped.
- Starting layout: all four pieces (window, record player, cat bed, to-do list) start grouped in front of the user, so they know they have to move each one where they want it. The demo shows the user dragging pieces into place. Pieces sit in a shallow arc about 80 to 100 cm away, a little below eye level, facing the user, with gaps so none overlap (default).
- Window: about 60 x 45 cm, top left of the group (default).
- Record player: about 35 cm wide, with its three album sleeves beside it as big buttons, top right of the group (default).
- Cat bed: about 40 cm wide, lower right of the group (default).
- Cat toy wand: about 35 cm long, resting beside the cat bed (default).
- To-do list panel: about 30 x 25 cm, lower left of the group (default).

## Hands and input
- Move any piece: click and drag (pinch and drag) on the piece itself. Drop it and it stays there.
- Use a piece: click (quick pinch) on its buttons. A small drag threshold (about 2 cm) separates a click from a drag (default).
- Choose the window scene: click buttons on the window frame for Forest, Beach, Rain, or Close (curtains).
- Ambience on/off: a toggle button on the window frame.
- Choose and play a record: click an album sleeve. The arm swings onto the record, the record spins, and that album plays.
- Play with the cat: click and drag the wand. Moving the wand is how you use it.
- To-do list: click a task to tick it off. Click "Add task" to type a new one with the SPECS AR keyboard. A "Pulse" toggle turns the task glow on or off.
- Targets are big and highlight when aimed at.
- Voice: none.

## When things show
- Robin: visits at random (about every 1 to 3 minutes, default), lands on the window while the forest scene is showing (default), plays its animation, then flies off.
- Cat: sleeps by default. Wakes up and just looks at you whenever you start moving any piece. Plays and bats at the wand when you pick up the wand and bring it near (within about 40 cm, default). Goes back to sleep after about 10 seconds with nothing happening (default).
- Music: the chosen album loops, so it always plays.
- Ambience: plays the sound of the chosen scene. Keeps playing when the window is closed (curtains), using the last scene picked. Stops only when the ambience toggle is off. Sound comes from the window's position (spatial).
- Tasks: a very minimal pulsing glow, which the user can turn on or off. Ticking a task off draws a line through its text.
- If something needs attention out of view: none. Nothing in this Lens needs urgent attention.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. You can choose which window scene you want to see (forest, beach, rain), or you can close it (curtains).
2. You can turn the ambiance on and off, and it keeps playing when the window is closed.
3. The cat reacts to the wand toy: dragging the wand near the sleeping cat makes it wake and swat at it.
4. You can cross off an item on your to-do list: clicking a task draws a line through it.
5. You can choose and play a record: clicking an album sleeve plays that album.

## Out of scope
- Remembering the layout or tasks between sessions.
- Detecting real counters, desks, or walls.
- Poke interactions (pinch only, so it works with the mouse in the preview).
- Voice commands.
- Volume sliders for music and ambience.
- Sharing the room with other people.

## Risks and open questions
- The art and sound were copied by hand from the Replit app into `Assets/`. If any file is missing, ask the learner rather than generating a replacement.
- The SPECS AR keyboard may not work in the preview. CLAD should try it first. If it doesn't work, the list starts with these tasks: "Make supply list", "Update bio", "Return calls".
- Click versus drag on the same piece: a small accidental drag while clicking could nudge a piece. Tune the drag threshold if this happens.
- On real glasses, the learner prefers poke for "use" and pinch for "move". That's for a later version.
- Privacy of sound: SPECS plays audio through open speakers near the ears, so people sitting very close might faintly hear the music. Only real glasses can say how much.
- Feel unproven: comfort over a long workday, how often the robin can visit before it's distracting, and real hand tracking with busy hands.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
