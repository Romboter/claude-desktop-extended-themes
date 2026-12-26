"use strict";
// What the app refuses: scripts, remote content, values that break out of their declaration.
// Copied from claude-desktop-extended/extensions/themes/store.js; copy it again when that changes.
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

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

function validate(theme) { // -> reason it is refused, or null
  if (!isObj(theme)) return "not a theme object";
  let reason = null;
  (function walk(v, key, depth) {
    if (reason) return;
    if (depth > 8) { reason = "nested too deeply"; return; }
    // a color and a font are pasted into the stylesheet as they are: they must not end their declaration
    if (key.startsWith("--") && !/^--[\w-]+$/.test(key)) { reason = "a bad variable name"; return; }
    if (typeof v === "string") {
      if ((key.startsWith("--") || key === "chatFont") && /[{};]|\/\*/.test(v)) { reason = key + " is more than one value"; return; }
      const p = /svg$/i.test(key) || v.includes("<") && !/css$/i.test(key) ? markupProblem(v) : cssProblem(v);
      if (p) reason = key + " has " + p;
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key, depth + 1));
    else if (isObj(v)) for (const [k, x] of Object.entries(v)) { if (depth || !META.has(k)) walk(x, k, depth + 1); }
  })(theme, "theme", 0);
  return reason;
}

module.exports = { validate, isObj };
