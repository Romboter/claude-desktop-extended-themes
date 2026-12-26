// node tests/check.test.js
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path");
const { check } = require("../scripts/check");
const { build, resolve } = require("../scripts/build");

const root = path.join(__dirname, "..");
const at = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-check-"));
const put = (name, theme, log = "## 1.0.0\n\nFirst.\n") => {
  const dir = path.join(at, "themes", name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "theme.json"), JSON.stringify({ name, title: name, version: "1.0.0", author: "a", tags: [], ...theme }));
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), log);
};
const few = { surface: "#ffffff", text: "#111111", accent: "#3366ff" };
const night = { surface: "#101010", text: "#eeeeee", accent: "#88aaff", warning: "#ffaa00" };

// ---------- what passes ----------
assert.deepStrictEqual(check(root), []); // every bundled theme
// the guide's worked example
const example = JSON.parse(fs.readFileSync(path.join(root, "CONTRIBUTING.md"), "utf8").match(/```json\r?\n(\{\r?\n  "name": "harbor-fog"[\s\S]*?)```/)[1]);
put("harbor-fog", example);
const bubble = { user: { background: "#202020", color: "#ffffff", radius: "4px" } };
put("styled", { light: { ...few, messageStyle: bubble }, dark: { "--bg-000": "0 0% 8%", "--bg-100": "0 0% 6%", "--bg-200": "0 0% 4%", "--text-000": "0 0% 95%", "--accent-brand": "1 50% 60%", messageStyle: bubble }, messageStyle: bubble });
put("child", { extends: "harbor-fog", light: { "--accent-brand": "200 80% 30%" } });
assert.deepStrictEqual(check(at), []);

// a few-color theme and its child build, with swatches from the colors given
const [{ themes }] = build(at).index.sources;
const swatch = (name) => themes.find((t) => t.name === name);
assert.strictEqual(swatch("harbor-fog").light[0], example.light.surface);
assert.strictEqual(swatch("harbor-fog").dark[2], example.dark.accent);
assert.deepStrictEqual(swatch("child").dark, swatch("harbor-fog").dark);
assert.strictEqual(swatch("child").light[2], "#0f618a");
assert.strictEqual(build(at).index.sources.length, 1); // no pins.json, no tinted checkout

// ---------- what is refused ----------
const refused = (theme, why, log) => {
  put("bad", { light: few, dark: night, ...theme }, log);
  const out = check(at, ["bad"]);
  assert(out.some((l) => why.test(l)), why + " not in " + JSON.stringify(out));
};
refused({ customCss: "@import 'x';" }, /refused: .*@import/);
refused({ messageStyle: { user: { background: "red;}*{display:none" } } }, /messageStyle background is not a plain value/);
refused({ messageStyle: { user: { color: "#ffffff" } } }, /messageStyle for user is hard to read/);
refused({ customCss: "a{background:url(https://x/y.png)}" }, /remote url/);
refused({ backdrop: { svg: "<svg><script/></svg>" } }, /<script> element/);
refused({ backdrop: { svg: '<svg onload="x()"/>' } }, /event handler/);
refused({ backdrop: { svg: '<svg><image href="https://x/y.png"/></svg>' } }, /remote or script link/);
refused({ backdrop: { svg: '<svg><rect><animate attributeName="x"/></rect></svg>' } }, /animate with CSS/);
refused({ backdrop: { svg: "<svg><style>@namespace x; body{}</style></svg>" } }, /at-rule in a style/);
refused({ backdrop: "moon" }, /no scene called moon/);
refused({ light: { ...few, text: "#aaaaaa" } }, /light: text on surface is .*needs 4\.5/);
refused({ light: { ...few, overrides: { "--text-200": "0 0% 70%" } } }, /--text-200 on surface/);
refused({ light: { surface: "#fff", text: "#111111", accent: "#3366ff" } }, /surface must be a #rrggbb/);
refused({ light: { ...few, acent: "#3366ff" } }, /unknown key acent/);
refused({ light: { surface: "#ffffff", text: "#111111" } }, /needs accent/);
refused({ light: { "--bg-000": "0 0% 100%" } }, /light: needs --text-000/);
refused({ dark: undefined }, /dark is missing/);
refused({ spinner: { animation: "flip", paths: [{ d: "M0 0" }] } }, /paths2/);
refused({ colour: 1 }, /unknown key colour/);
refused({ extends: "nothing" }, /nothing/);
refused({ extends: "bad" }, /circle/);
refused({}, /## 1\.0\.0/, "## 0.9.0\n");
put("bad", { light: few, dark: night });
fs.writeFileSync(path.join(at, "themes", "bad", "run.js"), "1");
assert(check(at, ["bad"]).some((l) => /run\.js is not allowed/.test(l)));
assert.strictEqual(resolve("child", (n) => JSON.parse(fs.readFileSync(path.join(at, "themes", n, "theme.json"), "utf8"))).light.surface, example.light.surface);
console.log("ok");
