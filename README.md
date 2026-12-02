# Hide & Seek – Couple Edition 🙈🔍

A real-time, 2-player, 3D hide-and-seek game for phones and desktops. Two people on separate devices, anywhere in the world, join the same private room and play. The game runs on an **authoritative Node.js server**: it owns the timers, roles, scores and the "found" decision. The browsers only send inputs.

## Play it in 2 minutes (put it online)

To play from two different places, the server has to run somewhere both phones can reach. Pick one of these options:

### Option A: Render.com (free, no credit card)
1. Put this folder in a GitHub repository (upload the files on github.com, or `git push`).
2. On [render.com](https://render.com), choose **New → Blueprint** and select the repo. The included `render.yaml` sets everything up.
   If you'd rather do it by hand, choose **New → Web Service**, set the build command to `npm install` and the start command to `npm start`.
3. Open the `https://…onrender.com` URL on both phones.

> Free Render servers go to sleep after about 15 minutes with no visitors, so the first load can take around 30–50 seconds.

### Option B: Railway / Fly.io / any VPS
* **Railway:** New Project → Deploy from GitHub repo. It detects Node and runs `npm start`.
* **Fly.io / Docker:** a `Dockerfile` is included (`fly launch`, then `fly deploy`).
* **Any Linux box:** install Node 18+, then run `npm install --omit=dev && PORT=80 npm start`.

### Option C: run it on your laptop and share it for free
```bash
npm start                                         # http://localhost:3000
npx cloudflared tunnel --url http://localhost:3000   # prints a public https://….trycloudflare.com link
```
Send the printed link to your partner.

The server needs no database and no environment variables. `PORT` is optional and defaults to 3000.

## How to play
1. **Play** → choose a name and a character → **Create Room**.
2. Send the 6-character code, or tap **💌 Invite** to share a link that fills the code in automatically.
3. Both players tap **I'm Ready!**, and the round starts.

| | Hider 🙈 | Seeker 🔍 |
|---|---|---|
| Hiding phase (20 s) | Runs off and hides: wardrobes, under the bed, in the bathtub, the car, the shed and more (18 spots), or just behind a wall or tall furniture | Eyes closed: the screen is blacked out and the player can't move |
| Searching phase (90 s) | Can sneak between spots. A ❤️ heartbeat shows how close the seeker is | Checks spots and catches the hider by tagging them in the open |
| Win the round | Stay hidden until the timer hits 0 | Find or tag the hider |

Roles switch every round. The first player to **5** wins the championship, and both players must agree to a rematch.
Extras: interactive doors (close them to block sight), "giggle" and rustle sound hints for the seeker, emoji reactions, sprint with stamina, and jumping.

**Controls:** on a phone, use the joystick on the left; Interact, Hide, Sprint and Jump on the right; and drag anywhere to turn the camera.
On a desktop, use WASD/arrows to move, drag the mouse to look, scroll to zoom, **E** to interact, **Q** to hide, **Shift** to sprint and **Space** to jump.

## How it works
```
server/game.js   authoritative rules: rooms, phases, timers, scoring, validation, visibility
server/app.js    static file server + WebSocket endpoint (/ws) + /healthz
shared/map.js    house layout, collision & line-of-sight (used by server AND client)
public/js/       client: main.js (screens, prediction, HUD), world.js (Three.js house),
                 character.js, controls.js, net.js (reconnect + clock sync), audio.js
```
* **Anti-cheat:** the server checks every movement for speed and for passing through walls or closed doors. It also checks the reach and role for every action, and it alone decides when a hider is found. Scores and timers are never accepted from a client. A hidden hider's position is **never sent** to the seeker, and the seeker gets nothing at all while counting, so a modified client can't wall-hack.
* **Sync:** state changes are versioned full snapshots. Timers are absolute server deadlines, and each client converts them using a measured clock offset, so both screens show the same time. Positions stream at 20 Hz and are interpolated about 110 ms behind, which keeps movement smooth.
* **Disconnects:** if a player drops mid-round, the round pauses for both players. Reconnecting (even after a page refresh) resumes play after a 3-second countdown. If the player doesn't return within 60 seconds, the other player goes back to the lobby. Empty rooms and stale sessions are cleaned up automatically.
* **Performance:** the whole house is merged into a few vertex-coloured meshes (about 66 draw calls per frame). Pixel ratio is capped on phones and lowered automatically if the frame rate drops. All sounds and music are synthesised in the browser, so there are no audio files to download.

## 🖤 Also included: The Art of Falling
A two-phone interactive romance at **`/falling/`** on the same server, so the same link works and nothing extra needs deploying.

* 10 chapters with 50+ scenes. Each player sees their own perspective, and answers stay **secret on the server** until both players have answered. Then both answers are revealed together.
* **Features:** Choose for Each Other (guess your partner's answer), the Secret Inbox (letters you can send at any time), five kinds of Locked Envelopes (the golden one opens only after you've both completed the red envelope's challenge), a private Secret Mission for each player in every chapter, Virtual Date Mode (8 places), Soundtrack Mode (with synthesised music), the Memory Vault, Midnight Mode, and a dashboard of meters (Chemistry, Trust, Mystery, Playfulness, Connection).
* **Intensity:** Sweet, Flirty or Midnight. The gentler of the two players' choices is used. The game also adapts to each player: those who joke more get playful prompts, and expressive players get deeper ones. Less romantic answers are never penalised.
* **8 endings,** decided by your shared choices, and 6 rewards: a bouquet, a playlist theme, a couple title, a date invitation, a secret story, and a love letter built from your own words.
* **Syncing is automatic.** Save codes are still produced after every important stage as a backup. If the server restarts (for example, when a free Render instance goes to sleep), each phone restores the story from its last save.

## Tests
```bash
npm test          # Hide & Seek: map + 13 protocol tests · Art of Falling: 7 tests incl. 3 full playthroughs
```
`test/e2e-falling.mjs` plays the whole romance game through the real UI on two phone-sized browsers.
`test/e2e.mjs` is the browser test used during development. It drives a desktop session and a touch-phone session through the real UI using Playwright with Chrome:
`node test/e2e.mjs http://localhost:3000 ./shots round` (it needs `playwright` installed).

Tested on Chrome (desktop and Android emulation). Requires a browser with WebGL and import maps: iOS Safari 16.4+, Chrome/Edge 89+, or Firefox 108+.
