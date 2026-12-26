---
name: visual-editorial-web
description: Use when designing, building, extending or reviewing a picture-led website for a studio, gallery, maker, architect or object brand, where images carry the page and text is minimal. Also use when such a page looks like a template, or when adding a section, colour, typeface or animation to one.
---

# Visual editorial web

**The page is lit, not decorated.** Colour, depth and movement come from the pictures. The interface is plain paper and type around them. If an effect would still make sense with the pictures removed, delete it.

Token values below are for ATELIER KRON. For another brand, replace the values in the first two tables and keep every rule.

## 1. Work in this order

1. **Pictures.** Settle what each one shows, its crop and its light before any CSS.
2. **One signature.** Write one sentence naming the single memorable interaction. Everything else stays quiet.
3. **Type and space** in greyscale. The page has to hold up here.
4. **Colour**, taken from the pictures.
5. **Phone.** Recompose it, do not shrink it. A picture that dies in a portrait crop gets its own portrait version.
6. **Motion**, last.
7. **Check**: `node skills/visual-editorial-web/scripts/check.mjs`, then screenshots at 390, 768 and 1440 px, plus 1024 by 768 and one nearly square window. Type over a picture breaks between breakpoints first.

Budget: at least 90% of the first screen of every picture section is picture. At most 120 visible words on the page, not counting captions, controls and footer.

## 2. Colour

| Token | Value | Use |
|---|---|---|
| `--chalk` | `#DDE3E0` | Light ground. Cold plaster, never cream |
| `--plaster` | `#C9D3CF` | Surface on chalk: control tracks, picture slots before load |
| `--ink` | `#12211E` | Text on light |
| `--ink-soft` | `#40534E` | Captions on light |
| `--patina` | `#12302B` | Dark ground |
| `--patina-lift` | `#1E433C` | Surface on patina |
| `--mist` | `#D3E0DB` | Text on patina and on dark pictures |
| `--mist-soft` | `#9DB5AD` | Captions on patina |
| `--bronze` | `#74451B` | Primary accent, on light grounds only: active control, link hover |
| `--filament` | `#F3B45F` | Secondary accent, on patina and pictures only: lit state, focus |

- **Contrast:** text 4.5:1, display type and control edges 3:1. Over a picture, measure against the brightest pixels behind the text, not the average.
- **Accents mean something.** An accent marks lit, active or focused. It covers under 2% of any screen and never fills a section.
- **Balance:** alternate dark and light grounds and never put two dark sections together. One ground per section, edge to edge.
- **No gradients in CSS.** A gradient is light falling on a surface, so it belongs in a picture.

## 3. Typography

| Role | Face | Size | Weight | Tracking | Line height |
|---|---|---|---|---|---|
| Display | Red Rose | `clamp(3.25rem, 7.4vw, 7.5rem)` | 300 | `-0.035em` | 0.94 |
| Title | Red Rose | `clamp(2.25rem, 4.6vw, 4.5rem)` | 300 | `-0.025em` | 1.02 |
| Name | Red Rose | `clamp(1.375rem, 1.7vw, 1.75rem)` | 400 | `-0.01em` | 1.15 |
| Text | Commissioner, `FLAR` 100 | `clamp(1rem, 0.96rem + 0.2vw, 1.125rem)` | 400 | `0` | 1.5 |
| Small | Commissioner, `FLAR` 100 | `0.9375rem` | 400 | `0.005em` | 1.4 |

- Red Rose is wide with thin flared strokes. It works light and large, so never set it below 1.375rem or above weight 400.
- The Commissioner flare axis stays at 100. It ties the text face to the display face.
- **Figures:** `font-variant-numeric: tabular-nums` on the body. Red Rose has no tabular figures, so any number that changes in Red Rose goes in fixed-width cells, one per digit.
- Sentence case everywhere. `text-wrap: balance` on display and title. Text measure 34ch to 62ch.
- Self-host fonts, latin subset, `font-display: swap`, licence file beside them.

## 4. Space

- **Grid:** 12 columns, gutter `clamp(1rem, 1.7vw, 1.75rem)`, page margin `clamp(1.25rem, 3.4vw, 3.5rem)`. Four columns under 760px.
- **Steps:** `--s1 .5rem`, `--s2 1rem`, `--s3 1.75rem`, `--s4 3rem`, `--s5 clamp(4.5rem, 9vw, 9rem)`, `--s6 clamp(7rem, 15vw, 15rem)`. No values in between.
- **Asymmetry:** pictures in one row take unequal spans, close to 7:3 or 5:4 and never equal. Offset the smaller one downward by `--s5` or `--s6`.
- **Bleed:** at least one picture in every gallery runs off a page edge. Alternate the edge.
- **Ratios:** lock every picture with `aspect-ratio` from its real size, `object-fit: cover`. A gallery uses at least three different ratios.
- **Empty space** is a column or more, on one side. Never spread it evenly around a centred block.
- Caption sits `--s2` under its picture, left edge to left edge. More space above a heading than below it.
- **Corners** are square on pictures and sections. Only a control you can press or drag may be round.

## 5. Motion

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(.23, 1, .32, 1)` | Response to a person |
| `--ease-move` | `cubic-bezier(.77, 0, .175, 1)` | Something travelling across the screen |
| `--t-press` | `140ms` | Press, `scale(.97)` |
| `--t-ui` | `240ms` | Hover, tab, toggle |
| `--t-light` | `900ms` | A lamp coming on, light changing |

- **Light behaves like light.** It fades in brightness, warms as it dims, and never slides or bounces.
- **One authored moment** on load, under 3 seconds, starting from a finished picture. It never delays the headline.
- **Hover** changes the light in a picture. Hover never lifts, scales or tilts it.
- **Scroll** stays native. Sections do not fade or slide in.
- Pointer-driven values are eased toward their target, never locked to the cursor.
- **`prefers-reduced-motion: reduce`:** no load moment, every change lands at once, all controls and states still work.
- Canvas: one on screen at a time, pixel ratio capped at 2, draws only when a value changes, stops off screen. A real image sits beneath it and is the fallback.

**Scroll film.** At most one per site, and only when moving through the space tells something a still cannot. The frames follow the scroll position and never take over the scrollbar. Come to rest on a whole frame, load coarse frames first, and show one still when reduced motion is on.

## 6. Pictures and captions

- One picture, one object, one main light. The surroundings give scale: a doorway, a floor line, a window.
- Every picture has `alt` text saying what the object is, what it is made of and how it is lit.
- Captions state facts: name, material, size. No adjectives.
- A picture that can be switched carries a real `<button aria-pressed>` with a visible text label, and it works by touch and keyboard.
- Placeholders are finished pictures or empty `--plaster` slots at the right ratio. Never a grey box with a label.
- Say plainly when images are rendered or a brand is fictional.

**Working pages** (forms, lists, a back office) use the same type and tokens with the volume turned down: one display-size heading, rules instead of cards, one filled button per view, state shown by a word plus a mark and never by colour alone. Errors say what to do next and sit beside the field.

## 7. Banned

| Never | Instead |
|---|---|
| Three or more equal cards with icon, heading, text | Pictures at unequal spans |
| Purple, violet or blue gradients, glow blobs, mesh backgrounds | Light inside a picture |
| Cream ground, serif display and terracotta accent | The colour tokens above |
| Near-black ground with one neon accent | `--patina` with `--mist` |
| `box-shadow`, `text-shadow`, `backdrop-filter` | A change of ground |
| Small label above a heading, uppercase tracked labels | The heading alone |
| Numbered sections (01, 02, 03) | Names |
| One word in italic or accent colour in a headline | One weight, one colour |
| Arrows added to links, middle dots between facts | Plain words, separate lines |
| Fade-up on every section, smooth-scroll hijacking, custom cursor | Native scroll |
| Hero statistics, logo rows, testimonials | A picture |
| Stock photos, invented clients, awards or figures | Rendered or commissioned work, labelled |
| "Elevate", "crafted", "timeless", "where X meets Y" | What the thing is |

## 8. Accessibility floor

- Landmarks: one `header`, `nav`, `main`, `footer`. One `h1`. Skip link first.
- Focus: `2px` outline, `3px` offset, `--ink` on light and `--filament` on dark or pictures. Never removed.
- Touch targets at least 44 by 44px. Native `button`, `input type="range"`, `input type="radio"` before ARIA.
- A slider announces words, not a raw number (`aria-valuetext`).
- Everything is readable and usable without WebGL, and readable without JavaScript.

## 9. Review before finishing

Answer each with a screenshot. If the answer is no, fix it first.

1. Cover the logo. Could this still only be this brand?
2. At thumbnail size, is there one obvious first thing to look at in every screen?
3. Does every colour, size, gap and duration come from a token?
4. Is there one signature, and is everything else quiet?
5. What can be removed? Remove it.

## 10. Outside sources

The rules above win over any of these. Read a source before installing it, and restyle anything borrowed to the tokens.

| Need | Look at |
|---|---|
| Motion judgement and easing | Emil Kowalski skills |
| Critique and banned patterns | Impeccable or Taste Skill. One of them, since their rules conflict |
| Sliding tabs and small state changes | Transitions.dev. Its licence forbids republishing the collection |
| Open-licence typefaces | Use & Modify, Fontsource |
| Hero structure | Supahero, MotionSites |
| React components, only in a React project | Animate UI, 21st.dev, Be UI, Originkit, Forge UI, Bencho, Uiverse |
| Real 3D the visitor turns | React Three Fiber |
| Looking at the result | Playwright MCP, or Playwright directly |
| An existing design file | Figma MCP |

Conflicts with this skill, so do not use here: ShaderGradient and other animated gradients, liquid glass and liquid logo effects, spotlight cards, playful letter animation.
