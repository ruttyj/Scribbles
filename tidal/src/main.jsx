import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { simulate } from './simulation.js'

const presets = {
  Calm: { height: 0.42, speed: 0.6, mesh: 0.8, light: 0.8 },
  Swell: { height: 1, speed: 1, mesh: 1, light: 1 },
  Storm: { height: 1.75, speed: 1.45, mesh: 1.2, light: 0.75 },
}

const sliders = [
  ['height', 'Wave height', 0.1, 2],
  ['speed', 'Speed', 0.1, 2],
  ['mesh', 'Subsurface mesh', 0, 2],
  ['light', 'Moonlight', 0, 2],
]

const icons = {
  Calm: <path d="M1 12q5.5-4.5 11 0t11 0" />,
  Swell: <path d="M1 12c4 0 4-6 8-6s4 12 8 12 4-6 6-6" />,
  Storm: <path d="M1 13c2.5 0 2-6 4.5-6s2 10 4.2 10 2.2-14 4.7-14 2.1 17 4.6 17 1.8-8 4-8" />,
  pause: (
    <g fill="currentColor" stroke="none">
      <rect x="5.5" y="4" width="4.3" height="16" rx="1.2" />
      <rect x="14.2" y="4" width="4.3" height="16" rx="1.2" />
    </g>
  ),
  play: (
    <path
      fill="currentColor"
      stroke="none"
      d="M6 4.6q0-2.1 2-1l12 7.2q1.9 1.2 0 2.4L8 20.4q-2 1.1-2-1Z"
    />
  ),
  expand: (
    <path d="M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5m-6 0H4a1 1 0 0 1-1-1v-5" />
  ),
  shrink: <path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3" />,
  hide: (
    <path d="M3 3l18 18M10.5 5.2A12 12 0 0 1 12 5c6.1 0 10 7 10 7a18 18 0 0 1-3 3.7M6.1 6.9C3.5 8.8 2 12 2 12s4 7 10 7c1.9 0 3.6-.6 5-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  ),
  settings: (
    <>
      <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
      <circle cx="8.5" cy="7" r="2.5" />
      <circle cx="15.5" cy="17" r="2.5" />
    </>
  ),
  reset: <path d="M3 5v6h6M3.3 11A9 9 0 1 1 5 18" />,
  close: <path d="M6 6l12 12M6 18L18 6" />,
}

function Icon({ name }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  )
}

function Button({ label, icon, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} {...props}>
      <Icon name={icon} />
    </button>
  )
}

function Settings({ values, setValues, reset, close }) {
  return (
    <section id="settings" aria-label="Wave settings" className="glass settings">
      <div className="panel-heading">
        <h2>Wave settings</h2>
        <Button label="Reset to preset" icon="reset" onClick={reset} />
        <Button label="Close settings" icon="close" onClick={close} />
      </div>
      {sliders.map(([key, label, min, max]) => {
        const value = values[key]
        const display = key === 'speed' ? value.toFixed(2) + '×' : Math.round(value * 100) + '%'
        return (
          <label key={key}>
            <span>{label}</span>
            <output>{display}</output>
            <input
              type="range"
              min={min}
              max={max}
              step=".05"
              value={value}
              aria-label={label}
              aria-valuetext={display}
              style={{ '--fill': (100 * (value - min)) / (max - min) + '%' }}
              onChange={(event) => setValues({ ...values, [key]: event.target.valueAsNumber })}
            />
          </label>
        )
      })}
      <p className="moon-tip">
        Drag the moon or tap the sky to move it. Arrow keys adjust its position. Home recenters it.
      </p>
    </section>
  )
}

function App() {
  const canvas = useRef(null)
  const ocean = useRef(null)
  const dock = useRef(null)
  const settingsButton = useRef(null)
  const [preset, setPreset] = useState('Swell')
  const [values, setValues] = useState(presets.Swell)
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement))
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState(null)

  function closeSettings() {
    setOpen(false)
    settingsButton.current?.focus()
  }

  useEffect(() => {
    ocean.current = simulate(canvas.current, { ...presets.Swell, paused }, setError)
    return () => ocean.current?.destroy()
  }, [])
  useEffect(() => ocean.current?.update({ ...values, paused }), [values, paused])

  useEffect(() => {
    function onKey(event) {
      if (event.altKey || event.metaKey || event.ctrlKey || event.repeat) return
      if (event.key === 'Escape') {
        if (open) closeSettings()
        setHidden(false)
      }
      if (event.key.toLowerCase() === 'h') {
        setOpen(false)
        setHidden((value) => !value)
      }
      if (event.code === 'Space' && !event.target.closest('button, input')) {
        event.preventDefault()
        setPaused((value) => !value)
      }
    }
    function onOutside(event) {
      if (!dock.current?.contains(event.target)) setOpen(false)
    }
    function syncFullscreen() {
      setFullscreen(Boolean(document.fullscreenElement))
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('fullscreenchange', syncFullscreen)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onOutside)
      document.removeEventListener('fullscreenchange', syncFullscreen)
    }
  }, [open])

  function choose(name) {
    setPreset(name)
    setValues(presets[name])
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }

  return (
    <main>
      <canvas
        ref={canvas}
        aria-label="Moonlit waves over a moving turquoise mesh. Tap the water to make ripples. Tap the sky or use arrow keys to move the moon. Home recenters it."
      />
      {error ? (
        <p role="alert">{error}</p>
      ) : hidden ? (
        <button className="reveal" aria-label="Show controls" onClick={() => setHidden(false)} />
      ) : (
        <>
          <header>
            <h1>
              <img src="./wave.svg" alt="" width="38" height="31" />
              Tidal
            </h1>
            <Button icon="hide" label="Hide controls (H)" onClick={() => setHidden(true)} />
            {document.fullscreenEnabled && (
              <Button
                icon={fullscreen ? 'shrink' : 'expand'}
                label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                onClick={toggleFullscreen}
              />
            )}
          </header>
          <div className="dock" ref={dock}>
            <div className="glass toolbar" role="group" aria-label="Ocean controls">
              <Button
                className="play"
                icon={paused ? 'play' : 'pause'}
                label={paused ? 'Play' : 'Pause'}
                onClick={() => setPaused(!paused)}
              />
              <span className="divider" />
              {Object.keys(presets).map((name) => (
                <button
                  key={name}
                  className="preset"
                  aria-pressed={name === preset}
                  onClick={() => choose(name)}
                >
                  <Icon name={name} />
                  {name}
                </button>
              ))}
              <span className="divider" />
              <Button
                ref={settingsButton}
                label="Wave settings"
                icon="settings"
                aria-expanded={open}
                aria-controls={open ? 'settings' : undefined}
                onClick={() => setOpen(!open)}
              />
            </div>
            {open && (
              <Settings
                values={values}
                setValues={setValues}
                reset={() => choose(preset)}
                close={closeSettings}
              />
            )}
          </div>
        </>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
