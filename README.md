# skill-set-test-webside

ATELIER KRON, a dummy website for a fictional light-sculpture studio, and the design skill it was built from.

| Path | What it is |
|---|---|
| `skills/visual-editorial-web/SKILL.md` | The design skill: colour, type, space, motion, bans, review |
| `skills/visual-editorial-web/scripts/check.mjs` | Checks the mechanical rules of the skill |
| `index.html`, `assets/` | The website. No build step, no dependencies |
| `render/` | How the pictures were made. Not needed to run the site |

## View it

```bash
node render/serve.mjs
```

Then open http://127.0.0.1:4173. Opening `index.html` directly also works, but browsers block scripts from loading local files, so the lighting falls back to still images.

## Check it against the skill

```bash
node skills/visual-editorial-web/scripts/check.mjs
```

## Make the pictures again

Each sculpture is path-traced once per light source in Blender Cycles. The browser adds those renders together, which is how the hour, the lamps and the material can change live.

```bash
pip install bpy==4.5.18 OpenEXR pillow
cd render
python scenes.py exr .75 16
python grade.py exr ../assets/plates
node stills.mjs
```

`bpy` 4.5 needs Python 3.11. `stills.mjs` needs Playwright. A full set takes about half an hour on four cores.

## Licences

Red Rose and Commissioner are under the SIL Open Font License, included in `assets/fonts`.
