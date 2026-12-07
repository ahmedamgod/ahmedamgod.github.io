# Safety Hero (بطل السلامة) — notes for Claude

HSE learning game for Ahmed, live at https://ahmedamgod.github.io/safety-game/ (PWA, works offline, Arabic RTL, Egyptian dialect).
Plain HTML/CSS/JS, no build, no libraries. All graphics are inline SVG drawn in code.

| File | What |
|---|---|
| `index.html` | Shell: splash, 3 screens (`#home`, `#play`, `#result`), bottom sheet, toast, confetti canvas. Bump `?v=N` on css/js when changing them (and in `sw.js` SHELL + CACHE name). |
| `art.js` | Drawings: `W()` small worker, two hazard-hunt scenes (`SCENES.site`, `SCENES.wh`, each with `hazards` = tap circles + tips), PPE character `BODY` + overlays `OV`, fire objects/flames/extinguishers, ISO-7010-style safety signs, level icons. |
| `game.js` | Content (`LEVELS`, `PPE_TASKS`, `FIRES`, `TF`, `TIPS`, `RANKS`), state in localStorage `safetyhero_v1`, WebAudio sfx, and the 5 modes: `hunt`, `ppe`, `fire`, `signs`, `tf`. Each mode calls `api.end(score0to1, learnList)`; stars: ≥90% 3, ≥70% 2, ≥50% 1. A level unlocks when the previous has ≥1 star. |
| `sw.js` | Network-first service worker. |

To add a level: push to `LEVELS` (type = one of the modes) and add content. To add a hazard: draw it in the scene and add a `{id,x,y,r,t,tip}` entry (scene viewBox 400x600; keep circles from overlapping).
