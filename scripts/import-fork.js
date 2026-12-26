// Writes themes/<name>/{theme.json,CHANGELOG.md} from a claude-desktop-extra checkout.
//
//   node scripts/import-fork.js <fork dir>
const fs = require("fs"), path = require("path"), vm = require("vm");

const fork = process.argv[2];
if (!fork) { console.error("usage: node scripts/import-fork.js <fork dir>"); process.exit(1); }

// The built-ins are a JS literal (plus backdrop assignments) inside Nim raw strings.
const nim = fs.readFileSync(path.join(fork, "patches/core/add_feature_custom_themes.nim"), "utf8").replace(/\r\n/g, "\n");
const literal = nim.match(/^var __cdb_builtins=\{$[\s\S]*?^\};$/m)[0];
const assigns = nim.match(/^__cdb_builtins\["[^"]+"\]\.backdrop=.*;$/gm);
const themes = vm.runInNewContext([literal, ...assigns, "__cdb_builtins"].join("\n"));

for (const set of ["gaming", "linux", "scene"]) {
  for (const [name, t] of Object.entries(JSON.parse(fs.readFileSync(path.join(fork, "js", set + "_themes.json"), "utf8")))) {
    if (themes[name]) throw new Error(name + ": defined twice");
    themes[name] = t;
  }
}

const pretty = (s) => s.split(/[-_ ]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

for (const [name, t] of Object.entries(themes)) {
  const { name: title, category, blurb, ...rest } = t;
  const theme = {
    name, title: title || pretty(name), version: "1.0.0", description: blurb,
    author: "Patrick Jaja", repository: "https://github.com/patrickjaja/claude-desktop-extra",
    tags: category ? [category] : [], ...rest,
  };
  const dir = path.join(__dirname, "..", "themes", name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "theme.json"), JSON.stringify(theme, null, 2) + "\n");
  fs.writeFileSync(path.join(dir, "CHANGELOG.md"), "## 1.0.0\n\nImported from claude-desktop-extra.\n");
}
console.log(`wrote ${Object.keys(themes).length} themes`);
