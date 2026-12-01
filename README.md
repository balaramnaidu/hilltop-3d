# Hilltop District website

Static site. No server-side code.

## View it
Double-click `index.html`, or for a local server run `npm run serve` and open http://localhost:5173.

## Deploy
Upload `index.html`, `styles.css`, `dist/` and `assets/` to any static host (Netlify, Vercel, Cloudflare Pages, S3).

## Edit
- Text: `index.html`
- Look and layout: `styles.css`
- 3D model (terrain, creek, streets, buildings, camera): `src/scene.js`
- Scroll choreography, plan views, form: `src/main.js`

After changing anything in `src/`, run `npm install` once and then `npm run build`.

## Swapping in your own media
Replace files in `assets/img` and `assets/video` keeping the same names, or change the paths in `index.html`.
`hero.mp4` is the full-screen film; `aerial.webp` is its poster frame.
`hero.mp4` also opens the page: the drone film plays under the headline and dissolves into the live 3D model on scroll (`hero-720.mp4` is the lighter copy served to phones). If you replace `hero.mp4`, re-make the phone copy with
`ffmpeg -i assets/video/hero.mp4 -vf scale=1280:-2 -c:v libx264 -crf 26 -movflags +faststart -an assets/video/hero-720.mp4`.

## Master plan extras
- **Day / Night switch** (`src/scene.js`): lit windows are drawn in the building shader; street lights, the Main Street and paseo string lights, the creek path lights and freeway headlights are glow sprites. Their routes are polylines in plan points (`ROADS`, `FESTOON`, `CREEK`).
- **Guided tour** (`src/main.js`, `TOUR`): each stop is a camera view plus a caption. Edit the wording or camera numbers there; `DWELL` sets the seconds per stop.

## Before going live
- The deck request form opens the visitor's email app. Connect it to a form service or CRM for real lead capture.
- Have counsel review the investor section and disclaimers.
- Confirm every figure against the current entitlement documents.

## The 3D master plan model
- Building footprints, land uses and tree positions were extracted from `261022_HillTop Draft Master Plan with Exception.pdf` (the preferred master plan) into `src/plan-data.js`. The ground images (today's aerial and the plan drawing) are embedded in `src/tex.js`.
- Building heights are illustrative: the plan sheet gives footprints and uses, not heights. Adjust the `floor` values and per-use rules in `src/scene.js`.
- The textured building studies in the Buildings section are in `assets/models/*.glb`. `npm run build` packs them into `dist/models.js`.
