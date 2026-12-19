# Scribbles gallery

Open the root `index.html` in a browser to see the saved gallery. Grid and list
preferences are stored in that browser.

## Publishing

In GitHub, select **Settings → Pages → Build and deployment → Source → GitHub Actions**
once when switching from branch publishing. The Pages workflow builds the gallery
on pushes to `main` and publishes the result without committing generated files.
Use **Actions → Publish Scribbles → Run workflow** to rebuild manually.

Add a demo anywhere in the repository. The builder includes HTML files except the
root index, hidden paths, names starting with an underscore, and node_modules.
It opens each demo locally in Chromium at 1120 × 700 and saves an 800 × 500 WebP.
Pages that need a server, a click, or a longer loading time may need a custom cover.

## Custom covers

Put an 8:5 WebP under `covers/`, keeping the whole demo path and appending `.webp`.
For example, `covers/Cubes/Prism.html.webp` replaces the screenshot of
`Cubes/Prism.html`. Remove the cover to resume automatic capture.

## Local refresh

From the repository root with Node.js and Chrome installed, run

```sh
npm ci --prefix .gallery
node .gallery/build.mjs
node .gallery/check.mjs
```

The build includes untracked demos unless Git ignores them. It updates
`gallery.js` and `previews/`. If capture fails, the build warns and uses an
existing preview if available. The link still works without an image.
