// node tests/build.test.js
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const { build, hex } = require("../scripts/build");
const { update } = require("../scripts/pins");
const pins = require("../pins.json");
const entries = (zip) => { // names from the central directory
  const names = [];
  for (let i = zip.readUInt32LE(zip.length - 6); zip.readUInt32LE(i) === 0x02014b50; i += 46 + zip.readUInt16LE(i + 28)) names.push(zip.toString("utf8", i + 46, i + 46 + zip.readUInt16LE(i + 28)));
  return names;
};

const dir = path.join(__dirname, ".."), sha256 = (b) => crypto.createHash("sha256").update(b).digest("hex");
const { zip, index } = build(dir);
const source = index.sources[0];

assert.strictEqual(source.themes.length, 57);
assert.strictEqual(sha256(zip), source.sha256);
assert.strictEqual(source.version, source.sha256.slice(0, 8));
assert.deepStrictEqual(build(dir).index, build(dir).index); // deterministic
for (const t of source.themes) assert(t.light.length === 7 && t.dark.length === 7 && t.light.concat(t.dark).every((c) => /^#[0-9a-f]{6}$/.test(c)), t.name);
assert.strictEqual(hex("0 100% 50%"), "#ff0000");
assert.strictEqual(hex("220 13.0% 91.0%"), "#e5e7eb");

// ---------- tinted-theming and Noctalia ----------
const tinted = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-tinted-"));
const scheme = (name, variant, bg, fg) => `name: "${name}"\nvariant: "${variant}"\npalette:\n  base00: "${bg}"\n  base05: "${fg}"\n  base0D: "#3366ff"\n`;
const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(tinted, f)), { recursive: true }); fs.writeFileSync(path.join(tinted, f), text); };
put("LICENSE", "MIT, Tinted Theming");
put("base16/x-light.yaml", scheme("X Light", "light", "#ffffff", "#000000"));
put("base16/x-dark.yaml", scheme("X Dark", "dark", "#000000", "#ffffff"));
put("base16/faint.yaml", scheme("Faint", "dark", "#202020", "#404040"));
put("base24/y.yml", scheme("Y", "dark", "#000000", "#eeeeee"));

const log = console.log; console.log = () => {};
const full = build(dir, "https://x/dl", tinted);
console.log = log;
const [, t, n] = full.index.sources;
assert.deepStrictEqual([t.id, t.title, t.version, t.url], ["tinted", "tinted-theming", t.sha256.slice(0, 8), `https://x/dl/tinted-${t.version}.zip`]);
assert.strictEqual(sha256(full.tinted), t.sha256);
const names = entries(full.tinted);
assert.deepStrictEqual(names, ["LICENSE.md", "themes/x/theme.json", "themes/y/theme.json"]); // too faint: left out
assert.deepStrictEqual(n, { id: "noctalia", title: "Noctalia", kind: "noctalia", ...pins.noctalia });
assert(/^[0-9a-f]{40}$/.test(pins.noctalia.commit) && /^[0-9a-f]{40}$/.test(pins.tinted.commit));

// pins.js moves both pins, and the Noctalia commit of a published index
(async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), "cdx-pins-"));
  fs.writeFileSync(path.join(at, "pins.json"), JSON.stringify(pins));
  fs.writeFileSync(path.join(at, "index.json"), JSON.stringify(full.index));
  const next = "a".repeat(40);
  await update(at, async () => new Response(JSON.stringify({ sha: next })));
  const read = (f) => JSON.parse(fs.readFileSync(path.join(at, f), "utf8"));
  assert.deepStrictEqual([read("pins.json").noctalia.commit, read("pins.json").tinted.commit, read("index.json").sources[2].commit], [next, next, next]);
  await assert.rejects(update(at, async () => new Response("", { status: 403 })), /403/);
  await assert.rejects(update(at, async () => new Response('{"sha":"x"}')), /commit/);
  console.log("ok");
})().catch((e) => { console.error(e); process.exit(1); });
