import { geometry, rippleMap, createWaves } from './geometry.js'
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

function target(gl) {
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
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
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
  const atmosphere = program(gl, screen, sky)
  const waveData = createWaves()
  const normals = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, normals)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 128, 128, 0, gl.RG, gl.UNSIGNED_BYTE, rippleMap(128))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.generateMipmap(gl.TEXTURE_2D)

  // Multisampling is important for the fine, translucent filaments. Only
  // the two geometry passes need it. The glow is blurred at quarter scale.
  const ocean = gl.createFramebuffer()
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES))
  gl.bindFramebuffer(gl.FRAMEBUFFER, ocean)
  const rgba = gl.createRenderbuffer()
  const depth = gl.createRenderbuffer()
  gl.bindRenderbuffer(gl.RENDERBUFFER, rgba)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rgba)
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
  const image = target(gl)
  const skyline = target(gl)
  const halfBlur = target(gl)
  const blurImage = target(gl)
  let sea, net, width, height, skyHeight, smallW, smallH, camera, span, spacing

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
    const required = Math.ceil((aspect / (2 * focal) + 0.22) * 8) / 8
    if (span !== required || spacing !== step) {
      span = required
      spacing = step
      sea?.dispose()
      net?.dispose()
      sea = grid(gl, span, true, spacing)
      net = grid(gl, span, false, spacing)
    }
    for (const [buffer, format] of [
      [rgba, gl.RGBA8],
      [depth, gl.DEPTH_COMPONENT24],
    ]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h)
    }
    image.resize(w, h)
    halfBlur.resize(smallW, smallH)
    blurImage.resize(smallW, smallH)
    return camera
  }

  function render(time, settings, splashes, moon) {
    const data = waveData(time)
    function wavePass(pass) {
      gl.useProgram(pass.id)
      gl.uniform4fv(pass.waves, data)
      gl.uniform4fv(pass.splashes, splashes)
      gl.uniform4fv(pass.camera, camera)
      gl.uniform3fv(pass.moon, moon)
      gl.uniform1f(pass.height, settings.height)
      gl.uniform1f(pass.light, settings.light)
    }
    // The visible sky doubles as a reflection map for the water.
    gl.bindFramebuffer(gl.FRAMEBUFFER, skyline.frame)
    gl.viewport(0, 0, width, skyHeight)
    gl.useProgram(atmosphere.id)
    gl.uniform4fv(atmosphere.camera, camera)
    gl.uniform3fv(atmosphere.moon, moon)
    gl.uniform1f(atmosphere.time, time)
    gl.uniform1f(atmosphere.light, settings.light)
    gl.uniform1f(atmosphere.height, settings.height)
    gl.uniform2f(atmosphere.resolution, width, skyHeight)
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
    gl.uniform1i(finish.sky, 2)
    gl.uniform1f(finish.horizon, camera[2])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  function dispose() {
    sea?.dispose()
    net?.dispose()
    gl.deleteTexture(normals)
    gl.deleteFramebuffer(ocean)
    gl.deleteRenderbuffer(depth)
    gl.deleteRenderbuffer(rgba)
    for (const pass of [water, lines, mist, soften, finish, atmosphere]) gl.deleteProgram(pass.id)
    for (const layer of [image, skyline, halfBlur, blurImage]) layer.dispose()
  }
  return { render, resize, dispose }
}
