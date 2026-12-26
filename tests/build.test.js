// node tests/build.test.js
const assert = require("assert"), path = require("path"), crypto = require("crypto");
const { build, hex } = require("../scripts/build");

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
console.log("ok");
