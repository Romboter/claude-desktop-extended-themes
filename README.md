# claude-desktop-extended-themes

Themes for [claude-desktop-extended](https://github.com/Romboter/claude-desktop-extended). The app downloads them
as one bundle, checked against the SHA-256 in `index.json`.

Each theme is `themes/<name>/theme.json` with a `CHANGELOG.md`. `light` and `dark` hold CSS variables as
`H S% L%` values.

    node tests/build.test.js                       # check
    node scripts/build.js <download-base-url>      # writes dist/claude-<sha8>.zip and dist/index.json
    node scripts/import-fork.js <fork dir>         # regenerate themes/ from claude-desktop-extra

To publish, upload the zip and copy `dist/index.json` over `index.json`.

MIT, see `LICENSE` and `NOTICE`.
