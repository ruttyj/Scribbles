// Project the outer glass arches at the same screen center and pixel scale
// as the light field. The inner sphere remains clear of the outer meshes.
const vaultVertex = /* glsl */ `
uniform mat3 orientation;
uniform vec2 viewport;
uniform vec2 center;
uniform float radius;
uniform float flowTime;
uniform float shellSize;
uniform float layer;

varying vec3 local;
varying vec3 world;
varying vec3 eye;

void main() {
    local = position;
    float spin = flowTime * (-.028 - .046 * layer) + layer * .57 + 2.35;
    mat2 turn = mat2(cos(spin), sin(spin), -sin(spin), cos(spin));
    vec3 p = position;
    p.xz = turn * p.xz;
    // The same current displaces both sides of the glass.
    float tide = sin(p.x * 5. + flowTime) * cos(4. * p.z - flowTime * .8);
    world = shellSize * (1. + .076 * tide) * (p * orientation);
    const float distanceToEye = 6.;
    eye = vec3(0., 0., distanceToEye) - world;
    float w = eye.z;
    vec2 offset = 2. * center / viewport - 1.;
    vec2 projected = offset * w + 2. * radius * distanceToEye * world.xy / viewport;
    gl_Position = vec4(projected, 1.25 * w - 2.25, w);
}
`;

const vaultFragment = /* glsl */ `
uniform float layer;
uniform float shellSize;
uniform float fractals;
uniform float flowTime;
uniform float clockTime;
uniform float radiance;
uniform float dispersion;
uniform float warp;
uniform vec3 palette[6];
uniform vec2 center;
uniform vec2 pointer;
uniform float focus;
uniform float radius;
uniform float age;
uniform vec2 rippleOrigin;

varying vec3 local;
varying vec3 world;
varying vec3 eye;

${noiseShader}

float filament(float distance, float pixel) {
    return exp(-abs(distance) / max(.0001, pixel));
}

// Six equal spheres cut out the faces of an octahedron on the unit
// globe. Inversion in the sphere through the tangencies fills every
// remaining triangular opening with a smaller copy of the same cuts.
vec3 gasket(vec3 p, float pixel) {
    const float tangent = .70710678;
    float scale = 1.;
    float beads = 0.;
    float threads = 0.;
    float glass = 0.;
    for (int i = 0; i < 7; i++) {
        p = abs(p);
        float d = max(max(p.x, p.y), p.z) - tangent;
        float width = max(.0007, pixel * scale);
        float level = float(i);
        float fade = smoothstep(level - 1., level + 1., fractals * 7.);
        fade *= min(1., .024 / width);
        threads += fade * filament(d, width * .72);
        beads += fade * filament(d, .037) * (.5 + .5 * cos(31. * (p.x + p.z) - flowTime));
        glass += fade * smoothstep(-.13, .018, -d) * .32;
        if (d > .0 || width > .15) {
            break;
        }
        vec3 delta = p - vec3(tangent);
        float factor = .5 / max(dot(delta, delta), .001);
        p = vec3(tangent) + delta * factor;
        scale *= factor;
    }
    return vec3(threads, beads, glass);
}

vec4 vault(vec3 p, float pixel, vec3 tint, float fresnel) {
    float tilt = layer * 1.17 + .27;
    p.xy = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p.xy;
    vec3 fold = sin(p.zxy * 4. - flowTime * .32);
    fold += .28 * cos(p.yzx * 11. + fold * 2.);
    vec3 q = normalize(p + .102 * fold);
    vec3 pattern = gasket(q, pixel);
    float cloud = mist(q.xy * 6. + q.z * 2.);
    float highlight = .24 + .76 * pow(.5 + .5 * sin(16. * p.x + 11. * p.y - flowTime), 3.);
    vec3 light = tint * (pattern.x * .5 + pattern.y * .46 + pattern.z * .29);
    light += pattern.x * .19 + fresnel * .032 * tint;
    float edge = max(max(abs(q.x), abs(q.y)), abs(q.z)) - .7071;
    float sheen = exp(-11. * abs(edge)) * smoothstep(.21, .72, cloud);
    light += tint * sheen * (.13 + .28 * highlight);
    float stars = dust(p.xy * 22. + p.z, .11, clockTime);
    light += (pattern.z + .3 * sheen) * stars * .76;
    return vec4(light * (.41 + .52 * highlight), .28 * pattern.z + .16 * sheen);
}

void main() {
    vec2 samplePoint = (gl_FragCoord.xy - center) / radius;
    float r = length(samplePoint);
    if (r <= 1. || fractals <= 0.) {
        discard;
    }
    vec3 p = normalize(local);
    vec3 normal = normalize(world);
    float facing = dot(normal, normalize(eye));
    float fresnel = pow(1. - abs(facing), 3.);
    float pixel = clamp(.68 * eye.z / (6. * shellSize * radius), .00055, .014);
    float side = smoothstep(-.25, .25, world.y);
    vec3 amber = mix(palette[0], palette[3], .44);
    vec3 violet = mix(palette[5], vec3(1., .05, .36), .59);
    vec3 tint = mix(violet, amber, side);
    float phase = dot(p, vec3(5., 7., 9.)) + layer * 1.7 + 5.1 + clockTime * .32;
    tint = mix(tint, palette[4], .45 + .45 * cos(phase));
    tint = mix(vec3(.95), tint, sqrt(dispersion));
    vec4 film = vault(p, pixel, tint, fresnel);
    float front = length(samplePoint - rippleOrigin) - age * 1.68;
    float wave = exp(-18. * front * front - .88 * age);
    float hover = focus * exp(-9. * dot(samplePoint - pointer, samplePoint - pointer));
    float strength = smoothstep(.0, .87, fractals) * (1. + .56 * wave + .38 * hover);
    if (facing < 0.) {
        strength *= .36 * smoothstep(1., 1.42, r);
    }
    strength *= (.42 + .49 * warp) * smoothstep(1., 1.4, r);
    strength *= 1. - .84 * smoothstep(1.1, 1.87, samplePoint.y);
    strength *= smoothstep(.03, .5, abs(facing));
    gl_FragColor = vec4(film.rgb * (.52 + radiance) * strength, min(.9, film.a * strength));
}
`;

function addFractalVault(scene, uniforms) {
    const sizes = [1.57, 1.94, 2.69];
    const geometry = new THREE.SphereGeometry(1, 144, 84);
    // Concentric shells never cross. Sorting their two sides explicitly
    // keeps the transparent webs in depth order throughout a rotation.
    for (let i = 0; i < sizes.length; i++) {
        for (const side of [THREE.BackSide, THREE.FrontSide]) {
            const material = new THREE.ShaderMaterial({
                vertexShader: vaultVertex,
                fragmentShader: vaultFragment,
                uniforms: { ...uniforms, layer: { value: i }, shellSize: { value: sizes[i] } },
                side,
                transparent: true,
                premultipliedAlpha: true,
                depthTest: false,
                depthWrite: false
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.frustumCulled = false;
            mesh.renderOrder = side === THREE.BackSide ? sizes.length - i : sizes.length + 1 + i;
            scene.add(mesh);
        }
    }
}
