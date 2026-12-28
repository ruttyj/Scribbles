import { createRenderer } from './renderer.js'

export function simulate(canvas, initial, onError) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!gl) {
    onError('To see the waves, open this page in a browser with WebGL 2 enabled.')
    return
  }
  let renderer, camera, frame, previous
  let settings = initial
  let time = 3.8
  const current = { ...settings }
  let spacing = 1
  let slowFrames = 0
  const splashes = new Float32Array(16)
  let drop = 0
  // Keep the moon's placement relative to the visible sky through resizes.
  let moonX = 0.5
  let elevation = 0.54
  let dragId = null
  const moon = new Float32Array(3)

  function placeMoon(x, y) {
    if (!camera) return
    const [aspect, focal, horizon] = camera
    const radius = Math.min(0.035, aspect * 0.055)
    const pad = radius * 1.25
    moonX = Math.min(1 - pad / aspect, Math.max(pad / aspect, x))
    elevation = Math.min(1 - pad / horizon, Math.max(pad / horizon, y))
    // Inverse of the projection in waves.glsl. The same ray lights every pass.
    moon[0] = ((moonX - 0.5) * aspect) / focal
    moon[1] = (elevation * horizon) / focal
    moon[2] = radius
    requestDraw()
  }

  function moonKeys(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input')) return
    const step = event.shiftKey ? 0.06 : 0.015
    switch (event.key) {
      case 'ArrowLeft':
        placeMoon(moonX - step, elevation)
        break
      case 'ArrowRight':
        placeMoon(moonX + step, elevation)
        break
      case 'ArrowDown':
        placeMoon(moonX, elevation - step * 2)
        break
      case 'ArrowUp':
        placeMoon(moonX, elevation + step * 2)
        break
      case 'Home':
        placeMoon(0.5, 0.54)
        break
      default:
        return
    }
    event.preventDefault()
  }

  function draw(now) {
    frame = null
    if (!renderer || document.hidden) return
    const seconds = (now - (previous ?? now)) / 1000
    const dt = Math.min(0.15, seconds)
    previous = now
    // Wait for sustained slow frames so shader compilation and single
    // long frames on resize do not lower detail on a fast device.
    if (!settings.paused && spacing < 3) {
      slowFrames = seconds > 0.04 ? slowFrames + 1 : Math.max(0, slowFrames - 2)
      if (slowFrames >= 10) {
        spacing = seconds > 0.085 ? 3 : spacing + 1
        resize()
      }
    }
    for (const key of ['speed', 'height', 'mesh', 'light']) {
      const difference = settings[key] - current[key]
      if (Math.abs(difference) < 0.001 || settings.paused) {
        current[key] = settings[key]
      } else {
        current[key] += difference * (1 - Math.exp(-dt * 4.6))
      }
    }
    if (!settings.paused) {
      const elapsed = dt * current.speed * 0.42
      time += elapsed
      for (let i = 0; i < splashes.length; i += 4) {
        splashes[i + 2] += elapsed
        splashes[i + 3] *= Math.exp(-elapsed * 1.6)
        if (splashes[i + 3] < 0.001) splashes[i + 3] = 0
      }
    }
    renderer.render(time, current, splashes, moon)
    if (!settings.paused) requestDraw()
    else previous = null
  }

  function requestDraw() {
    if (frame == null) frame = requestAnimationFrame(draw)
  }

  function resize() {
    if (!renderer) return
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    slowFrames = 0
    const budget = spacing === 1 ? 3200000 : spacing === 2 ? 1250000 : 510000
    const scale = Math.min(2, devicePixelRatio, Math.sqrt(budget / (w * h)))
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    camera = renderer.resize(canvas.width, canvas.height, spacing)
    canvas.parentElement.style.setProperty('--horizon', camera[2] * 100 + '%')
    placeMoon(moonX, elevation)
  }

  function pointerMove(event) {
    if (!camera) return
    const y = 1 - event.clientY / (canvas.clientHeight * camera[2])
    if (event.pointerId === dragId) {
      placeMoon(event.clientX / canvas.clientWidth, y)
      canvas.style.cursor = 'grabbing'
    } else {
      canvas.style.cursor = y > 0 ? 'grab' : ''
    }
  }

  function pointerDown(event) {
    if (!camera || !event.isPrimary || event.button !== 0) return
    const [aspect, focal, horizon, eye] = camera
    const y = event.clientY / canvas.clientHeight - horizon
    if (y <= 0) {
      dragId = event.pointerId
      canvas.setPointerCapture(dragId)
      pointerMove(event)
      return
    }
    if (settings.paused || y < 0.075) return
    const z = (eye * focal) / y
    const x = ((event.clientX / canvas.clientWidth - 0.5) * aspect * z) / focal
    splashes.set([x, z, 0, 0.23], drop)
    drop = (drop + 4) % splashes.length
  }

  function endDrag(event) {
    if (event.pointerId !== dragId) return
    dragId = null
    pointerMove(event)
  }

  function start() {
    try {
      renderer = createRenderer(gl)
      resize()
      onError(null)
    } catch (error) {
      console.error(error)
      onError(
        'The ocean could not be drawn. Try reloading the page with hardware acceleration enabled.',
      )
    }
  }

  function lost(event) {
    event.preventDefault()
    renderer = null
  }
  function visibility() {
    previous = null
    if (!document.hidden) requestDraw()
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', start)
  canvas.addEventListener('pointerdown', pointerDown)
  canvas.addEventListener('pointermove', pointerMove)
  canvas.addEventListener('lostpointercapture', endDrag)
  window.addEventListener('keydown', moonKeys)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', visibility)
  start()
  return {
    update(next) {
      settings = next
      requestDraw()
    },
    destroy() {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', start)
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('pointermove', pointerMove)
      canvas.removeEventListener('lostpointercapture', endDrag)
      window.removeEventListener('keydown', moonKeys)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', visibility)
      renderer?.dispose()
    },
  }
}
