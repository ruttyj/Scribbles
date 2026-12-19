# Generate Button test report

Tested Generate-Button.html on December 18, 2026 in Playwright Chromium 159.0.8154.6 on Windows. The requested click toggle passed. No blocking defect reproduced.

## Findings

1. **Generating can become hard to read during the pulse.** At 1280 × 720, click Generate, move the pointer away and pause the animations at 2 seconds. Compare the lower strokes of the last five letters with the cyan background. The “t” at 54% opacity rendered as RGB(142,178,211) over RGB(11,88,160), about 3.24 to 1 contrast. This sample used matching screenshots with the word visible and hidden. Consider raising the minimum opacity in the pressed state or keeping the brightest glow below the text. Recheck the full cycle.
2. **The label wraps in very narrow embeds.** At 120 × 400 CSS pixels with reduced motion enabled, click Generate. The word grows to two lines (41.6 px high versus 20.8 px at 130 px wide). The individual inline-block letters allow a break inside the word. If supporting embeds this narrow, reduce spacing and icon size and keep the word together. No wrapping at 130, 160, 240, 320 or 375 px.
3. **The accessible name stays Generate.** Click once and inspect the accessibility tree. Chromium reports a pressed button named Generate while the visible text reads Generating. The pressed state is correct and a stable toggle name can be intentional. If the exact status needs to be announced, expose a separate status message. Screen reader speech was not tested.

## Passing checks

- Initial Generate, unpressed. Tab shows a focus ring without activating. Enter starts and Space stops.
- Emulated touch toggles both ways. Clicking the icon starts, clicking outside keeps it active, and clicking the label stops it.
- Over 25 samples taken 100 ms apart, letter opacity, spark scale and glow brightness all varied. The button stayed 240 × 73 px at rest in both states. Glow opacity returned to zero after toggling off and moving away.
- All 50 rapid mouse clicks produced the expected label and pressed state after each click.
- With reduced motion enabled, clicking still changed the label and pressed state with zero running animations.

## Scope

The [HorizonX description](https://horizonx.so/tools/generate-button) includes idle shimmer and flickering sparks. Those continuing after toggling off are expected. The requested click behavior takes precedence over focus activation. Exact visual timing and appearance were not verified against a running reference. Other browser engines and physical touch devices were not tested.

The standalone file is in Projects. The supplied Scribbles folder has no Generate-Button.html at its root. Gallery integration was not tested.
