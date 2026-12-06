# 🏙️ Mini Battle 3D City

> An interactive **3D City Arcade Hub** built with **PixiJS 8**, **@pixi/3d**, **React 19**, and **TypeScript**. Orbit the living 3D city and click directly on the **School Campus**, **Race Track**, or **Ball Guys Arena** to jump straight into each game.

[![Play Live](https://img.shields.io/badge/Play-Live-brightgreen?style=for-the-badge&logo=github)](https://kaushalboii.github.io/mini-battle/)
[![School Days Direct](https://img.shields.io/badge/School%20Days-3D%20Pen%20Games-f59e0b?style=for-the-badge)](https://kaushalboii.github.io/mini-battle/?game=school-days)
[![License](https://img.shields.io/badge/license-MIT-blue.svg?style=for-the-badge)](LICENSE)

---

## 🎮 Play Live

* **3D City Hub:** [https://kaushalboii.github.io/mini-battle/](https://kaushalboii.github.io/mini-battle/)
* **School Days – The Pen Games 3D:** [https://kaushalboii.github.io/mini-battle/?game=school-days](https://kaushalboii.github.io/mini-battle/?game=school-days)
* **Mini Battle Racing 3D:** [https://kaushalboii.github.io/mini-battle/?game=racing](https://kaushalboii.github.io/mini-battle/?game=racing)
* **Ball Guys:** [https://kaushalboii.github.io/mini-battle/?game=ball-guys](https://kaushalboii.github.io/mini-battle/?game=ball-guys)

---

## 🗺️ 3D City Districts & Games

### 1. 🏫 School Campus → **School Days – The Pen Games 3D**
Click the weathered brick schoolhouse (featuring an open cutaway view directly into `school_classroom.glb`) to sit at your old wooden school desk (`Desk.005`) and play three classroom classics in **Single Player (vs AI)**, **2 Players (Same Device)**, or **Classic School Mode (3-Game Bell Cup)**:
* **✏️ Pen Fight (Game 01):** Pull-back slingshot aiming, segment-to-segment collision physics with spin torque, wooden ruler & rubber eraser obstacle levels, and 3D gravity tumble off the desk edge.
* **📒 Pen & Paper (Game 02):** Play **Dots & Boxes** (`3×3`, `4×4`, `5×5`) and **Tic-Tac-Toe** directly on a 3D spiral-bound ruled notebook while an animated 3D pen draws ink strokes across the page.
* **🎯 Pen Cap Challenge (Game 03):** Flick your 3D pen cap with arc hop, bouncing, spin, and wood friction into concentric target zones (`+100` Bullseye, `+50`, `+25`, `+10`, `+5`).
* **🔐 Pen & Cap Locker + Audio:** Unlockable BIC Cristal, HB #2 Pencil, Aero Gel, Principal Gold Nib, and Heavy Marker skins, plus synthesized Web Audio school bell, clack, scribble, and bounce SFX.

### 2. 🏁 Grand Prix Circuit → **Mini Battle Racing 3D**
Click the Kenney-powered 3D race track (with live racing GT trucks on the circuit) to launch full 3D arcade racing:
* 5 progressive tracks, 6-speed manual transmission, dynamic drift marks, nitro boost, jump bumps, and local PeerJS multiplayer mesh.

### 3. 🟢 Ball Guys Toy Dome → **Ball Guys**
Click the hazard-rimmed jar and mechanical claw pavilion to play the soft-body physics merge puzzle with 11 evolution tiers and tactical abilities.

---

## 📁 Project Structure

```text
public/
└── models/
    └── school_classroom.glb        # 3D classroom model used in City Hub & School Days

src/
├── launcher/                       # 3D Interactive City Hub
│   ├── components/
│   │   └── ArcadeHub.tsx           # City canvas controller, landmark pins & quick-jump dock
│   ├── engine/
│   │   ├── CityHub3D.ts            # 3D city scene, classroom/track integration & raycasting
│   │   └── CityTextures.ts         # Procedural PBR canvas textures for city buildings & props
│   └── styles/
│       └── arcade-hub.css          # City overlay, floating landmark pin & dock styling
├── school-days/                    # School Days – The Pen Games 3D
│   ├── components/
│   │   └── SchoolDaysGame.tsx      # School Days menu, Pen Locker & in-game HUD
│   ├── engine/
│   │   ├── ClassroomScene.ts       # school_classroom.glb loader, lighting & camera presets
│   │   ├── PenModels.ts            # Multi-part 3D pens, pencils, caps & target zones
│   │   ├── ProceduralGeo.ts        # Shared @pixi/3d geometry builders (box, cylinder, sphere, roof)
│   │   ├── SchoolAudio.ts          # Web Audio SFX synthesizer
│   │   └── SchoolProgress.ts       # LocalStorage Stars & unlock persistence
│   ├── games/
│   │   ├── PenFightEngine.ts       # Rigid-body pen collision & desk fall physics
│   │   ├── PenPaperEngine.ts       # 3D spiral notebook, Dots & Boxes & Tic-Tac-Toe
│   │   └── PenCapEngine.ts         # Pen cap flicking, bouncing & bullseye scoring
│   ├── styles/
│   │   └── school-days.css
│   └── types.ts
├── racing/                         # Mini Battle Racing 3D
│   ├── components/
│   ├── engine/
│   ├── multiplayer/
│   ├── styles/
│   └── utils/
├── ball-guys/                      # Ball Guys Physics Merge
│   ├── components/
│   ├── engine/
│   └── styles/
├── main.tsx                        # React entry point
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
