// A fixed seed keeps pauses, resizes and screen rotations reproducible.
function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Wavelength (metres), direction (degrees off the line of sight), and phase.
const spectrum = [
  [11.8, 28, 1],
  [8.7, -35, 4],
  [7.1, 9, 5.2],
  [5.9, -13, 2.4],
  [5.2, 65, 4],
  [4.7, -51, 1.4],
  [4.1, 22, 2],
  [3.8, -23, 0.7],
  [3.1, 47, 1.9],
  [2.72, -74, 1],
  [2.46, -7, 4],
  [2.14, 26, 5],
  [1.86, -33, 4],
  [1.61, 50, 0.2],
  [1.41, -18, 1],
  [1.28, 12, 2.3],
  [1.09, -59, 5.1],
  [0.98, 29, 2.8],
  [0.83, -22, 4.2],
  [0.69, 7, 0.5],
  [0.57, 39, 3],
  [0.45, -36, 5.8],
  [0.34, 14, 3.9],
  [0.26, -15, 2.5],
]

export function createWaves() {
  const data = new Float32Array(spectrum.length * 4)
  const frequencies = spectrum.map(([length, direction], i) => {
    const k = (2 * Math.PI) / length
    const theta = (direction * Math.PI) / 180
    data.set([k * Math.sin(theta), k * Math.cos(theta), 0.022 * length ** 1.1], i * 4)
    return Math.sqrt(9.81 * k)
  })
  return (time) => {
    for (let i = 0; i < spectrum.length; i++) {
      data[i * 4 + 3] = (time * frequencies[i] + spectrum[i][2]) % (2 * Math.PI)
    }
    return data
  }
}

// Perspective spacing puts most vertices in the foreground. Each thread
// layer has independent jitter, depth and connectivity to avoid a regular grid.
export function geometry(span, surface, spacing) {
  const vertices = []
  const indices = []
  const random = randomSequence(237826)
  function layer(dx, dz, end, depth, intensity, links) {
    dx *= spacing
    dz *= spacing
    const cols = Math.ceil((2 * span) / dx)
    const row = cols + 1
    const start = vertices.length / 4
    for (let z = 2.4; z < end; z *= 1 + dz) {
      for (let x = 0; x <= cols; x++) {
        const at = vertices.length / 4
        const jitterX = surface ? 0 : (random() - 0.5) * 1.35
        const jitterZ = surface ? 0 : (random() - 0.5) * (depth < 0.03 ? 0.46 : 1.42)
        const distance = z * (1 + dz * jitterZ)
        vertices.push(
          (x + jitterX - cols / 2) * dx * distance,
          distance,
          surface ? 0 : depth * random() ** 2,
          surface ? 0 : intensity * (0.18 + 1.5 * random() ** 3),
        )
        if (x === 0 || at < start + row) continue
        if (surface) {
          indices.push(at, at - 1, at - row, at - row, at - 1, at - row - 1)
        } else {
          indices.push(at, at - 1)
          if (random() < links) indices.push(at, at - row)
          if (random() < links) {
            if (random() > 0.5) indices.push(at, at - row - 1)
            else indices.push(at - 1, at - row)
          }
        }
      }
    }
  }

  if (surface) {
    layer(0.004, 0.009, 560, 0, 0, 0)
  } else {
    layer(0.006, 0.005, 45, 0.022, 0.138, 0.1)
    layer(0.012, 0.016, 85, 0.053, 0.15, 0.42)
    layer(0.021, 0.029, 65, 0.16, 0.2, 0.85)
    layer(0.036, 0.046, 46, 0.48, 0.26, 0.97)
    layer(0.069, 0.091, 33, 1.18, 0.39, 0.97)
  }

  return { nodes: new Float32Array(vertices), indices: new Uint32Array(indices) }
}

// A tile of short waves used only for the normal map. Integer frequencies
// make opposite edges join smoothly at every mip level.
export function rippleMap(size) {
  const rng = randomSequence(408)
  const pixels = new Float32Array(size * size * 2)
  for (let i = 0; i < 60; i++) {
    const x = Math.round((rng() - 0.5) * 24)
    const z = Math.round(rng() * 13) + 1
    const phase = rng() * Math.PI * 2
    const k = (2 * Math.PI) / size
    for (let j = 0; j < size * size; j++) {
      const wave = Math.sin((x * (j % size) + z * Math.floor(j / size)) * k + phase)
      pixels[j * 2] += x * wave
      pixels[j * 2 + 1] += z * wave
    }
  }
  return Uint8Array.from(pixels, (n) => Math.min(255, Math.max(0, 128 + n * 0.82)))
}

// --- Cloud noise -------------------------------------------------------------

// Read a random lattice as smooth noise, wrapping at the edges of the tile.
function valueNoise(lattice, cells, x, y, z) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const z0 = Math.floor(z)
  let total = 0
  for (let corner = 0; corner < 8; corner++) {
    const cx = x0 + (corner & 1)
    const cy = y0 + ((corner >> 1) & 1)
    const cz = z0 + (corner >> 2)
    const wx = 1 - Math.abs(x - cx)
    const wy = 1 - Math.abs(y - cy)
    const wz = 1 - Math.abs(z - cz)
    const weight = (wx * wy * wz) ** 2 * (3 - 2 * wx) * (3 - 2 * wy) * (3 - 2 * wz)
    total += weight * lattice[((cz % cells) * cells + (cy % cells)) * cells + (cx % cells)]
  }
  return total
}

// Distance to the nearest feature point, inverted to give rounded billows.
function cellNoise(points, cells, x, y, z) {
  let nearest = 1
  for (let cz = Math.floor(z) - 1; cz <= Math.floor(z) + 1; cz++) {
    for (let cy = Math.floor(y) - 1; cy <= Math.floor(y) + 1; cy++) {
      for (let cx = Math.floor(x) - 1; cx <= Math.floor(x) + 1; cx++) {
        const row = ((cz + cells) % cells) * cells + ((cy + cells) % cells)
        const at = (row * cells + ((cx + cells) % cells)) * 3
        const dx = cx + points[at] - x
        const dy = cy + points[at + 1] - y
        const dz = cz + points[at + 2] - z
        nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz)
      }
    }
  }
  return 1 - Math.sqrt(nearest)
}

// A tiling volume with fractal noise in red and cellular billows in green.
export function cloudNoise(size) {
  const random = randomSequence(9157)
  const octaves = [4, 8, 16].map((cells, i) => ({
    cells,
    weight: 4 / 7 / 2 ** i,
    lattice: Float32Array.from({ length: cells ** 3 }, random),
    points: Float32Array.from({ length: cells ** 3 * 3 }, random),
  }))
  const voxels = new Uint8Array(size ** 3 * 2)
  let at = 0
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let smooth = 0
        let billow = 0
        for (const { cells, weight, lattice, points } of octaves) {
          const scale = cells / size
          smooth += weight * valueNoise(lattice, cells, x * scale, y * scale, z * scale)
          billow += weight * cellNoise(points, cells, x * scale, y * scale, z * scale)
        }
        voxels[at++] = smooth * 255
        voxels[at++] = billow * 255
      }
    }
  }
  return voxels
}
