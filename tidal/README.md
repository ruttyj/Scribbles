# Tidal

Open [index.html](index.html) in a WebGL 2 browser. The saved build includes React and works offline.

Drag the moon or tap the sky to move it. The reflected light follows even while the waves are paused. The **arrow keys** move the moon in small steps, **Shift** makes those steps larger, and **Home** returns the moon to its starting position.

Choose Calm, Swell, or Storm, or use the sliders to adjust wave height, playback speed, mesh brightness, and moonlight. Tap the water while playing to send out ripples. Press **H** to hide the controls and tap the water to show them again. **Space** toggles playback when focus is on the scene. The simulation starts paused if your system requests reduced motion.

## Development

Run `npm ci` in this directory. Use `npm run dev` to watch the source and serve the page locally. Refresh the page after editing. Run `npm run build` to update the checked-in `app.js` for the gallery.

React manages the controls. The WebGL renderer draws the sky into a texture that the waves sample for reflections and distance haze. Travelling waves displace both the surface and four layers of refracted lines. A fixed pool of spray particles uses the same waves to find the position of each crest at launch. The simulation reduces mesh density, particle count and render resolution if frame times stay high.
