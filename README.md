# claude-desktop-extended-themes

Themes for [claude-desktop-extended](https://github.com/Romboter/claude-desktop-extended). The app downloads them
as one bundle, checked against the SHA-256 in `index.json`.

To make one, see [CONTRIBUTING.md](CONTRIBUTING.md).

Each theme is `themes/<name>/theme.json` with a `CHANGELOG.md`. `light` and `dark` hold CSS variables as
`H S% L%` values, or a few `#rrggbb` colors.

    node scripts/check.js                          # format, contrast, no scripts or remote content
    node tests/check.test.js
    node tests/build.test.js                       # check
    node scripts/build.js <download-base-url> [tinted checkout]   # writes dist/*.zip and dist/index.json
    node scripts/pins.js                           # move the commits in pins.json to the newest
    node scripts/import-fork.js <fork dir>         # regenerate themes/ from claude-desktop-extra

To publish, check out [tinted-theming/schemes](https://github.com/tinted-theming/schemes) at the commit in
`pins.json`, build, upload both zips and copy `dist/index.json` over `index.json`. Schemes whose text is under
4.5:1 on their background are left out. Noctalia's palettes are not republished: the index names a commit of
`noctalia-dev/community-palettes`, and the app downloads it. A weekly workflow moves the pins in a pull request.

MIT, see `LICENSE` and `NOTICE`.
