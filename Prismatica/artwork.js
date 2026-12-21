// A vector mask keeps the figure sharp at any screen scale. Rim lighting,
// haze and the bright reflection at the feet are added in the sphere shader.
function createSilhouette() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    const body = new Path2D(`
        M124 17 Q142 14 148 31 L147 50 Q146 57 141 63
        L142 73 C147 82 170 80 179 95 Q186 110 187 126
        L197 156 Q201 161 199 170 L211 204
        L221 221 220 233 211 245 206 244 209 231 204 234
        Q205 216 199 209 L180 177 177 166 165 139
        Q156 176 163 201 L168 249 Q169 275 159 311
        Q162 326 154 342 L138 385 126 431 Q138 451 134 474
        L113 477 110 468 104 477 87 478 Q87 463 104 445
        L101 407 Q86 369 96 334 L91 303
        Q75 254 84 212 L91 177 83 140 64 169
        Q56 186 30 207 L22 217 Q17 229 10 226
        L16 211 8 216 3 213 18 201 25 199
        Q36 173 50 161 L67 115 C71 88 81 86 104 78
        Q115 75 113 61 L107 49 Q100 20 124 17 Z
        M122 272 Q108 315 117 346 L118 394 137 332 Z
    `);
    context.fillStyle = 'white';
    context.fill(body, 'evenodd');
    return new THREE.CanvasTexture(canvas);
}

const noiseShader = /* glsl */ `
float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

float noise2(vec2 p) {
    vec2 cell = floor(p);
    vec2 w = fract(p);
    w = w*w*(3. - 2.*w);
    vec2 row = mix(vec2(hash(cell), hash(cell + vec2(0., 1.))),
                   vec2(hash(cell + vec2(1., 0.)), hash(cell + 1.)), w.x);
    return mix(row.x, row.y, w.y);
}

const mat2 turn = mat2(.8, .6, -.6, .8);

float mist(vec2 p) {
    float value = 0.;
    float strength = .52;
    for (int i = 0; i < 5; i++) {
        value += strength * noise2(p);
        p = turn * p * 2.07 + 13.18;
        strength *= .49;
    }
    return value;
}

// Subpixel stars with a small diffraction cross on the brightest points.
float dust(vec2 p, float size, float time) {
    vec2 cell = floor(p);
    float seed = hash(cell);
    vec2 gap = abs(fract(p) - .25 - .5 * vec2(hash(cell + 5.), hash(cell - 5.)));
    float brightness = pow(seed, 6.) * (.76 + .24 * sin(47. * seed + time));
    float dotLight = exp(-dot(gap, gap) / (size * size));
    float star = exp(-58. * min(gap.x, gap.y) - 10. * max(gap.x, gap.y));
    return brightness * (dotLight + step(.976, seed) * star);
}
`;

const cloudShader = /* glsl */ `
${noiseShader}
varying vec2 coord;

float clouds(vec2 p) {
    vec2 wind = vec2(mist(p + 21.), mist(p - 8.));
    return mist(p + 1.4 * wind);
}
`;

const skyShader = /* glsl */ `
${cloudShader}

void main() {
    vec2 p = (coord - .5) * vec2(3.2, 1.8);
    vec2 sun = p - vec2(-.81, .38);
    float d = length(sun);
    float wisps = clouds(p * vec2(2.8, 4.3));
    float high = smoothstep(.15, .92, p.y + wisps * .38);
    vec3 dawn = mix(vec3(.99, .27, .04), vec3(.41, .12, .22), high);
    vec3 night = mix(vec3(.11, .38, .49), vec3(.012, .09, .22), high);
    vec3 sky = mix(dawn, night, smoothstep(-.78, .65, p.x + .35 * wisps));
    sky += vec3(1., .79, .25) * (2.1 * exp(-4.3 * d) + .94 * (1. - smoothstep(.103, .11, d)));
    float bank = smoothstep(.41, .77, wisps + .14 * sin(p.x * 2. - 1.) - .17 * p.y);
    vec3 fire = mix(vec3(1., .42, .21), vec3(.63, .76, 1.), smoothstep(-.5, .7, p.x));
    float vapor = clouds(p * 7. + 3. * wisps);
    float lining = exp(-45. * abs(.38 - bank + .42 * (vapor - .5)));
    sky += fire * (bank * (.56 + vapor + .13 * sin(83. * wisps)) + .53 * lining);
    float shadow = clouds(p * vec2(1.8, 12.));
    sky *= 1. - .65 * smoothstep(.54, .73, shadow + .14 * (vapor - .5));
    float horizon = smoothstep(-.18, .17, p.y + (wisps - .54) * .46);
    vec3 nebula = mix(vec3(.012, .009, .063), vec3(.12, .027, .24), bank);
    nebula += vec3(.011, .25, .29) * smoothstep(.4, .81, shadow);
    vec3 color = mix(nebula, sky, horizon);
    color += (1. - horizon) * (dust(p * 44., .062, 0.) + .54 * dust(p * 160., .13, 0.));
    gl_FragColor = vec4(color, 1.);
}
`;

// Bake the detailed cloud fields once at the source resolution. The live
// shader can then warp the scene and vary the treatment without rebuilding it.
function renderBackground(renderer, camera, fragmentShader, source) {
    const { width, height } = source ? source.image : { width: 1920, height: 1080 };
    const target = new THREE.WebGLRenderTarget(width, height, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        wrapS: THREE.MirroredRepeatWrapping,
        wrapT: THREE.MirroredRepeatWrapping
    });
    const plane = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 coord; void main() { coord = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        uniforms: source ? { photo: { value: source } } : {},
        fragmentShader
    });
    renderer.setRenderTarget(target);
    renderer.render(new THREE.Mesh(plane, material), camera);
    renderer.setRenderTarget(null);
    plane.dispose();
    material.dispose();
    return target;
}
