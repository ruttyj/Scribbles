const canvas = document.querySelector('canvas');
const form = document.querySelector('form');
const sliders = document.querySelectorAll('input[type=range]');
const play = document.querySelector('#play');
const expand = document.querySelector('#expand');
const picker = document.querySelector('#picker');
const photoControl = document.querySelector('#photoControl');
const flareControl = document.querySelector('#flareControl');
const textures = new Map();
const styledPhotos = new Map();
const rotation = new THREE.Euler();
const transform = new THREE.Matrix4();
const baseSpectrum = [
    new THREE.Color(1, .019, .012),
    new THREE.Color(1, .31, .013),
    new THREE.Color(1, .82, .19),
    new THREE.Color(1, .95, .62),
    new THREE.Color(.015, .74, 1),
    new THREE.Color(.29, .08, .94)
];
const uniforms = {
    viewport: { value: new THREE.Vector2() },
    silhouette: { value: createSilhouette() },
    fractals: { value: 0 },
    backgroundMap: { value: null },
    styleMap: { value: null },
    skyStyle: { value: 0 },
    grayscale: { value: 0 },
    contrast: { value: 1 },
    solarFlare: { value: false },
    flarePower: { value: 0 },
    hueOffset: { value: 0 },
    voidScene: { value: false },
    fractalSky: { value: false },
    warp: { value: 0 },
    palette: { value: baseSpectrum.map(color => color.clone()) },
    center: { value: new THREE.Vector2() },
    radius: { value: 1 },
    clockTime: { value: 0 },
    dispersion: { value: 0 },
    radiance: { value: 0 },
    flow: { value: 0 },
    flowTime: { value: 0 },
    orientation: { value: new THREE.Matrix3() },
    impact: { value: new THREE.Vector3() },
    rippleOrigin: { value: new THREE.Vector2() },
    age: { value: 10 },
    pointer: { value: new THREE.Vector2() },
    focus: { value: 0 }
};

let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let drag = null;
let hovering = false;
let previousTime = 0;
let renderer;
const scene = new THREE.Scene();
const sparks = createFlareParticles(uniforms);
const tonePass = createTonePass(uniforms.grayscale, uniforms.contrast);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
camera.position.z = 1;

function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio, Math.sqrt(2400000 / (width * height)));
    renderer.setPixelRatio(scale);
    renderer.setSize(width, height, false);

    renderer.getDrawingBufferSize(uniforms.viewport.value);
    layoutSphere();
    render();
}

function layoutSphere() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const scale = renderer.getPixelRatio();
    const top = document.querySelector('header').offsetHeight * .76;
    const bottom = document.querySelector('footer').offsetTop;
    const available = bottom - top;
    const radius = uniforms.solarFlare.value
        ? Math.min(width * .253, height * .197, available * .32)
        : Math.min(width * .31, height * .263, available * .39);
    uniforms.radius.value = radius * scale;
    uniforms.center.value.set(width * scale / 2, (height - top - available / 2) * scale);
}

function render() {
    uniforms.orientation.value.setFromMatrix4(transform.makeRotationFromEuler(rotation));
    sparks.visible = uniforms.solarFlare.value && uniforms.flarePower.value > 0;
    if (uniforms.grayscale.value > 0 || uniforms.contrast.value !== 1) {
        const { target, screen } = tonePass;
        const { x, y } = uniforms.viewport.value;
        target.setSize(x, y);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.render(screen, camera);
        return;
    }
    renderer.render(scene, camera);
}

function frame(now) {
    const elapsed = Math.min((now - previousTime) / 1000, .08);
    previousTime = now;
    if (paused) {
        return;
    }

    uniforms.clockTime.value += elapsed;
    uniforms.flowTime.value += elapsed * uniforms.flow.value;
    uniforms.age.value += elapsed;
    uniforms.focus.value = THREE.MathUtils.damp(uniforms.focus.value, hovering ? 1 : 0, 8, elapsed);
    rotation.y += elapsed * .085 * uniforms.flow.value;
    render();
}

function shiftHue(degrees) {
    uniforms.hueOffset.value = degrees / 360;
    // Rotate the stops together to preserve the uneven widths of the gold and red bands.
    const colors = uniforms.palette.value;
    for (let i = 0; i < colors.length; i++) {
        colors[i].copy(baseSpectrum[i]).offsetHSL(degrees / 360, 0, 0);
    }
    document.querySelector('#dispersion').style.filter = 'hue-rotate(' + degrees + 'deg)';
}

function syncSettings() {
    for (const input of sliders) {
        const isHue = input.id === 'hue';
        if (isHue) {
            shiftHue(input.valueAsNumber);
        } else {
            uniforms[input.id].value = input.valueAsNumber / 100;
            input.style.setProperty('--value', 100 * input.valueAsNumber / (input.max || 100) + '%');
        }
        const value = input.value + (isHue ? '°' : '%');
        input.previousElementSibling.value = value;
        input.setAttribute('aria-valuetext', value);
    }
}

function chooseBackground(input) {
    const summary = picker.querySelector('summary');
    input.checked = true;
    summary.querySelector('span').textContent = input.parentElement.textContent;
    summary.querySelector('i').style.backgroundImage = input.nextElementSibling.style.backgroundImage;
    summary.setAttribute('aria-label', 'Background, ' + input.parentElement.textContent);
    uniforms.fractalSky.value = input.value === 'fractal';
    uniforms.voidScene.value = input.value === 'void';
    uniforms.solarFlare.value = input.value === 'solar';
    flareControl.hidden = !uniforms.solarFlare.value;
    uniforms.backgroundMap.value = textures.get(input.value) || textures.get('fractal');
    const photo = Object.hasOwn(backgrounds, input.value);
    if (photo && !styledPhotos.has(input.value)) {
        const target = renderBackground(renderer, camera, photoShader, uniforms.backgroundMap.value);
        styledPhotos.set(input.value, target);
    }
    uniforms.styleMap.value = styledPhotos.get(input.value)?.texture ?? null;
    photoControl.hidden = !photo;
    layoutSphere();
}

function bindPicker() {
    const summary = picker.querySelector('summary');
    const thumbnails = {
        solar: 'radial-gradient(circle, #fffbd5, #fa8e24 12%, transparent 42%), linear-gradient(165deg, #1c0c1c, #a03811 45%, #fff3c1 50%, #103d51 58%, #080817)',
        void: 'radial-gradient(circle, white, #413e61 17%, #080716 42%, black)',
        fractal: 'radial-gradient(circle at 26% 32%, #fffa97, #ed6426 12%, transparent 40%), linear-gradient(#196691, #92629d, #160432)'
    };
    for (const input of picker.querySelectorAll('input')) {
        input.nextElementSibling.style.backgroundImage = thumbnails[input.value] || 'url("' + backgrounds[input.value] + '")';
        input.onchange = () => {
            chooseBackground(input);
            render();
        };
        input.onclick = event => {
            if (event.detail > 0) {
                picker.open = false;
                summary.focus({ preventScroll: true });
            }
        };
    }
    picker.onfocusout = event => {
        if (event.relatedTarget && !picker.contains(event.relatedTarget)) {
            picker.open = false;
        }
    };
    picker.onkeydown = event => {
        if (event.key === 'Escape' || (event.key === 'Enter' && event.target !== summary)) {
            event.preventDefault();
            picker.open = false;
            summary.focus();
        }
    };
    document.addEventListener('pointerdown', event => {
        if (!picker.contains(event.target)) {
            picker.open = false;
        }
    });
}

function setPaused(value) {
    paused = value;
    play.classList.toggle('stopped', paused);
    play.title = paused ? 'Play' : 'Pause';
    play.setAttribute('aria-label', play.title);
}

function pulse(x, y) {
    uniforms.rippleOrigin.value.set(x, y);
    const impact = uniforms.impact.value;
    impact.set(x, y, Math.sqrt(Math.max(0, 1 - x*x - y*y))).normalize();
    uniforms.age.value = 0;
    setPaused(false);
}

function locate(event) {
    const scale = renderer.getPixelRatio();
    const point = uniforms.pointer.value;
    point.set(event.clientX * scale, (canvas.clientHeight - event.clientY) * scale);
    point.sub(uniforms.center.value).divideScalar(uniforms.radius.value);
    hovering = true;
    return point;
}

function bindGestures() {
    canvas.onpointerdown = event => {
        if (!event.isPrimary || event.button !== 0) {
            return;
        }
        canvas.setPointerCapture(event.pointerId);
        drag = { start: locate(event).clone(), initial: rotation.clone(), moved: false };
    };
    canvas.onpointermove = event => {
        if (!event.isPrimary) {
            return;
        }
        const point = locate(event);
        if (drag) {
            const delta = point.clone().sub(drag.start);
            drag.moved ||= delta.length() > .03;
            rotation.x = drag.initial.x + delta.y;
            rotation.y = drag.initial.y - delta.x;
        }
        if (paused) {
            uniforms.focus.value = 1;
            render();
        }
    };
    canvas.onpointerup = event => {
        if (event.isPrimary && drag && !drag.moved) {
            const point = locate(event);
            pulse(point.x, point.y);
        }
    };
    canvas.onlostpointercapture = () => {
        drag = null;
    };
    canvas.onpointerleave = () => {
        hovering = false;
        if (paused) {
            uniforms.focus.value = 0;
            render();
        }
    };
}

function bindControls() {
    bindPicker();
    for (const input of sliders) {
        input.oninput = () => {
            syncSettings();
            render();
        };
    }
    play.onclick = () => setPaused(!paused);
    document.querySelector('#pulse').onclick = () => pulse(0, 0);
    document.querySelector('#reset').onclick = () => {
        form.reset();
        chooseBackground(picker.querySelector('input[checked]'));
        uniforms.clockTime.value = 0;
        uniforms.flowTime.value = 0;
        uniforms.age.value = 10;
        rotation.set(0, 0, 0);
        syncSettings();
        render();
    };
    expand.hidden = !document.fullscreenEnabled;
    expand.onclick = () => {
        if (document.fullscreenElement) {
            document.exitFullscreen();
        } else {
            document.documentElement.requestFullscreen();
        }
    };
    document.onfullscreenchange = () => {
        expand.title = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
        expand.setAttribute('aria-label', expand.title);
    };
    window.onresize = resize;
}

async function start() {
    renderer = new THREE.WebGLRenderer({ canvas });
    const loader = new THREE.TextureLoader();
    await Promise.all(Object.entries(backgrounds).map(async ([key, source]) => {
        const texture = await loader.loadAsync(source);
        texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
        textures.set(key, texture);
    }));
    textures.set('solar', renderBackground(renderer, camera, solarSkyShader).texture);
    textures.set('fractal', renderBackground(renderer, camera, skyShader).texture);

    const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader
    });
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    scene.add(createElectricShell(uniforms));
    addFractalVault(scene, uniforms);
    scene.add(sparks);
    bindControls();
    bindGestures();
    setPaused(paused);
    chooseBackground(picker.querySelector('input:checked'));
    syncSettings();
    resize();
    renderer.setAnimationLoop(frame);
}

start().catch(error => {
    console.error(error);
    const alert = document.querySelector('[role=alert]');
    alert.hidden = false;
    alert.textContent = 'Could not start Prismatica. Check that WebGL 2 is enabled and reload.';
});
