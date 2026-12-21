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
    const ends = [];
    const samples = [];
    const signals = [];
    const indices = [];

    // Two sides per sample give the fragment shader room for a soft halo.
    function addEdge(start, end, step, seed, strength) {
        const subdivisions = 12;
        for (let i = 0; i <= subdivisions; i++) {
            const index = positions.length / 3;
            for (const side of [-1, 1]) {
                positions.push(...start.point.toArray());
                samples.push(i / subdivisions, 0);
                ends.push(...end.point.toArray());
                signals.push(step + i / subdivisions, side, seed, strength);
            }
            if (i < subdivisions) {
                indices.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
            }
        }
    }

    for (let path = 0; path < 112; path++) {
        const seed = random();
        let node = nodes[Math.floor(random() * nodes.length)];
        const neighbors = [...node.neighbors];
        let previous = neighbors[Math.floor(random() * neighbors.length)];
        for (let step = 0; step < 11; step++) {
            const next = nextNode(previous, node, random);
            addEdge(node, next, step, seed, 1);
            if (step === 4 || step === 7) {
                const fork = [...node.neighbors].find(other => other !== previous && other !== next);
                addEdge(node, fork, step, seed, .68);
                addEdge(fork, nextNode(node, fork, random), step + 1, seed, .42);
            }
            previous = node;
            node = next;
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('endpoint', new THREE.Float32BufferAttribute(ends, 3));
    geometry.setAttribute('signal', new THREE.Float32BufferAttribute(signals, 4));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(samples, 2));
    geometry.setIndex(indices);
    return geometry;
}

const electricVertex = /* glsl */ `
attribute vec3 endpoint;
attribute vec4 signal;
uniform mat3 orientation;
uniform vec2 viewport;
uniform vec2 center;
uniform float radius;
uniform float flowTime;
varying vec4 pathData;
varying vec3 surface;

void main() {
    float t = uv.x;
    vec3 point = normalize(mix(position, endpoint, t));
    vec3 tangent = normalize(endpoint - position);
    vec3 lateral = cross(point, tangent);
    float noise = dot(point, vec3(127., 331., 213.));
    float flutter = sin(noise + flowTime * 26.) + .5 * sin(2.7 * noise - flowTime * 43.);
    float bow = sin(noise * .07 + flowTime * 6.);
    // Pin the ends to their shared vertex, including at forks.
    float offset = 4. * t * (1. - t) * (.011 * bow + .004 * flutter);
    surface = normalize(point + lateral * offset) * orientation;
    vec2 direction = (tangent * orientation).xy;
    vec2 perpendicular = normalize(vec2(-direction.y, direction.x));
    float width = max(5., radius * .025);
    vec2 screen = center + surface.xy * radius + perpendicular * signal.y * width;
    pathData = vec4(signal.x, signal.y * width, signal.zw);
    gl_Position = vec4(2. * screen / viewport - 1., 0., 1.);
}
`;

const electricFragment = /* glsl */ `
uniform float flowTime;
uniform float radius;
uniform float radiance;
uniform float flow;
uniform float age;
uniform vec3 impact;
uniform vec2 pointer;
uniform float focus;
varying vec4 pathData;
varying vec3 surface;

void main() {
    float along = pathData.x;
    float seed = pathData.z;
    float head = mod(flowTime * (9. + 7. * seed) + seed * 18., 18.);
    float lag = head - along;
    float trail = smoothstep(-.23, .04, lag) * exp(-max(lag, 0.) * (.95 - .7 * flow));
    float spark = exp(-abs(lag) * 5.);
    float junction = abs(fract(along + .5) - .5);
    float flash = exp(-junction * 13.) * trail;
    float pulse = exp(-17. * abs(length(surface - impact) - age * 1.34) - age);
    float hover = focus * exp(-16. * dot(surface.xy - pointer, surface.xy - pointer));
    float current = .043 + .92 * trail + .63 * spark + .6 * flash + .72 * pulse + .14 * hover;

    float pixel = abs(pathData.y);
    float width = max(.55, radius * .0026);
    float core = exp(-pow(pixel / width, 2.));
    float glow = exp(-pixel / (width * 3.4)) * (1. - smoothstep(3., 8., pixel / width));
    float flux = current * (core + glow * (.32 + .54 * flash + .49 * spark));
    float visible = smoothstep(.03, .32, surface.z) * smoothstep(.2, .53, length(surface.xy));
    float figure = length(vec2(surface.x, max(0., abs(surface.y + .31) - .22)));
    visible *= smoothstep(.105, .2, figure);
    gl_FragColor = vec4(vec3(flux * visible * pathData.w * (.47 + radiance)), 1.);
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


