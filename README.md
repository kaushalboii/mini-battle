# 🏙️ Mini Battle 3D City

> An interactive **3D City & Multi-Game Arcade Portal** built with **PixiJS 8**, **@pixi/3d**, **React 19**, **TypeScript**, and **MiniBattle Net** P2P WebRTC multiplayer. Orbit the living 3D city and click directly on any of the **12 playable districts**—or switch to the **Arcade Portal Grid**—to launch straight into any game.

[![Play Live](https://img.shields.io/badge/Play-Live-brightgreen?style=for-the-badge&logo=github)](https://kaushalboii.github.io/mini-battle/)
[![School Days](https://img.shields.io/badge/School%20Days-Pen%20Games%203D-f59e0b?style=for-the-badge)](https://kaushalboii.github.io/mini-battle/?game=school-days)
[![Last Light](https://img.shields.io/badge/Last%20Light-Lighthouse%203D-fde047?style=for-the-badge)](https://kaushalboii.github.io/mini-battle/?game=last-light)
[![License](https://img.shields.io/badge/license-MIT-blue.svg?style=for-the-badge)](LICENSE)

---

![Mini Battle 3D City District Map](docs/images/city-hub-map.svg)

---

## 🎮 Play Live on GitHub Pages

| District | Game | Direct Link |
| --- | --- | --- |
| 🏙️ **Full 3D City** | Interactive 3D City Hub | [https://kaushalboii.github.io/mini-battle/](https://kaushalboii.github.io/mini-battle/) |
| 🏫 **NW School Campus** | **School Days – The Pen Games 3D** | [https://kaushalboii.github.io/mini-battle/?game=school-days](https://kaushalboii.github.io/mini-battle/?game=school-days) |
| 🏁 **SE Grand Prix Circuit** | **Mini Battle Racing 3D** | [https://kaushalboii.github.io/mini-battle/?game=racing](https://kaushalboii.github.io/mini-battle/?game=racing) |
| 🟢 **SW Toy Dome** | **Ball Guys** | [https://kaushalboii.github.io/mini-battle/?game=ball-guys](https://kaushalboii.github.io/mini-battle/?game=ball-guys) |
| 🗼 **West Harbor Island** | **Last Light 3D** | [https://kaushalboii.github.io/mini-battle/?game=last-light](https://kaushalboii.github.io/mini-battle/?game=last-light) |
| 🐦 **East Pipe Park** | **Clumsy Bird** | [https://kaushalboii.github.io/mini-battle/?game=clumsy-bird](https://kaushalboii.github.io/mini-battle/?game=clumsy-bird) |
| 🏀 **West Schoolyard Court** | **City Hoops 3D** | [https://kaushalboii.github.io/mini-battle/?game=hoops](https://kaushalboii.github.io/mini-battle/?game=hoops) |
| 🐍 **East Neon Plaza** | **Neon Serpent Arena** | [https://kaushalboii.github.io/mini-battle/?game=neon-snake](https://kaushalboii.github.io/mini-battle/?game=neon-snake) |
| 🧱 **West Harbor Arcade** | **Skyline Brick Blitz** | [https://kaushalboii.github.io/mini-battle/?game=brick-blitz](https://kaushalboii.github.io/mini-battle/?game=brick-blitz) |
| 🚀 **NE Space Launchpad** | **Astro Sky Blaster** | [https://kaushalboii.github.io/mini-battle/?game=astro-blaster](https://kaushalboii.github.io/mini-battle/?game=astro-blaster) |
| 🧩 **NW Puzzle Plaza** | **Tower 2048** | [https://kaushalboii.github.io/mini-battle/?game=city-2048](https://kaushalboii.github.io/mini-battle/?game=city-2048) |
| 🚦 **SW Harbor Crossing** | **City Traffic Dash** | [https://kaushalboii.github.io/mini-battle/?game=traffic-dash](https://kaushalboii.github.io/mini-battle/?game=traffic-dash) |
| 🔨 **SE Paddock Carnival** | **Cyber Bot Smash** | [https://kaushalboii.github.io/mini-battle/?game=cyber-whack](https://kaushalboii.github.io/mini-battle/?game=cyber-whack) |

---

## 🏫 1. School Days – The Pen Games 3D (`school_classroom.glb`)

![School Days 3D Mini-Games](docs/images/school-days-banner.svg)

Click the weathered red-brick **School Campus** (featuring an open cutaway roof revealing `public/models/school_classroom.glb` inside the 3D city) to sit at your old wooden school desk (`Desk.005`) and play:

* **✏️ Game 01 — Pen Fight:**
  * Drag-back slingshot aiming with a live 3D aim arrow and power meter.
  * Segment-to-segment rigid-body collision physics with spin torque (`omegaY`), wood-desk friction, 4 obstacle levels (wooden rulers & rubber erasers), and 3D gravity tumble off the desk edge.
* **📒 Game 02 — Pen & Paper (Dots & Boxes + Tic-Tac-Toe):**
  * Played directly on a 3D spiral-bound ruled notebook resting on the desk.
  * **Dots & Boxes** (`3×3`, `4×4`, `5×5` dot grids with extra turns on claimed boxes) & **Tic-Tac-Toe** (`3×3` with tactical AI).
  * An animated 3D pen glides across the paper drawing ink strokes in real time.
* **🎯 Game 03 — Pen Cap Challenge:**
  * Pull-back flick physics with parabolic arc hop, desk bounces, spin, wood friction, and concentric target rings (`+100` Bullseye, `+50`, `+25`, `+10`, `+5`, or `0` if off-desk).
* **🏆 Modes, Locker & Sound:**
  * **Single Player (vs AI)**, **2 Players (Same Device)**, and **Classic School Mode (3-Game Bell Cup)**.
  * Unlockable pen & cap skins (BIC Cristal, HB #2 Cedar Pencil, Aero Gel, Principal Gold Nib, Chisel Marker) and synthesized Web Audio classroom SFX.

---

## 🗺️ 2. Racing, Ball Guys & Last Light 3D

![Other Playable Districts](docs/images/arcade-districts.svg)

* **🏁 Mini Battle Racing 3D:** Built with Kenney Starter Kit Racing `.glb` assets, featuring 5 circuits, 6-speed manual transmission, dynamic drift marks, nitro boost, jump bumps, and local PeerJS mesh multiplayer.
* **🟢 Ball Guys:** Soft-body jiggle physics merge puzzle with living cartoon-eyed spheres, 11 evolution tiers, and tactical Q/W/E/R abilities.
* **🗼 Last Light 3D:** Defend a storm-swept 3D lighthouse island across 3 escalating nights using real `.glb` sea beasts (`shadow_eel`, `gloom_eel`, `skitter`, `ember_moth`, `mossback`, `gloom_ray`, `abyssal_maw`, `lantern_angler`, `kraken_tentacle`, `kraken_head`). Aim the golden beam cone, hold Click to burn monsters, manage lamp oil, salvage upgrade barrels, and press **Space** to toggle **Underwater Cutaway View**.

---

## 📁 Organized Project Architecture

```text
public/
├── favicon.svg                         # Custom 3D City & Lighthouse favicon
└── models/
    ├── school_classroom.glb            # 3D Classroom model (City Hub & School Days)
    └── last-light/                     # 10 sea creature & Kraken GLB models
        ├── abyssal_maw.glb
        ├── ember_moth.glb
        ├── gloom_eel.glb
        ├── gloom_ray.glb
        ├── kraken_head.glb
        ├── kraken_tentacle.glb
        ├── lantern_angler.glb
        ├── mossback.glb
        ├── shadow_eel.glb
        └── skitter.glb

docs/
└── images/                             # README district maps & game banners
    ├── city-hub-map.svg
    ├── school-days-banner.svg
    └── arcade-districts.svg

src/
├── launcher/                           # 3D Interactive City Hub
│   ├── components/
│   │   └── ArcadeHub.tsx               # City canvas controller, landmark pins & quick dock
│   ├── engine/
│   │   ├── CityHub3D.ts                # 4-quadrant 3D city, harbor island & exact circuit paths
│   │   └── CityTextures.ts             # Procedural PBR canvas textures & 3D signboards
│   └── styles/
│       └── arcade-hub.css
├── school-days/                        # School Days – The Pen Games 3D
│   ├── components/
│   │   └── SchoolDaysGame.tsx
│   ├── engine/
│   │   ├── ClassroomScene.ts
│   │   ├── PenModels.ts
│   │   ├── ProceduralGeo.ts
│   │   ├── SchoolAudio.ts
│   │   └── SchoolProgress.ts
│   ├── games/
│   │   ├── PenFightEngine.ts
│   │   ├── PenPaperEngine.ts
│   │   └── PenCapEngine.ts
│   ├── styles/
│   │   └── school-days.css
│   └── types.ts
├── last-light/                         # Last Light 3D Lighthouse Defense
│   ├── components/
│   │   └── LastLightGame.tsx
│   ├── engine/
│   │   ├── LastLightAudio.ts
│   │   └── LastLightEngine.ts
│   ├── styles/
│   │   └── last-light.css
│   └── types.ts
├── racing/                             # Mini Battle Racing 3D
│   ├── components/
│   ├── engine/
│   ├── multiplayer/
│   ├── styles/
│   └── utils/
├── ball-guys/                          # Ball Guys Merge Puzzle
│   ├── components/
│   ├── engine/
│   └── styles/
├── main.tsx
└── vite-env.d.ts
```

---

## ⚡ Local Development

```bash
# Install dependencies
npm install

# Start local dev server
npm run dev

# Type-check & build production bundle into /dist
npm run build

# Preview production build locally
npm run preview
```
