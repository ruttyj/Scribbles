# Scribbles

A sketchbook for browser experiments, quick fiddles, and code samples. Sometimes I just want to see how a slider feels. Sometimes I end up building a city and throwing meteorites at it.

**[Browse the live gallery →](https://ruttyj.github.io/Scribbles/)**

## Pick a scribble

Click a preview to play with the demo, or follow the source link to see how it works.

| Astera | Lumen |
| --- | --- |
| [![Astera city streets and simulated traffic](previews/city-sim/index.html.webp)](https://ruttyj.github.io/Scribbles/city-sim/) | [![Lumen’s glowing particle formation](previews/Lumen-classic.html.webp)](https://ruttyj.github.io/Scribbles/Lumen-classic.html) |
| Take over the traffic lights and see how quickly the cars pile up. [Source](city-sim/) | Switch between Halo, Tide, and Mesh, then tap to send a pulse through the particles. [Source](Lumen-classic.html) |
| **Orbit Archive** | **J.A.R.V.I.S.** |
| [![Orbit Archive’s ring of photographs](previews/Orbit-Archive.html.webp)](https://ruttyj.github.io/Scribbles/Orbit-Archive.html) | [![J.A.R.V.I.S. glowing 3D neural core](previews/Jarvis-3D.html.webp)](https://ruttyj.github.io/Scribbles/Jarvis-3D.html) |
| Spin the ring of photos to bring one forward for a closer look. [Source](Orbit-Archive.html) | Drag to orbit the neural core, then scroll or pinch to zoom in. [Source](Jarvis-3D.html) |

## More to poke at

- **UI experiments** — [Effort Slider](Effort-Slider.html), [Glass Folder Cards](Glass-Folder-Cards.html), [Neon Glass Card](Neon-Glass-Card.html), and [Unlock Wave](Unlock-Wave.html)
- **3D experiments** — [Nodes](Nodes.html), [Plasma Orb](Plasma-Orb.html), [Prism](Cubes/Prism.html), and the [original Prism](Cubes/prism-build/Original.html)

## Run locally

Download or clone the repo and open [index.html](index.html) in a browser. The saved gallery works without a build step. You can also open a demo’s HTML file directly. Keep the folder structure intact so the demos can find their images and scripts.

## Add a scribble

Drop an HTML file in the repo, or give it a folder of its own if it needs extra files. Give the page a descriptive `<title>` so it’s easy to spot in the gallery.

The [Pages workflow](.github/workflows/pages.yml) rebuilds the live gallery on pushes to `main`. To refresh the local gallery, generate screenshots, or supply a custom cover, see the [gallery guide](.gallery/README.md).
