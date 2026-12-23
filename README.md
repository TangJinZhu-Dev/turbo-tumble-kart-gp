# Turbo Tumble Kart GP (霓虹漂移卡丁大奖赛)

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/TangJinZhu-Dev/turbo-tumble-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/TangJinZhu-Dev/turbo-tumble-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original pseudo-3D arcade kart racing game crafted in pure HTML5 Canvas 2D and procedural WebAudio synthesis — 100% offline, zero external libraries, zero network requests.

## Features

- **3 Distinct Circuits**:
  - **Sunset Coast GP (海滨日落赛道)** — *★☆☆ Easy*: Sweeping oceanfront bends, golden sunset skyline, palm avenues, and rolling coastal hills.
  - **Neon Metro Circuit (霓虹夜城赛道)** — *★★☆ Medium*: Cyberpunk night skyline, holographic gates, technical S-curves, steep overpass drops, and electric boost strips.
  - **Alpine Pine Peak (雪山松林赛道)** — *★★★ Hard*: Aurora twilight peaks, frosted pine valleys, tight mountain hairpins, and high-speed downhill straights.
- **8 Unique Racers on Starting Grid**: Player (`Blaze`) vs. 7 AI rivals (`Nova`, `Mochi`, `Bolt`, `Viper`, `Kuma`, `Luna`, `Frost`) with individual color liveries, racing lines, drift animation, item tactics, and subtle rubber-band balance.
- **3-Tier Drift & Mini-Turbo System**: Hold `Shift` or `Space` while steering at speed to drift through corners; build **Blue → Orange → Neon Magenta** sparks and release for explosive mini-turbo boosts!
- **6 Position-Weighted Original Items**:
  - **Turbo Juice (涡轮果汁)**: Instant flame-jet speed surge & off-road immunity.
  - **Bubble Blast (泡泡弹)**: Homing energy bubble that spins out the rival ahead.
  - **Oil Slick (油渍贴)**: Drops a shimmering rainbow oil puddle behind your kart.
  - **Bubble Shield (泡泡护盾)**: Iridescent dome blocking one incoming hit or hazard.
  - **Thunder Cloud (雷云)**: Backmarker comeback item that zaps and slows opponents ahead.
  - **Rainbow Turbo (彩虹涡轮)**: Temporary invincibility, huge top speed, and bump knockouts.
- **Procedural WebAudio Synthesizer**: Dynamic speed-tracked engine tone, drift screech, tier-charge chimes, countdown tones, item SFX, victory fanfare, and looping retro-arcade synth music.

- **Discoverable Apex Shortcuts (`shortcutRamp`, `discoverShortcut`)**: Each circuit features 2 marked inside-apex shortcut ramps (`SHORTCUT »` signposts + glowing chevron cut-throughs) granting off-road immunity, ramp hop, turbo boost, celebratory chime, and AI rival contests.
- **On-Screen Touch Controls**: Compact, translucent steering (`◀`/`▶`), `DRIFT`, and `ITEM` pads tucked into the lower HUD corners for mobile/touch play without blocking the road.

## v2 Polish Highlights

- **Visual Overhaul & Full-Bleed 1280×720 Rendering**: Wider high-contrast circuits with bold red/white & neon curbs, multi-zone roadside verges (sandy beaches, synthwave grid plazas, icy snowbanks), grounded buildings/trees with contact shadows and bases, larger outlined karts with sleeker visors & color-coded nameplates, and brighter luminous `?` item boxes.
- **Racing Depth & Feel**: Added 2 discoverable inside-apex shortcut ramps per track with AI shortcut logic, exact single-rotation (`360°`) hit spin-out recovery (`updateSpinOut`) with brief post-hit grace, dynamic boost FOV kick & speed lines, and punchier 3-tier drift sparks/flames.
- **Action-First Showcase Staging**: Updated `shots.json` to feature full-action mid-race cover (`?shot=cover`), 8-kart starting grid (`?shot=grid`), item comeback action (`?shot=items`), and checkered-flag podium finish (`?shot=finish`).

## How to Run

### Play locally (recommended)
```bash
node serve.ts
# Open http://localhost:8080 in desktop Chrome
```

Or open `game/index.html` directly in a desktop browser (use `node serve.ts` if your browser restricts ES modules on `file://`).

### Deterministic Screenshot States
- `?shot=cover&seed=1` — Hero mid-race action cover (wide circuit, 6-kart battle, item boxes, shortcut ramp, drift sparks & full HUD)
- `?shot=grid&seed=1` — 8-kart starting grid & 5-light countdown gantry
- `?shot=items&seed=1` — Item comeback showcase (Rainbow Turbo, Bubble Blast spin-out, Bubble Shield, Thunder Cloud & Oil Slick)
- `?shot=finish&seed=1` — Checkered-flag finish, confetti & championship podium standings

### Automated Verification
- Open `http://localhost:8080/?autotest=1` to run a fast deterministic full 3-lap simulation with automated assertions (`window.__autotestResult`).

## Controls

| Action | Keys |
|---|---|
| Accelerate | `↑` / `W` |
| Brake / Reverse | `↓` / `S` |
| Steer Left / Right | `←` / `→` or `A` / `D` |
| Drift & Charge Mini-Turbo | `Shift` or `Space` + Steer |
| Use Item | `E` or `Ctrl` |
| Reset to Track | `R` |
| Pause / Resume | `P` or `Esc` |
| Mute / Unmute Audio | `M` |
| Confirm Menu / Start | `Enter` or Mouse Click |
