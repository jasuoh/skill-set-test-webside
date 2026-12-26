# skill-set-test-webside

Live: https://jasuoh.github.io/skill-set-test-webside/

ATELIER KRON, a dummy website for a fictional light-sculpture studio, and the design skill it was built from.

| Path | What it is |
|---|---|
| `skills/visual-editorial-web/SKILL.md` | The design skill: colour, type, space, motion, bans, review |
| `skills/visual-editorial-web/scripts/check.mjs` | Checks the mechanical rules of the skill |
| `index.html`, `assets/` | The website. No build step, no dependencies |
| `commission.html` | Choose a piece, see it to scale in your room, send a request |
| `desk.html` | The studio's side: list, search and move commissions through their stages |
| `assets/api.js` | Mock backend, see below |
| `render/` | How the pictures were made. Not needed to run the site |

## View it

```bash
node render/serve.mjs
```

Then open http://127.0.0.1:4173. Opening `index.html` directly also works, but browsers block scripts from loading local files, so the lighting falls back to still images.

Every push to `main` puts the site online through `.github/workflows/pages.yml`.

## Mock backend

`assets/api.js` answers like a small REST API but runs in the browser. Data is kept in `localStorage`, answers take 140 to 400 ms, and invalid requests get a 422 with one message per field. Nothing is sent anywhere, and all names are made up.

| Request | Does |
|---|---|
| `GET /pieces` | The seven pieces with size, materials and weeks to make |
| `GET /commissions` | All commissions, newest first |
| `POST /commissions` | Validates and stores a request |
| `PATCH /commissions/K-1046` | Moves a commission to another stage |
| `DELETE /commissions` | Restores the sample data |

To use a real server, replace the body of `request()` with a `fetch` call that returns the same `{ ok, status, data }`.

## Check it against the skill

```bash
node skills/visual-editorial-web/scripts/check.mjs
node skills/visual-editorial-web/scripts/check.mjs commission.html assets/site.css assets/app.css assets/commission.js
node skills/visual-editorial-web/scripts/check.mjs desk.html assets/site.css assets/app.css assets/desk.js
```

## Make the pictures again

Each sculpture is path-traced once per light source in Blender Cycles. The browser adds those renders together, which is how the hour, the lamps and the material can change live.

```bash
pip install bpy==4.5.18 OpenEXR pillow
cd render
python scenes.py exr .8 12 walk
python scenes.py exr 1 18 hero hero_tall saeule falte mond halm tor lot bronze_kelch glass_kelch kelch_detail saeule_detail halm_detail
python grade.py exr ../assets/plates
node stills.mjs
```

`bpy` 4.5 needs Python 3.11. `stills.mjs` needs Playwright. A full set takes more than an hour on four cores. A stopped run continues where it left off.

## Licences

Red Rose and Commissioner are under the SIL Open Font License, included in `assets/fonts`.
