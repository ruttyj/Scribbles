import { geometry, rippleMap, cloudNoise, createWaves } from './geometry.js'
import waves from './waves.glsl'
import mesh from './mesh.glsl'
import spray from './spray.glsl'
import droplet from './droplet.glsl'
import surface from './surface.glsl'
import threads from './threads.glsl'
import screen from './screen.glsl'
import blur from './blur.glsl'
import scene from './scene.glsl'
import sky from './sky.glsl'
import atmosphere from './atmosphere.glsl'
import clouds from './clouds.glsl'
import backdrop from './backdrop.glsl'

// Scattering per kilometre at sea level. The air is thinner than on Earth and
// the moon bluer, so the night stays cool until the moon nears the horizon.
const RAYLEIGH = [0.0021, 0.0062, 0.0142]
const MIE = 0.0017
const MOON_TINT = [0.92, 1.26, 1.95]
const AIR_WIDTH = 96
const AIR_HEIGHT = 64
const SKY_GAIN = 1.5
// Indexed by mesh spacing, so slow devices also march fewer steps.
const CLOUD_STEPS = [0, 36, 24, 16]

// Moonlight left after crossing the air. Matches airMass and SCALE_HEIGHT in
// atmosphere.glsl for a viewer at sea level.
function moonlightAt(moon, light) {
  const rise = moon[1] / Math.hypot(moon[0], moon[1], 1)
  const airMass = 1 / (rise + 0.025 * Math.exp(-11 * rise))
  return MOON_TINT.map(
    (tint, i) => light * tint * Math.exp(-airMass * (8 * RAYLEIGH[i] + 1.2 * MIE)),
  )
}

function program(gl, vertex, fragment) {
  const result = gl.createProgram()
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader))
    }
    gl.attachShader(result, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(result)
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(result))
  }
  const uniforms = {}
  for (let i = 0; i < gl.getProgramParameter(result, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(result, i)
    uniforms[name.split('[')[0]] = gl.getUniformLocation(result, name)
  }
  return { id: result, ...uniforms }
}

function grid(gl, span, solid, spacing) {
  const { nodes, indices } = geometry(span, solid, spacing)
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  const positions = gl.createBuffer()
  const elements = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, positions)
  gl.bufferData(gl.ARRAY_BUFFER, nodes, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  const count = indices.length
  return {
    draw() {
      gl.bindVertexArray(vao)
      gl.drawElements(solid ? gl.TRIANGLES : gl.LINES, count, gl.UNSIGNED_INT, 0)
      gl.bindVertexArray(null)
    },
    dispose() {
      gl.deleteVertexArray(vao)
      gl.deleteBuffer(positions)
      gl.deleteBuffer(elements)
    },
  }
}

function target(gl, format, type) {
  const frame = gl.createFramebuffer()
  const texture = gl.createTexture()
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  return {
    frame,
    texture,
    resize(width, height) {
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, gl.RGBA, type, null)
    },
    dispose() {
      gl.deleteFramebuffer(frame)
      gl.deleteTexture(texture)
    },
  }
}

export function createRenderer(gl) {
  const water = program(gl, waves + mesh, surface)
  const lines = program(gl, waves + mesh, threads)
  const mist = program(gl, waves + spray, droplet)
  const soften = program(gl, screen, blur)
  const finish = program(gl, screen, scene)
  const air = program(gl, screen, atmosphere)
  const cover = program(gl, screen, clouds)
  const heavens = program(gl, screen, sky)
  const behind = program(gl, screen, backdrop)
  // Half floats hold linear radiance above one. Without them, 8-bit targets
  // still draw every effect but clip the brightest highlights.
  const hdr =
    gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
  const format = hdr ? gl.RGBA16F : gl.RGBA8
  const type = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE
  const waveData = createWaves()
  const normals = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, normals)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 128, 128, 0, gl.RG, gl.UNSIGNED_BYTE, rippleMap(128))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.generateMipmap(gl.TEXTURE_2D)
  const cloudVolume = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_3D, cloudVolume)
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, 64, 64, 64, 0, gl.RG, gl.UNSIGNED_BYTE, cloudNoise(64))
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)

  // Multisampling is important for the fine, translucent filaments. Only
  // the two geometry passes need it. The glow is blurred at quarter scale.
  const ocean = gl.createFramebuffer()
  const sampleCounts = gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES)
  const samples = sampleCounts.find((count) => count <= 4) ?? 0
  gl.bindFramebuffer(gl.FRAMEBUFFER, ocean)
  const rgba = gl.createRenderbuffer()
  const depth = gl.createRenderbuffer()
  gl.bindRenderbuffer(gl.RENDERBUFFER, rgba)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rgba)
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
  const image = target(gl, format, type)
  const airLight = target(gl, format, type)
  const cloudBank = target(gl, format, type)
  const skyline = target(gl, format, type)
  const halfBlur = target(gl, format, type)
  const blurImage = target(gl, format, type)
  airLight.resize(AIR_WIDTH, AIR_HEIGHT)
  let sea, net, width, height, skyHeight, cloudW, cloudH, smallW, smallH, camera, span, spacing

  function resize(w, h, step) {
    width = w
    height = h
    smallW = Math.ceil(w / 4)
    smallH = Math.ceil(h / 4)
    const aspect = w / h
    const wide = Math.max(0, Math.min(1, (aspect - 0.55) / 1.05))
    // Bound the field of view, including during very shallow window resizes.
    const focal = Math.max(0.72 + 0.36 * wide, aspect / 3.8)
    camera = [aspect, focal, 0.295 + 0.047 * wide, 4.1]
    skyHeight = Math.ceil(h * camera[2])
    skyline.resize(w, skyHeight)
    cloudW = Math.ceil(w / 3)
    cloudH = Math.ceil(skyHeight / 3)
    cloudBank.resize(cloudW, cloudH)
    const required = Math.ceil((aspect / (2 * focal) + 0.22) * 8) / 8
    if (span !== required || spacing !== step) {
      span = required
      spacing = step
      sea?.dispose()
      net?.dispose()
      sea = grid(gl, span, true, spacing)
      net = grid(gl, span, false, spacing)
    }
    for (const [buffer, storage] of [
      [rgba, format],
      [depth, gl.DEPTH_COMPONENT24],
    ]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, storage, w, h)
    }
    image.resize(w, h)
    halfBlur.resize(smallW, smallH)
    blurImage.resize(smallW, smallH)
    return camera
  }

  function render(time, settings, splashes, moon) {
    const data = waveData(time)
    const moonlight = moonlightAt(moon, settings.light)
    function wavePass(pass) {
      gl.useProgram(pass.id)
      gl.uniform4fv(pass.waves, data)
      gl.uniform4fv(pass.splashes, splashes)
      gl.uniform4fv(pass.camera, camera)
      gl.uniform3fv(pass.moon, moon)
      gl.uniform1f(pass.height, settings.height)
      gl.uniform3fv(pass.moonlight, moonlight)
    }
    function skyPass(pass, frame, w, h) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.viewport(0, 0, w, h)
      gl.useProgram(pass.id)
      gl.uniform4fv(pass.camera, camera)
      gl.uniform3fv(pass.moon, moon)
    }
    gl.activeTexture(gl.TEXTURE0)
    skyPass(air, airLight.frame, AIR_WIDTH, AIR_HEIGHT)
    gl.uniform3fv(air.source, MOON_TINT.map((tint) => tint * settings.light * SKY_GAIN))
    gl.uniform3fv(air.rayleigh, RAYLEIGH)
    gl.uniform1f(air.mie, MIE)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    skyPass(cover, cloudBank.frame, cloudW, cloudH)
    gl.bindTexture(gl.TEXTURE_3D, cloudVolume)
    gl.uniform3fv(cover.moonlight, moonlight)
    gl.uniform1f(cover.time, time)
    gl.uniform1f(cover.height, settings.height)
    gl.uniform1i(cover.steps, CLOUD_STEPS[spacing])
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // The visible sky doubles as a reflection map for the water.
    skyPass(heavens, skyline.frame, width, skyHeight)
    gl.bindTexture(gl.TEXTURE_2D, airLight.texture)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, cloudBank.texture)
    gl.uniform1i(heavens.clouds, 1)
    gl.uniform3fv(heavens.rayleigh, RAYLEIGH)
    gl.uniform3fv(heavens.moonlight, moonlight)
    gl.uniform1f(heavens.time, time)
    gl.uniform2f(heavens.resolution, width, skyHeight)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, skyline.texture)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, normals)
    gl.bindFramebuffer(gl.FRAMEBUFFER, ocean)
    gl.viewport(0, 0, width, height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    wavePass(water)
    gl.uniform1f(water.mesh, settings.mesh)
    gl.uniform1i(water.sky, 2)
    gl.uniform1f(water.time, time)
    sea.draw()
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    if (settings.height > 0.27) {
      // Test spray against the opaque sea to hide droplets behind crests.
      wavePass(mist)
      gl.uniform1f(mist.time, time)
      gl.uniform1f(mist.pixelScale, height * camera[1])
      gl.depthMask(false)
      gl.drawArrays(gl.POINTS, 0, 6 * Math.ceil(3000 / spacing))
      gl.depthMask(true)
    }
    gl.disable(gl.DEPTH_TEST)
    if (settings.mesh > 0) {
      wavePass(lines)
      // Compensate for one-pixel lines thinning out on denser screens.
      const density = Math.min(1.65, (height * camera[1]) / 815) * Math.sqrt(spacing)
      gl.uniform1f(lines.mesh, settings.mesh * Math.max(0.62, density))
      net.draw()
    }
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, image.frame)
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)

    // Fill in the sky wherever the water left the image uncovered.
    gl.bindFramebuffer(gl.FRAMEBUFFER, image.frame)
    gl.useProgram(behind.id)
    gl.uniform1i(behind.sky, 2)
    gl.uniform1f(behind.horizon, camera[2])
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.BLEND)

    gl.useProgram(soften.id)
    gl.viewport(0, 0, smallW, smallH)
    gl.bindFramebuffer(gl.FRAMEBUFFER, halfBlur.frame)
    gl.bindTexture(gl.TEXTURE_2D, image.texture)
    gl.uniform2f(soften.stepSize, 1 / smallW, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, blurImage.frame)
    gl.bindTexture(gl.TEXTURE_2D, halfBlur.texture)
    gl.uniform2f(soften.stepSize, 0, 1 / smallH)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.useProgram(finish.id)
    gl.bindTexture(gl.TEXTURE_2D, image.texture)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, blurImage.texture)
    gl.uniform1i(finish.bloom, 1)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  function dispose() {
    sea?.dispose()
    net?.dispose()
    gl.deleteTexture(normals)
    gl.deleteTexture(cloudVolume)
    gl.deleteFramebuffer(ocean)
    gl.deleteRenderbuffer(depth)
    gl.deleteRenderbuffer(rgba)
    for (const pass of [water, lines, mist, soften, finish, air, cover, heavens, behind]) {
      gl.deleteProgram(pass.id)
    }
    for (const layer of [image, airLight, cloudBank, skyline, halfBlur, blurImage]) {
      layer.dispose()
    }
  }
  return { render, resize, dispose }
}
