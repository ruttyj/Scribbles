# NEON ARENA — UI/UX Improvement List

Audit date: 2026-12-20 (session started 15:46 EST, 2h window).
Scope: all screens (start menu, ship select, HUD, pause, game over) + game-loop bugs affecting presentation.

## Completed (this session)

- [x] **Ship-select 3D preview** — rotating ship model on a holo pedestal (own WebGL context + bloom),
      accent-colored per ship, engine flames flicker, turret idle-scan. `src/preview.js`, wired in `main.js`.
- [x] **Stats left-aligned** — fixed 86px label column + full-width track per row; every bar starts at the
      same x within a card; bars can no longer overflow. Verified per-card geometry.
- [x] **Menu squash fix** — `.menu > * { flex-shrink: 0 }` + `overflow-y: auto` + `safe center`:
      short viewports scroll instead of squashing content (headless 426px viewport proved the bug).
- [x] **`state.time` double-increment bug** — was incremented in both `loop()` and `update()`,
      running the game clock (and `world.animate`) at 2× speed. Removed the duplicate in `update()`.

## Work list (priority order)

### B. High-score persistence  [DONE 16:15, verified]
- localStorage: best score + best wave, keyed e.g. `neon-arena-best`.
- Start menu shows `BEST: <score>` (only when > 0).
- Game-over shows best; on new record show `NEW BEST!` accent + persist.
- Persist mute preference too (`neon-arena-muted`), restore on boot, sync `#btn-mute` icon.
- Guard localStorage with try/catch (private mode).
- Verified: record path (50,000 saved + NEW BEST shown), non-record path (10,000 keeps 50,000),
  reload persistence (best line + mute icon + `audio.muted` restored), Enter-to-retry, errors [].

### C. Ship-select keyboard navigation  [DONE 16:15, verified]
- Arrow Left/Right (and Up/Down) move selection between cards; Enter/Launch launches.
- Cards: `tabindex="0"`, `role="button"`, `aria-pressed`, visible focus style, Enter/Space activates.
- Start menu: Enter starts. Game over: Enter retries, Escape → menu. Pause: Esc resumes (exists).
- Verified: arrows cycle vanguard→wasp→juggernaut (sel + aria-pressed + preview label follow),
  Escape→menu, Enter launches, card click still works, Enter retries from game over.

### D. Auto-pause on window blur  [DONE 16:15, verified]
- `window.blur` during `playing` → `togglePause()` so enemies don't kill you while tabbed away.
- (Keys are already cleared on blur in bindInput.)
- Verified: blur event while playing → mode `paused`; P resumes.

### E. Card wrapping on narrow screens  [DONE above]
- `#ship-cards { flex-wrap: wrap; justify-content: center; }`.

### F. Low-HP persistent warning  [DONE 16:15, verified]
- Below 25% HP: slow pulsing red vignette (separate class from the hit-flash), removed when healed above.
- Verified: `#lowhp.on` at 20% and at the 25% edge, off at 80%.

### G. HUD control-hints fade  [DONE 16:15, verified]
- `#hud-bl` (WASD/MOUSE/CLICK hints) fades to ~0 after wave 1 is cleared, back on pause/gameover.
- Verified: `.dim` added on wave-1 clear, removed on next run's startGame.

### H. Pause menu info  [DONE 16:15, verified]
- Show current score + wave in the pause menu so players don't lose context.
- Verified: pause shows `SCORE 1,234 · WAVE 3`.

### I. Game-over run stats: TIME + KILLS  [DONE 16:35, verified]
- `state.kills` counter (incremented only in the player-kills-enemy branch) and the run clock
  (`state.time`, already 1× after the double-increment fix) shown on the game-over screen as
  `TIME m:ss · KILLS n` under REACHED WAVE; both reset in `startGame`.
- Verified: state-driven (`95.4s → "1:35"`, kills 7 → "7", reset on retry) AND full real path —
  real gunfire kill (kills 1, score +108 via obstacles-blocked diagnosis), death by real enemy
  tracer → real 1200ms `playerDeath()` timer → game-over screen showed `KILLS 1 · SCORE 108`,
  NEW BEST! block, errors []. Note: a "0 kills" tracking-fire run was diagnosed as obstacles
  blocking the fire line (by design), not a bug.

### J. Numeric stat values on ship cards  [DONE 16:50, verified]
- Each SPEED/ARMOR/FIREPOWER bar now shows its multiplier (`×1.55` etc.) in a right-aligned
  tabular column; cards widened 210→252px and value column kept to 36px so bars stay ~72px
  (original 2-column width was ~76px).
- Verified: all 9 values match PLAYER_PRESETS (vanguard ×1.00×3, wasp ×1.55/×0.55/×0.80,
  juggernaut ×0.72/×2.30/×1.60), per-card label/track/value x uniform, 0 overflow, graceful
  wrap at narrow viewports (2+1 centered rows), menu scrollable, errors [].

## Verification recipe (for every change)
- Server: `python -m http.server 8091 --bind 127.0.0.1` in project dir (check with curl first).
- Build: `npm run build` (esbuild → game.js, ~713kb).
- Headless page has `document.hidden === true`: rAF never fires. Register the rAF shim as a
  new-document script (see verify-web-page skill, references/deterministic-animation-testing.md)
  and drive frames with `window.__runSeconds(sec)`.
- Debug hooks: `window.__GAME__` (state/player/enemies/camera/CFG), `window.__errors` must stay [].
- Flow: `#btn-start` → shipselect (click `.ship-card`) → `#btn-launch` → playing; Esc pause; `#btn-quit`.
- No vision: verify via DOM geometry (getBoundingClientRect), computed styles, and canvas pixel sampling
  (preview canvas uses preserveDrawingBuffer).