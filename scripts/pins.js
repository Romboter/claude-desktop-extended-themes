// Moves the commits in pins.json to the newest ones, and the Noctalia commit in a published index.json with them.
// The weekly workflow runs it and opens a pull request.
//
//   node scripts/pins.js
const fs = require("fs"), path = require("path");

async function update(dir, fetchFn = fetch) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const write = (f, v) => fs.writeFileSync(path.join(dir, f), JSON.stringify(v, null, 2) + "\n");
  const pins = read("pins.json");
  for (const pin of Object.values(pins)) {
    const r = await fetchFn(`https://api.github.com/repos/${pin.repo}/commits/HEAD`);
    if (!r.ok) throw new Error(pin.repo + ": HTTP " + r.status);
    const sha = (await r.json()).sha;
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(pin.repo + ": no commit in the answer");
    pin.commit = sha;
  }
  write("pins.json", pins);
  if (!fs.existsSync(path.join(dir, "index.json"))) return;
  const index = read("index.json");
  for (const s of index.sources) if (s.kind === "noctalia") s.commit = pins.noctalia.commit;
  write("index.json", index);
}

module.exports = { update };
if (require.main === module) update(path.join(__dirname, "..")).catch((e) => { console.error(e.message); process.exit(1); });
