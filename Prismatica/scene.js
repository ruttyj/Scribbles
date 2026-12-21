const canvas = document.querySelector('canvas');
const form = document.querySelector('form');
const play = document.querySelector('#play');
const expand = document.querySelector('#expand');
const rotation = new THREE.Euler();
const uniforms = {
    viewport: { value: new THREE.Vector2() },
    artworkMap: { value: null },
    center: { value: new THREE.Vector2() },
    radius: { value: 1 },
    clockTime: { value: 0 },
    dispersion: { value: 0 },
    radiance: { value: 0 },
    flow: { value: 0 },
    flowTime: { value: 0 },
    orientation: { value: new THREE.Matrix3() },
    impact: { value: new THREE.Vector3() },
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
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
camera.position.z = 1;

function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio, Math.sqrt(2400000 / (width * height)));
    renderer.setPixelRatio(scale);
    renderer.setSize(width, height, false);

    renderer.getDrawingBufferSize(uniforms.viewport.value);
    const top = document.querySelector('header').offsetHeight * .76;
    const bottom = document.querySelector('footer').offsetTop;
    const available = bottom - top;
    const radius = Math.min(width * .35, height * .263, available * .405);
    uniforms.radius.value = radius * scale;
    uniforms.center.value.set(width * scale / 2, (height - top - available / 2) * scale);
    render();
}

function render() {
    uniforms.orientation.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(rotation));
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

function syncSettings() {
    for (const input of form.querySelectorAll('input')) {
        uniforms[input.id].value = input.valueAsNumber / 100;
        input.style.setProperty('--value', input.value + '%');
        input.previousElementSibling.value = input.value + '%';
    }
    render();
}

function setPaused(value) {
    paused = value;
    play.classList.toggle('stopped', paused);
    play.title = paused ? 'Play' : 'Pause';
    play.setAttribute('aria-label', play.title);
}

function pulse(x, y) {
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
            rotation.x = drag.initial.x - delta.y;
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
    form.oninput = syncSettings;
    play.onclick = () => setPaused(!paused);
    document.querySelector('#pulse').onclick = () => pulse(0, 0);
    document.querySelector('#reset').onclick = () => {
        form.reset();
        uniforms.clockTime.value = 0;
        uniforms.flowTime.value = 0;
        uniforms.age.value = 10;
        rotation.set(0, 0, 0);
        syncSettings();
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
    const texture = await new THREE.TextureLoader().loadAsync(artwork);
    texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
    uniforms.artworkMap.value = texture;

    const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader
    });
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    scene.add(createElectricShell(uniforms));
    bindControls();
    bindGestures();
    setPaused(paused);
    resize();
    syncSettings();
    renderer.setAnimationLoop(frame);
}

start().catch(error => {
    console.error(error);
    const alert = document.querySelector('[role=alert]');
    alert.hidden = false;
    alert.textContent = 'Could not start Prismatica. Check that WebGL 2 is enabled and reload.';
});


