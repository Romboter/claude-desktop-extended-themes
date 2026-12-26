// Zips every themes/<name>/ into dist/claude-<sha8>.zip, and the schemes of a tinted-theming checkout into
// dist/tinted-<sha8>.zip (deterministic, so the hashes are stable), and writes dist/index.json for the app's
// download. The index also pins the Noctalia commit from pins.json: the app downloads that repo itself.
//
//   node scripts/build.js <download-base-url> [tinted-theming/schemes checkout, at the commit in pins.json]
//
// Without the checkout there is no tinted bundle, which is how a repo of your own is built.
//
// A bundle's url is <download-base-url>/<zip name>, e.g. a GitHub release's download path.
// Copy dist/index.json over index.json once the zips are uploaded.
//
// zip() is copied from claude-desktop-extended-extensions/scripts/build.js.
const fs = require("fs"), path = require("path"), zlib = require("zlib"), crypto = require("crypto");
const { fromBase16 } = require("./convert");

// Node has no zip writer. Every entry gets the same date (1980-01-01) and mode (0644).
function zip(files) { // [[name, Buffer]]
  const out = [], central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBytes = Buffer.from(name), packed = zlib.deflateRawSync(data);
    const common = Buffer.alloc(26); // fields that the local and the central header share
    common.writeUInt16LE(20, 0); // version needed
    common.writeUInt16LE(nameBytes.length === name.length ? 0 : 0x800, 2); // UTF-8 name
    common.writeUInt16LE(8, 4); // deflate
    common.writeUInt16LE(0x21, 8); // date; the time stays 0
    common.writeUInt32LE(zlib.crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(nameBytes.length, 22);
    const local = Buffer.alloc(4), entry = Buffer.alloc(6), tail = Buffer.alloc(14);
    local.writeUInt32LE(0x04034b50);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(0x0314, 4); // made by: Unix, so the mode below counts
    tail.writeUInt32LE(0o100644 * 0x10000, 6);
    tail.writeUInt32LE(offset, 10);
    out.push(local, common, nameBytes, packed);
    central.push(entry, common, tail, nameBytes);
    offset += 30 + nameBytes.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...out, dir, end]);
}

// "H S% L%" (the value of a theme variable) to "#rrggbb". An override may be written as hex already.
function hex(hsl) {
  if (/^#[0-9a-f]{6}$/i.test(hsl)) return hsl.toLowerCase();
  const m = /^\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*$/.exec(hsl);
  if (!m) throw new Error("not an 'H S% L%' color: " + hsl);
  const h = Number(m[1]), s = m[2] / 100, l = m[3] / 100, a = s * Math.min(l, 1 - l);
  return "#" + [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  }).join("");
}

const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const readable = ({ surface, text }) => {
  const [low, high] = [luminance(surface), luminance(text)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05) >= 4.5;
};

// A theme with its "extends" base underneath. load(name) returns a theme.json's content.
function resolve(name, load, seen = []) {
  const t = load(name);
  if (!t.extends) return t;
  if (seen.includes(name) || seen.length >= 8) throw new Error(name + ": extends goes in a circle or is too deep");
  const base = resolve(t.extends.replace(/^claude\//, ""), load, [...seen, name]);
  // a few-color mode is a whole palette, so it replaces the base's; variables go on top one by one
  const mode = (m) => (t[m]?.surface !== undefined ? t[m] : { ...base[m], ...t[m] });
  return { ...base, ...t, light: mode("light"), dark: mode("dark") };
}

// The catalog's seven swatch colors, from a full variable map or a few-color mode.
const SWATCHES = [["--bg-000", "surface"], ["--text-000", "text"], ["--accent-brand", "accent"], ["--accent-pro-100", "pro"],
  ["--danger-100", "danger"], ["--warning-100", "warning"], ["--success-100", "success"]];
const swatches = (mode) => SWATCHES.map(([v, few]) => {
  const given = mode[v] || mode.overrides?.[v];
  return given ? hex(given) : mode[few] || "#3a3a46";
});

function bundle(id, title, files, base) {
  const zipped = zip(files), sha256 = crypto.createHash("sha256").update(zipped).digest("hex"), version = sha256.slice(0, 8);
  return { zip: zipped, source: { id, title, version, url: `${base}/${id}-${version}.zip`, sha256 } };
}

function tintedFiles(checkout) {
  const schemes = ["base16", "base24"].flatMap((folder) => (fs.existsSync(path.join(checkout, folder)) ? fs.readdirSync(path.join(checkout, folder)) : [])
    .filter((f) => /\.ya?ml$/i.test(f)).sort().map((f) => ({ file: folder + "/" + f, text: fs.readFileSync(path.join(checkout, folder, f), "utf8") })));
  const themes = fromBase16(schemes).filter((t) => readable(t.light) && readable(t.dark)).sort((a, b) => (a.name < b.name ? -1 : 1));
  if (!themes.length) throw new Error("no usable schemes in " + checkout);
  return [["LICENSE.md", fs.readFileSync(path.join(checkout, "LICENSE"))], ...themes.map((t) => [`themes/${t.name}/theme.json`, Buffer.from(JSON.stringify(t))])];
}

function build(dir, base = "", checkout = "") {
  const files = [], themes = [];
  for (const name of fs.readdirSync(path.join(dir, "themes")).sort()) {
    const folder = `themes/${name}`, t = JSON.parse(fs.readFileSync(path.join(dir, folder, "theme.json"), "utf8"));
    if (t.name !== name || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(name) || !t.version) throw new Error(name + ": theme.json needs name equal to its folder, and a version");
    for (const file of ["CHANGELOG.md", "theme.json"]) files.push([`${folder}/${file}`, fs.readFileSync(path.join(dir, folder, file))]);
    const full = resolve(name, (n) => JSON.parse(fs.readFileSync(path.join(dir, "themes", n, "theme.json"), "utf8")));
    themes.push({ name, title: t.title, light: swatches(full.light), dark: swatches(full.dark) });
  }
  const claude = bundle("claude", "Claude Extended", files, base);
  const tinted = checkout ? bundle("tinted", "tinted-theming", tintedFiles(checkout), base) : null;
  const pinsFile = path.join(dir, "pins.json"); // a repo of your own needs none
  const pins = fs.existsSync(pinsFile) ? JSON.parse(fs.readFileSync(pinsFile, "utf8")) : null;
  const sources = [{ ...claude.source, themes }, ...(tinted ? [tinted.source] : []), ...(pins ? [{ id: "noctalia", title: "Noctalia", kind: "noctalia", ...pins.noctalia }] : [])];
  return { zip: claude.zip, tinted: tinted && tinted.zip, index: { version: 1, sources } };
}

module.exports = { build, zip, hex, resolve };
if (require.main === module) {
  const [base, checkout] = process.argv.slice(2);
  if (!base) { console.error("usage: node scripts/build.js <download-base-url> [tinted-theming checkout]"); process.exit(1); }
  const root = path.join(__dirname, ".."), dist = path.join(root, "dist");
  const { zip: bytes, tinted, index } = build(root, base.replace(/\/+$/, ""), checkout);
  fs.mkdirSync(dist, { recursive: true });
  fs.writeFileSync(path.join(dist, `claude-${index.sources[0].version}.zip`), bytes);
  if (tinted) fs.writeFileSync(path.join(dist, `tinted-${index.sources[1].version}.zip`), tinted);
  fs.writeFileSync(path.join(dist, "index.json"), JSON.stringify(index, null, 2) + "\n");
  console.log(`built ${index.sources[0].themes.length} theme(s) into ${dist}`);
}
