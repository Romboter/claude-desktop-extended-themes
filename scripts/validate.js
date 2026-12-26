"use strict";
// What the app refuses: scripts, remote content, values that break out of their declaration.
// Copied from claude-desktop-extended/extensions/themes/store.js; copy it again when that changes.
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

const unexpanded = new WeakMap(); // the app keeps modes it has not expanded here; unused in these checks

// Validation: every string that can reach CSS or markup is checked, not only customCss.
const META = new Set(["name", "title", "description", "version", "author", "repository", "info", "changelog", "tags", "category"]);
const TAGS = new Set(("svg g defs path rect circle ellipse line polyline polygon text tspan textpath title desc lineargradient radialgradient stop " +
  "pattern mask clippath use symbol marker filter style animate animatetransform animatemotion mpath set image").split(" "));
const SAFE_HREF = /^(#|data:image\/(png|jpe?g|gif|webp)[;,])/i;

const cssEscapes = (s) => s.replace(/\\([0-9a-f]{1,6})\s?|\\(\r\n|[\n\f\r])|\\(.)/gi,
  (_, hex, nl, ch) => hex ? String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)) : nl ? "" : ch);

function cssProblem(text) {
  const s = cssEscapes(text);
  if (/@import/i.test(s)) return "@import";
  if (/url\(\s*(?!["']?\s*(data:|#))/i.test(s)) return "a remote url()";
  // image-set() and friends take a bare string. data: URLs hold their own quoted namespaces, so drop them first.
  const rest = s.replace(/url\(\s*(["'])\s*data:(?:(?!\1)[\s\S])*\1/gi, "");
  if (/["']\s*(https?:|[\\/]{2})/i.test(rest)) return "a remote address";
  return null;
}

// A <style> in an SVG applies to the whole page. css.js holds it to the backdrop by putting a selector in front
// of each rule, so only what that reliably holds is let through. Read on the text as written, as css.js reads it.
const HELD_AT = /@(?!(keyframes\s+[A-Za-z_][\w-]*|media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\))\s*\{)/;
function styleProblem(text) {
  let problem = null;
  // bare <style> with plain text inside: no tags, comments or character references for the parser to read differently
  const rest = text.replace(/<style>([^<&]*)<\/style>/g, (_, css) => {
    if (HELD_AT.test(css)) problem = "an at-rule in a style";
    else if (/["'\\]|\/\*/.test(css)) problem = "a quote, escape or comment in a style";
    // a selector that starts with a sibling combinator reaches past the backdrop
    else if ([...css.matchAll(/([^{};]*)\{/g)].some(([, sel]) => sel.split(",").some((x) => /^\s*[~+|]/.test(x)))) problem = "a selector that cannot be scoped";
    return "";
  });
  return problem || (/<\/?style|<[!?]/i.test(rest) ? "a style or comment that cannot be scoped" : null);
}

function markupProblem(text) {
  const s = text.replace(/&#(x[0-9a-f]+|\d+);?/gi, (_, n) => String.fromCodePoint(Math.min(n[0] === "x" || n[0] === "X" ? parseInt(n.slice(1), 16) : +n, 0x10ffff)))
    .replace(/\sxmlns(:\w+)?\s*=\s*(["'])http:\/\/www\.w3\.org\/[^"']*\2/gi, "");
  if (/&(?!(amp|lt|gt|quot|apos|nbsp);)[a-z]+;/i.test(s)) return "a named character reference";
  for (const [, tag] of s.matchAll(/<\/?\s*([a-z][^\s/>]*)/gi)) if (!TAGS.has(tag.toLowerCase())) return "a <" + tag + "> element";
  if (/[\s/"'`]on[a-z]+\s*=/i.test(s)) return "an event handler";
  if (/attributeName\s*=\s*["']?\s*(on|(xlink:)?href)/i.test(s)) return "an animated link or handler";
  for (const [, v] of s.matchAll(/(?:href|src)\s*=\s*["']?\s*([^"'\s>]*)/gi)) if (!SAFE_HREF.test(v)) return "a remote or script link";
  return styleProblem(text) || cssProblem(s);
}

// ---------- message styles ----------
const STYLE_KEYS = ["background", "color", "radius", "border", "shadow", "fontStyle", "fontWeight"];
const SIDES = ["user", "claude"];

// Each string is one CSS value in css.js: no way out of the declaration, no quotes, nothing that loads anything.
function styleShapeProblem(style) {
  if (!isObj(style)) return "messageStyle is not an object";
  for (const [who, s] of Object.entries(style)) {
    if (!SIDES.includes(who) || !isObj(s)) return "messageStyle has " + who + ", not user or claude styles";
    for (const [k, v] of Object.entries(s)) {
      if (!STYLE_KEYS.includes(k)) return "messageStyle has " + k;
      let open = 0;
      for (const c of typeof v === "string" ? v : "") if (c === "(") open++; else if (c === ")" && --open < 0) break;
      if (typeof v !== "string" || !/^[\w\s#.,%()+-]*(\/[\w\s#.,%()+-]*)?$/.test(v) || open || /url\s*\(/i.test(v)) return "messageStyle " + k + " is not a plain value";
    }
  }
  return null;
}

function hexOf(value) { // "#rrggbb" or "H S% L%" -> "#rrggbb"; anything else -> undefined
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  const m = /^\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*$/.exec(String(value));
  if (!m) return undefined;
  const l = m[3] / 100, a = (m[2] / 100) * Math.min(l, 1 - l);
  return "#" + [0, 8, 4].map((n) => { const k = (n + m[1] / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }).join("");
}
function contrast(a, b) {
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .reduce((s, c, i) => s + (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// Why a style would hide a message's text, or null. A side that changes no color leaves Claude's own pair.
function unreadable(theme) {
  for (const m of ["light", "dark"]) {
    const mode = (theme.light || theme.dark ? theme[m] || theme.light || theme.dark : theme) || {};
    // a few-color mode that is not expanded yet is read as written, so that checking it does not expand it
    const written = Object.getOwnPropertyDescriptor(theme, m)?.get ? unexpanded.get(theme)[m] || unexpanded.get(theme)[m === "light" ? "dark" : "light"] : mode;
    const color = (name, few) => hexOf(written.overrides?.[name] ?? written[name] ?? written[few]);
    for (const who of SIDES) {
      const s = { ...theme.messageStyle?.[who], ...written.messageStyle?.[who] };
      if (s.background === undefined && s.color === undefined) continue;
      for (const k of ["background", "color"]) if (s[k] !== undefined && !/^#[0-9a-f]{6}$/i.test(s[k])) return "messageStyle " + k + " is not a #rrggbb color";
      const bg = s.background ?? color("--bg-100", "surface"), fg = s.color ?? color("--text-000", "text");
      if (!bg || !fg) return "messageStyle needs both color and background, or the theme's own colors";
      if (contrast(fg, bg) < 4.5) return "messageStyle for " + who + " is hard to read in " + m + " mode";
    }
  }
  return null;
}

// own: the user's own theme, which may be as faint as they like
function validate(theme, { own = false } = {}) { // -> reason it is refused, or null
  if (!isObj(theme)) return "not a theme object";
  let reason = null;
  (function walk(v, key, depth) {
    if (reason) return;
    if (depth > 8) { reason = "nested too deeply"; return; }
    // a color and a font are pasted into the stylesheet as they are: they must not end their declaration
    if (key.startsWith("--") && !/^--[\w-]+$/.test(key)) { reason = "a bad variable name"; return; }
    if (key === "messageStyle") { reason = styleShapeProblem(v); return; }
    if (typeof v === "string") {
      if ((key.startsWith("--") || key === "chatFont") && /[{};]|\/\*/.test(v)) { reason = key + " is more than one value"; return; }
      const p = /svg$/i.test(key) || v.includes("<") && !/css$/i.test(key) ? markupProblem(v) : cssProblem(v);
      if (p) reason = key + " has " + p;
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key, depth + 1));
    else if (isObj(v)) for (const [k, x] of Object.entries(v)) { if (depth || !META.has(k)) walk(x, k, depth + 1); }
  })(theme, "theme", 0);
  return reason || (own ? null : unreadable(theme));
}

module.exports = { validate, isObj };
