# Tidal

Open [index.html](index.html) in a WebGL 2 browser. The saved build includes React and works offline.

Drag the moon or tap the sky to move it. The reflected light follows even while the waves are paused. The **arrow keys** move the moon in small steps, **Shift** makes those steps larger, and **Home** returns the moon to its starting position.

Choose Calm, Swell, or Storm, or use the sliders to adjust wave height, playback speed, mesh brightness, and moonlight. Tap the water while playing to send out ripples. Press **H** to hide the controls and tap the water to show them again. **Space** toggles playback when focus is on the scene. The simulation starts paused if your system requests reduced motion.

## Development

Run `npm ci` in this directory. Use `npm run dev` to watch the source and serve the page locally. Refresh the page after editing. Run `npm run build` to update the checked-in `app.js` for the gallery.

React manages the controls. The WebGL renderer draws the sky into a texture that the waves sample for reflections and distance haze. The sky combines three parts:

- **Atmosphere:** Rayleigh and Mie single scattering of the moonlight. The moon and its light on the water turn amber near the horizon.
- **Clouds:** a low-resolution ray march through a 3D noise volume, with shadow steps toward the moon. Larger waves bring heavier cover.
- **Moon and stars:** drawn at full resolution behind the clouds.

Sky, water and bloom stay in half-float buffers until a single tone map in `scene.glsl`. Browsers that cannot render to half floats use 8-bit buffers, which clip the brightest highlights. Moonlight also passes through the wave crests, and the water absorbs more of it, red first, where the wave is thicker.

Travelling waves displace both the surface and four layers of refracted lines. A fixed pool of spray particles uses the same waves to find the position of each crest at launch. The simulation reduces mesh density, particle count, cloud steps and render resolution if frame times stay high.
