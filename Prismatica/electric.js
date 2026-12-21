// Weld the triangle corners so a discharge can continue onto adjacent edges.
function buildNetwork(random) {
    const sphere = new THREE.IcosahedronGeometry(1, 7);
    const positions = sphere.attributes.position;
    const nodes = new Map();

    function corner(index) {
        const point = new THREE.Vector3().fromBufferAttribute(positions, index);
        const key = point.toArray().map(value => Math.round(value * 10000)).join(',');
        if (!nodes.has(key)) {
            point.x += .072 * (random() - .5);
            point.y += .072 * (random() - .5);
            point.z += .072 * (random() - .5);
            nodes.set(key, { point: point.normalize(), neighbors: new Set() });
        }
        return nodes.get(key);
    }

    for (let i = 0; i < positions.count; i += 3) {
        const face = [corner(i), corner(i + 1), corner(i + 2)];
        for (let j = 0; j < 3; j++) {
            const a = face[j];
            const b = face[(j + 1) % 3];
            a.neighbors.add(b);
            b.neighbors.add(a);
        }
    }
    sphere.dispose();
    return [...nodes.values()];
}

function nextNode(previous, node, random) {
    const incoming = node.point.clone().sub(previous.point).normalize();
    let bestScore = -Infinity;
    let best;
    for (const neighbor of node.neighbors) {
        const direction = neighbor.point.clone().sub(node.point).normalize();
        const score = direction.dot(incoming) + .85 * random();
        if (score > bestScore) {
            best = neighbor;
            bestScore = score;
        }
    }
    return best;
}

function buildConductors() {
    const random = THREE.MathUtils.seededRandom;
    random(732);
    const nodes = buildNetwork(random);
    const positions = [];
    const tangents = [];
    const samples = [];
    const signals = [];
    const indices = [];

    // Track distance along each branch in units of the average mesh edge.
    // Forks inherit the parent's distance, so the pulse splits without a jump.
    function addEdge(start, end, distance, seed, depth, taper) {
        const tangent = end.clone().sub(start);
        const length = tangent.length() * 6.7;
        const subdivisions = Math.max(3, Math.ceil(length * 11));
        const point = new THREE.Vector3();
        tangent.normalize();
        for (let i = 0; i <= subdivisions; i++) {
            const index = positions.length / 3;
            const t = i / subdivisions;
            point.lerpVectors(start, end, t).normalize();
            for (const side of [-1, 1]) {
                positions.push(point.x, point.y, point.z);
                tangents.push(tangent.x, tangent.y, tangent.z);
                samples.push(t, taper * t);
                signals.push(distance + length * t, side, seed, depth);
            }
            if (i < subdivisions) {
                indices.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
            }
        }
        return distance + length;
    }

    // Subdivide a fork into two shorter tributaries on the tangent plane.
    function branch(root, direction, distance, seed, depth) {
        const step = .139 * Math.pow(.59, depth - 1) * (.83 + .32 * random());
        let point = root;
        for (let i = 0; i < 3; i++) {
            direction.projectOnPlane(point).normalize();
            direction.applyAxisAngle(point, (random() - .5) * .68);
            const end = point.clone().addScaledVector(direction, step).normalize();
            distance = addEdge(point, end, distance, seed, depth, i === 2 ? 1 : 0);
            point = end;
            if (i === 1 && depth < 3) {
                for (const side of [-1, 1]) {
                    const child = direction.clone().applyAxisAngle(point, side * (.43 + .4 * random()));
                    branch(point, child, distance, seed, depth + 1);
                }
            }
        }
    }

    for (let path = 0; path < 64; path++) {
        const seed = random();
        let node = nodes[Math.floor(random() * nodes.length)];
        const neighbors = [...node.neighbors];
        let previous = neighbors[Math.floor(random() * neighbors.length)];
        let distance = 0;
        for (let step = 0; step < 15; step++) {
            const next = nextNode(previous, node, random);
            if (step % 4 === 2) {
                const direction = next.point.clone().sub(node.point);
                const side = random() > .5 ? 1 : -1;
                direction.applyAxisAngle(node.point, side * (.56 + random() * .53));
                branch(node.point, direction, distance, seed, 1);
            }
            distance = addEdge(node.point, next.point, distance, seed, 0, step === 14 ? 1 : 0);
            previous = node;
            node = next;
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('direction', new THREE.Float32BufferAttribute(tangents, 3));
    geometry.setAttribute('signal', new THREE.Float32BufferAttribute(signals, 4));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(samples, 2));
    geometry.setIndex(indices);
    return geometry;
}

const electricVertex = /* glsl */ `
attribute vec3 direction;
attribute vec4 signal;
uniform mat3 orientation;
uniform vec2 viewport;
uniform vec2 center;
uniform float radius;
uniform float flowTime;
varying vec4 pathData;
varying vec3 surface;
varying vec2 branchPoint;

// A shared velocity field carries every junction with its branches. The
// smaller ripples travel faster than the sweeping motion of the whole arc.
vec3 advect(vec3 point, float time) {
    vec3 swirl = sin(4.7 * point.yzx + time + .78 * cos(point.zxy * 5. - time));
    vec3 filament = sin(19. * point.zxy + 2. * swirl - time * 3.);
    vec3 spark = sin(82. * point.yzx + 2. * filament + time * 9.);
    return normalize(point + .063 * swirl + .013 * filament + .0038 * spark);
}

void main() {
    vec3 point = advect(position, flowTime);
    surface = point * orientation;
    vec3 tangent = direction - point * dot(point, direction);
    vec2 projected = (tangent * orientation).xy;
    vec2 perpendicular = normalize(vec2(-projected.y, projected.x));
    float width = max(6., radius * .038) * (1. - .14 * signal.w);
    vec2 screen = center + surface.xy * radius + perpendicular * signal.y * width;
    pathData = vec4(signal.x, signal.y * width, signal.zw);
    branchPoint = uv;
    gl_Position = vec4(2. * screen / viewport - 1., 0., 1.);
}
`;

const electricFragment = /* glsl */ `
uniform float flowTime;
uniform float radius;
uniform float radiance;
uniform float fractals;
uniform float dispersion;
uniform vec3 palette[6];
uniform float flow;
uniform float age;
uniform vec3 impact;
uniform vec2 pointer;
uniform float focus;
varying vec4 pathData;
varying vec3 surface;
varying vec2 branchPoint;

void main() {
    float along = pathData.x;
    float seed = pathData.z;
    float depth = pathData.w;
    float branch = smoothstep(depth - 1., depth, fractals * 3.);
    float visible = smoothstep(.02, .38, surface.z) * smoothstep(.17, .44, length(surface.xy));
    float figure = length(vec2(surface.x, max(0., abs(surface.y + .31) - .22)));
    visible *= smoothstep(.115, .2, figure) * branch * (1. - branchPoint.y);
    if (visible <= 0.) {
        discard;
    }

    float phase = flowTime * (7.8 + 4.6 * seed) + seed * 22.;
    float head = mod(phase + .47 * sin(phase * .87), 22.);
    float lag = head - along;
    float cycle = smoothstep(0., .42, head) * (1. - smoothstep(18., 22., head));
    float wake = smoothstep(-.54, .05, lag) * exp(-max(lag, 0.) * (.52 - .25 * flow));
    float spark = exp(-abs(lag) * 3.6);
    float echo = exp(-abs(lag - 1.84) * 3.);
    float junction = min(branchPoint.x, 1. - branchPoint.x);
    float flash = exp(-junction * 11.) * wake;
    float pulse = exp(-14. * abs(length(surface - impact) - age * 1.34) - age);
    float hover = focus * exp(-16. * dot(surface.xy - pointer, surface.xy - pointer));
    float current = cycle * (.91 * wake + .83 * spark + .38 * echo + .56 * flash);
    current += .047 + .74 * pulse + .25 * hover;

    float width = max(.61, radius * .0035) * (1. - .16 * depth);
    float pixel = abs(pathData.y) / width;
    float core = exp(-pixel * pixel);
    float glow = exp(-pixel * .46) * (1. - smoothstep(4., 9., pixel));
    vec3 tint = mix(palette[2], palette[4], smoothstep(.34, .68, seed));
    vec3 light = vec3(core) + glow * (.41 + cycle * (flash + .6 * spark)) * mix(vec3(1.), tint, dispersion);
    float energy = current * visible * (.54 + radiance) * exp(-.36 * depth);
    gl_FragColor = vec4(light * energy, 1.);
}
`;
function createElectricShell(uniforms) {
    const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: electricVertex,
        fragmentShader: electricFragment,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false
    });
    material.forceSinglePass = true;
    const shell = new THREE.Mesh(buildConductors(), material);
    shell.frustumCulled = false;
    return shell;
}
