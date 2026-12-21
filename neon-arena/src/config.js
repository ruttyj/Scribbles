// ============================================================
//  NEON ARENA — config & shared constants
// ============================================================
export const CFG = {
  arena: { w: 120, h: 80 },          // world units; wrap happens at these bounds
  camera: { fov: 46, tilt: 0.62, dist: 96 },
  player: {
    speed: 26, boost: 44, turn: 3.4,
    hp: 100, fireRate: 0.16, dmg: 12, projSpeed: 78,
    radius: 1.6, drag: 4.2,
  },
  enemy: {
    grunt:  { hp: 34,  speed: 15, turn: 1.9, fireRate: 1.15, dmg: 7,  projSpeed: 58, radius: 1.5, score: 100, color: 0xff3355 },
    runner: { hp: 20,  speed: 26, turn: 2.6, fireRate: 0.8,  dmg: 5,  projSpeed: 66, radius: 1.2, score: 150, color: 0xffaa22 },
    tank:   { hp: 120, speed: 9,  turn: 1.1, fireRate: 2.2,  dmg: 18, projSpeed: 48, radius: 2.2, score: 400, color: 0xaa44ff },
  },
  waves: { baseCount: 5, perWave: 2, spawnDelay: 2.2 },
  // static arena props: type is 'pillar' | 'rock' | 'crate' (arena is 120 x 80, center kept clear)
  obstacles: [
    // hex pillars — inner ring + edge gates
    { type: 'pillar', x: -20, z: -14 },
    { type: 'pillar', x: 20, z: -14 },
    { type: 'pillar', x: -20, z: 14 },
    { type: 'pillar', x: 20, z: 14 },
    { type: 'pillar', x: -42, z: 0 },
    { type: 'pillar', x: 42, z: 0 },
    // crystal clusters — corners
    { type: 'rock', x: -34, z: -26 },
    { type: 'rock', x: 34, z: -26 },
    { type: 'rock', x: -34, z: 26 },
    { type: 'rock', x: 34, z: 26 },
    // cargo crates — mid lanes
    { type: 'crate', x: 0, z: -30 },
    { type: 'crate', x: 0, z: 30 },
    { type: 'crate', x: -11, z: 0 },
    { type: 'crate', x: 11, z: 0 },
  ],
  fx: { maxParticles: 4000, bloom: { strength: 1.15, radius: 0.55, threshold: 0.32 } },
};

export const COLORS = {
  bg: 0x05070f,
  fog: 0x070a18,
  playerHull: 0x18e0ff,
  playerGlow: 0x00ffff,
  enemyGlow: 0xff3355,
  grid: 0x1a2f55,
  gridAccent: 0x2a4a88,
  obstacle: 0x22304d,
  obstacleEdge: 0x3d5a99,
};