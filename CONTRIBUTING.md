# Making a theme

A theme is a folder, `themes/<name>/`, with two files:

- `theme.json`: the colors and, if you like, a spinner, a backdrop, a font and CSS
- `CHANGELOG.md`: a `## <version>` line per version, with what changed under it

Nothing else goes in the folder. You need [Node 22](https://nodejs.org) to run the checks. Themes hold data only:
no scripts, and nothing loaded from the internet.

Submissions are MIT licensed, like the rest of this repo.

## Asking Claude

In a checkout of this repo, open Claude Code and describe the look:

> Read CONTRIBUTING.md and make a theme called harbor-fog: a foggy harbor at dawn, muted blue-greys with a rust
> accent, night version in deep navy. Use the paper-garden backdrop by day and deep-water by night. Run the check and fix what it reports.

Then look at the colors yourself; the check knows about contrast, not taste.

## By hand

1. Make `themes/harbor-fog/`. The name is lower-case letters, digits, `-` and `_`, up to 64.
2. Write `theme.json`:

```json
{
  "name": "harbor-fog",
  "title": "Harbor Fog",
  "version": "1.0.0",
  "description": "A foggy harbor at dawn, rust on blue-grey.",
  "author": "Your name",
  "repository": "https://github.com/you/your-repo",
  "tags": ["calm", "blue"],
  "light": {
    "surface": "#eef2f4",
    "text": "#1d2a33",
    "accent": "#a4472a",
    "success": "#2f7d55",
    "warning": "#9a6a00",
    "danger": "#b3261e"
  },
  "dark": {
    "surface": "#101b26",
    "text": "#dbe6ee",
    "accent": "#e8875f",
    "overrides": { "--bg-000": "#152433" }
  },
  "spinner": {
    "viewBox": "0 0 100 100",
    "animation": "spin",
    "paths": [{ "d": "M50 8 L60 40 L92 50 L60 60 L50 92 L40 60 L8 50 L40 40 Z" }]
  },
  "backdrop": { "scene": "deep-water", "lightScene": "paper-garden", "darkScene": "deep-water" },
  "chatFont": "Georgia, serif",
  "customCss": "::selection{background:hsl(var(--accent-brand) / .3)!important}"
}
```

3. Write `CHANGELOG.md`:

```markdown
## 1.0.0

First version.
```

4. Run `node scripts/check.js harbor-fog` and fix what it prints.

## Fields

| Field | | What it is |
|---|---|---|
| `name` | required | The folder's name |
| `title` | required | The name people see |
| `version` | required | `1.0.0`; raise it with each change and add a CHANGELOG line |
| `author` | required | You |
| `tags` | required | Words the Themes page can filter by; `[]` is fine |
| `light`, `dark` | required | Colors for each of Claude's modes (below). With `extends`, both may come from the base |
| `description` | | One line under the title |
| `repository`, `info` | | `https://` links: where the theme lives, and more about it |
| `hidden` | | `true` keeps it out of the list; useful for a base that others extend |
| `extends` | | The name of a theme to build on (below) |
| `spinner` | | Replaces Claude's loading glyph (below) |
| `backdrop` | | A scene behind the conversation (below) |
| `chatFont` | | A CSS `font-family` for messages. Only fonts installed on the reader's computer |
| `customCss` | | CSS, as a string or a list of lines |
| `messageStyle` | | How message bubbles look (below) |

## Colors

Each mode takes a few `#rrggbb` colors:

| Key | | Used for |
|---|---|---|
| `surface` | required | The page background |
| `text` | required | Main text |
| `accent` | required | Buttons, links, the spinner |
| `danger`, `success`, `warning` | | Status colors |
| `pro` | | The second accent |
| `overrides` | | Single variables to set exactly |

### What is derived

The app builds the other variables from these, using Claude's own color helper:

| Variables | From |
|---|---|
| `--bg-000`, `--bg-100` | `surface` (`--bg-100` is it, `--bg-000` is one step lighter) |
| `--bg-200` to `--bg-500` | `surface`, stepped darker |
| `--text-*`, `--border-*`, `--oncolor-*`, `--pictogram-*` | the grey ramp between `surface` and `text` |
| `--accent-*`, `--brand-*` | `accent` |
| `--accent-pro-*` | `pro` |
| `--danger-*`, `--success-*`, `--warning-*` | the color of the same name |

A color you leave out gets the helper's default. Derived text that would be hard to read is pushed toward black or
white until it reaches 4.5:1; `overrides` are applied after that, exactly as written.

### Overrides and full palettes

`overrides` takes variable names with `#rrggbb` or `H S% L%` values: `"--bg-000": "#152433"`.

A mode may instead set the variables directly, as the themes imported from claude-desktop-extra do. Give at least
`--bg-000`, `--bg-100`, `--bg-200`, `--text-000` and `--accent-brand`, and in practice the whole set: whatever you
leave out stays Claude's color. See [themes/aurora/theme.json](themes/aurora/theme.json). Don't mix the two forms in
one mode.

The catalog's preview swatches come from the colors you write, so a status color you left out shows grey there.

## Building on another theme

`"extends": "aurora"` starts from that theme in this repo (a chain of up to 8). You inherit its spinner, backdrop,
font and CSS unless you give your own. For colors:

- variables (`"light": { "--accent-brand": "200 80% 30%" }`) replace those variables and keep the rest
- a few colors (`surface`, `text`, ...) replace the whole mode
- no `light` or `dark` keeps the base's

## Message styles

```json
"messageStyle": {
  "user": { "background": "#a4472a", "color": "#ffffff", "radius": "4px" },
  "claude": { "background": "#e4ebef", "color": "#1d2a33", "border": "1px solid #c2ced6" }
}
```

It goes at the top level, or inside `light` or `dark` to differ by mode. `user` is your messages, `claude` Claude's
replies. Each takes `background`, `color`, `radius`, `border`, `shadow`, `fontStyle` and `fontWeight`, as plain CSS
values with no quotes or `url()`. `background` and `color` are `#rrggbb` and must reach 4.5:1; if you set one, the
other comes from the theme's `surface` or `text`. Give both modes a pair that fits: one top-level dark background is
hard to read in light mode and is refused.

## Spinners

```json
"spinner": { "viewBox": "0 0 100 100", "animation": "flip", "paths": [{ "d": "..." }], "paths2": [{ "d": "..." }] }
```

- `paths`: SVG path data only, one or more. Each is drawn in the accent color unless it has a `fill` (`#rrggbb`).
- `animation`: `spin`, `bounce`, `pulse`, or `flip`, which alternates `paths` and `paths2`. Leave it out for a still glyph.
- The glyph is small, about the size of a line of text, so keep the shape simple.
- No images, gradients, text or timing settings.

## Backdrops

The easy way is a built-in scene: `"backdrop": "deep-water"`, or one per mode:

```json
"backdrop": { "scene": "braille-stars", "lightScene": "paper-garden", "darkScene": "braille-stars" }
```

The names are the `SCENES` list in [scripts/check.js](scripts/check.js). Some scenes are drawn for only light or only
dark and are off in the other mode: `deep-water` is dark only, so the example above pairs it with `paper-garden`.

To draw your own, give `svg` (and optionally `lightSvg`, `darkSvg`) as a string, with `glass` for the frosted panels:

```json
"backdrop": {
  "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1600 1000\" preserveAspectRatio=\"xMidYMid slice\"><rect width=\"1600\" height=\"1000\" fill=\"#101b26\"/></svg>",
  "glass": { "blur": 14, "tint": "#101b26", "lightTint": "#eef2f4", "opacity": 0.38 }
}
```

Limits:

- Draw in a box 1000 high and 1600 wide. The app changes the width to fit the window, so keep what matters near the middle.
- One SVG used for both modes must read well behind light and dark text.
- Allowed elements are shapes, paths, text, gradients, patterns, masks, clip paths, filters, `<style>` and `<use>`.
  `<image>` takes only a `data:image/png`, `jpeg`, `gif` or `webp` URL.
- No `<script>`, `<foreignObject>`, `<a>`, `on...` attributes, or links to anything outside the file.
- Animate with CSS in `<style>`, not `<animate>`, so it stops when animations are off. Slow movement; it sits behind
  text people are reading.
- A `<style>` is held to the backdrop, so it is strict: write the tag bare (`<style>`), with no quotes, backslashes,
  comments, `<` or `&` inside. The only at-rules are `@keyframes name` and `@media (prefers-reduced-motion: reduce)`,
  and no selector may start with `~`, `+` or `|`. No `<!-- -->` comments anywhere in the SVG.
- `id`s are shared with the whole page, so prefix yours (`harbor-sky`).
- `glass.blur` is 0 to 24 pixels, `glass.opacity` 0.08 to 0.88.

## Custom CSS

- No `@import`, no remote `url()` or addresses. `data:` URLs are fine.
- Claude's class names change between releases. Stick to the variables and `[data-...]` attributes where you can.
- Put any animation inside `@media (prefers-reduced-motion: no-preference)`.
- It must not hide or disguise any part of the app, permission prompts above all. A submission that does is refused.
- People who add your repo are asked to approve your CSS, and again when it changes.

## Checks

Every pull request runs these; run them yourself first:

    node scripts/check.js harbor-fog    # or no name, for every theme
    node tests/check.test.js
    node tests/build.test.js

`check.js` tests three things:

- **Format:** the fields above, their types, both modes present, a CHANGELOG line for the version.
- **Contrast:** main and secondary text (`text`, `--text-000` to `--text-300`) reach 4.5:1 (WCAG AA) on `surface` and
  `--bg-000` to `--bg-200`. Muted text (`--text-400`, `--text-500`) is not checked.
- **No scripts or remote content.**

`tests/build.test.js` expects the number of themes in this repo, so raise the number in it when you add one.

## Sending it in

1. Fork the repo and make a branch.
2. Add your folder and run the checks.
3. Take two screenshots, light and dark. To see your theme in the app before it is merged, publish your branch as a
   repo of your own (next section) and add it on the Sources page.
4. Open a pull request with both screenshots and tick the template's boxes, the MIT one included.

If you borrow a palette or a drawing, its licence must allow this, and it goes in `NOTICE`.

## Your own theme repo

People can add any public GitHub repo with an `index.json` at its root, on the Themes page under Sources.

1. Start from a copy of this repo. Delete the themes that are not yours, `pins.json`, `tests/` and `.github/`.
2. Choose where the zip will live, for example a GitHub release, and build:

       node scripts/build.js https://github.com/you/your-repo/releases/download/v1

3. Upload `dist/claude-<hash>.zip` there (the file name says `claude` for every repo).
4. Copy `dist/index.json` to the root of the repo, commit and push.

The index pins the zip by its SHA-256, so build again and repeat steps 3 and 4 after every change. People then see
"Update". The zip may be 20 MB at most, and its address must start with `https://`.

Your themes appear under the source's own name, so a theme of yours and one of ours can share a name. A plain name
in `extends` looks in your repo first, then in ours. `check.js` looks only in the repo it runs in, so a theme that
extends one of ours fails it there.
