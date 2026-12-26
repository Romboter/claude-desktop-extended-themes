// The checks every pull request runs: format, contrast, no scripts or remote content.
//
//   node scripts/check.js [theme name...]      # all of themes/ when no name is given
const fs = require("fs"), path = require("path");
const { hex, resolve } = require("./build");
const { validate, isObj } = require("./validate");

const KEYS = "name title version description author repository info tags hidden extends light dark spinner backdrop chatFont customCss messageStyle".split(" ");
const FEW = ["surface", "text", "accent", "pro", "danger", "success", "warning"];
const NEEDED = ["--bg-000", "--bg-100", "--bg-200", "--text-000", "--accent-brand"];
// The scenes the app ships (extensions/themes/scenes.js there).
const SCENES = ("honu-lagoon koi-mosaic halftone-dawn halftone-dusk plotter-tide plotter-tide-night dither-dunes dither-dunes-night " +
  "paper-garden paper-garden-kraft night-reef snow-pines braille-stars teletext-clouds vector-range departure-board blueprint " +
  "deep-water aurora ember neon-rain arch-linux cachyos ubuntu linux-mint fedora debian nixos opensuse pop-os manjaro endeavouros " +
  "kali-linux gentoo zorin-os linux-from-scratch mario playstation gameboy final-fantasy zelda warcraft dragonball " +
  "gta-i gta-ii gta-iii gta-iv gta-v gta-vi ark-hangar").split(" ");

const luminance = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
  .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const isVars = (o) => isObj(o) && Object.entries(o).every(([k, v]) => k.startsWith("--") && typeof v === "string");

// One light or dark mode as written.
function modeProblems(m) {
  if (!isObj(m)) return ["must be an object"];
  const { messageStyle, ...colorsOnly } = m; // validate() checks it
  m = colorsOnly;
  if (m.surface === undefined && m.text === undefined) return isVars(m) ? [] : ["must hold only --variables, or surface, text and accent"];
  const out = [];
  for (const k of ["surface", "text"]) if (m[k] === undefined) out.push("needs " + k);
  for (const [k, v] of Object.entries(m)) {
    if (k === "overrides") { if (!isVars(v)) out.push("overrides must hold only --variables"); }
    else if (!FEW.includes(k)) out.push("unknown key " + k);
    else if (!isHex(v)) out.push(k + " must be a #rrggbb color");
  }
  return out;
}

// A resolved mode: primary and secondary text must reach WCAG AA (4.5:1) on the page backgrounds.
// Muted text (--text-400, --text-500) is not held to it.
function contrastProblems(m) {
  const get = (v) => m[v] || m.overrides?.[v];
  const colors = (names, few) => [...names.filter(get).map((v) => [v, hex(get(v))]), ...(m[few] ? [[few, m[few]]] : [])];
  const grounds = colors(["--bg-000", "--bg-100", "--bg-200"], "surface");
  const out = [];
  for (const [fg, a] of colors(["--text-000", "--text-100", "--text-200", "--text-300"], "text")) {
    for (const [bg, b] of grounds) if (ratio(a, b) < 4.5) out.push(`${fg} on ${bg} is ${ratio(a, b).toFixed(2)}:1, needs 4.5:1`);
  }
  return out;
}

function spinnerProblems(s) {
  if (!isObj(s)) return ["spinner must be an object"];
  const paths = (p) => Array.isArray(p) && p.length > 0 && p.every((x) => isObj(x) && typeof x.d === "string" && x.d);
  const out = [];
  if (!paths(s.paths)) out.push('spinner.paths needs at least one {"d": "..."}');
  if (s.animation !== undefined && !["spin", "bounce", "pulse", "flip"].includes(s.animation)) out.push("spinner.animation must be spin, bounce, pulse or flip");
  if (s.animation === "flip" && !paths(s.paths2)) out.push('spinner.animation "flip" needs a second frame in spinner.paths2');
  for (const k of Object.keys(s)) if (!["viewBox", "animation", "paths", "paths2"].includes(k)) out.push("unknown key spinner." + k);
  return out;
}

function backdropProblems(b) {
  if (typeof b === "string") return b === "off" || SCENES.includes(b) ? [] : ["backdrop: no scene called " + b];
  if (!isObj(b)) return ["backdrop must be a scene name or an object"];
  const out = [];
  for (const [k, v] of Object.entries(b)) {
    if (["scene", "lightScene", "darkScene"].includes(k)) { if (!SCENES.includes(v)) out.push(`backdrop.${k}: no scene called ${v}`); }
    else if (["svg", "lightSvg", "darkSvg"].includes(k)) {
      if (typeof v !== "string" || !/^\s*<svg[\s>]/.test(v)) out.push(`backdrop.${k} must be an <svg> element`);
      // "Animations" off stops CSS animations only
      else if (/<(animate|animatetransform|animatemotion|set)[\s/>]/i.test(v)) out.push(`backdrop.${k}: animate with CSS in <style>, not with <animate>`);
    } else if (k !== "glass") out.push("unknown key backdrop." + k);
  }
  if (!b.scene && !b.svg && !b.lightScene && !b.darkScene) out.push("backdrop needs scene, svg, lightScene or darkScene");
  return out;
}

// dir holds themes/<name>/. -> one line per problem
function check(dir, names) {
  const root = path.join(dir, "themes");
  const load = (n) => JSON.parse(fs.readFileSync(path.join(root, n, "theme.json"), "utf8"));
  const out = [];
  for (const name of names && names.length ? names : fs.readdirSync(root).sort()) {
    const say = (...lines) => out.push(...lines.map((l) => name + ": " + l));
    try {
      const t = load(name);
      if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(name)) say("the folder name may hold lower-case letters, digits, - and _ (64 at most)");
      const files = fs.readdirSync(path.join(root, name));
      for (const f of files) if (f !== "theme.json" && f !== "CHANGELOG.md") say(f + " is not allowed: only theme.json and CHANGELOG.md");
      const refused = validate(t);
      if (refused) say("refused: " + refused);
      for (const k of Object.keys(t)) if (!KEYS.includes(k)) say("unknown key " + k);
      if (t.name !== name) say("name must be the folder's name");
      for (const k of ["title", "author"]) if (typeof t[k] !== "string" || !t[k].trim()) say(k + " is missing");
      if (!/^\d+\.\d+\.\d+$/.test(t.version)) say("version must look like 1.0.0");
      else if (!files.includes("CHANGELOG.md") || !fs.readFileSync(path.join(root, name, "CHANGELOG.md"), "utf8").split(/\r?\n/).includes("## " + t.version)) say("CHANGELOG.md needs a '## " + t.version + "' line");
      if (!Array.isArray(t.tags) || !t.tags.every((x) => typeof x === "string")) say("tags must be a list of words");
      for (const m of ["light", "dark"]) if (t[m] !== undefined) say(...modeProblems(t[m]).map((p) => m + ": " + p));
      if (t.spinner !== undefined) say(...spinnerProblems(t.spinner));
      if (t.backdrop !== undefined) say(...backdropProblems(t.backdrop));
      const full = resolve(name, load);
      for (const m of ["light", "dark"]) {
        const mode = full[m];
        if (!isObj(mode) || !Object.keys(mode).length) { say(m + " is missing"); continue; }
        if (mode.surface === undefined) say(...NEEDED.filter((v) => !mode[v]).map((v) => `${m}: needs ${v}`));
        else if (mode.accent === undefined && !mode["--accent-brand"]) say(m + ": needs accent");
        say(...contrastProblems(mode).map((p) => m + ": " + p));
      }
    } catch (e) { say(e.message); }
  }
  return out;
}

module.exports = { check, SCENES };
if (require.main === module) {
  const problems = check(path.join(__dirname, ".."), process.argv.slice(2));
  if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
  console.log("ok");
}
