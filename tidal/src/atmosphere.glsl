#version 300 es
precision highp float;
in vec2 uv;
uniform vec4 camera;
uniform vec3 moon;
uniform vec3 source;
uniform vec3 rayleigh;
uniform float mie;
out vec4 color;

const float PLANET = 6360.;
const float CEILING = 60.;
const vec2 SCALE_HEIGHT = vec2(8.,1.2);
const int STEPS = 20;

// Relative path length through the air toward a direction (Rozenberg).
float airMass(float rise) {
    rise = max(rise,0.);
    return 1./(rise+.025*exp(-11.*rise));
}

// Single scattering in kilometres. Stores Rayleigh light in rgb and the red
// channel of Mie light in alpha. The sky pass applies both phase functions
// at full resolution, so the glow around the moon stays smooth.
void main() {
    vec2 plane = vec2((uv.x-.5)*camera.x,uv.y*camera.z)/camera.y;
    vec3 ray = normalize(vec3(plane,1.));
    vec3 toMoon = normalize(vec3(moon.xy,1.));
    vec3 origin = vec3(0.,PLANET,0.);
    float b = PLANET*ray.y;
    float range = sqrt(b*b+CEILING*(2.*PLANET+CEILING))-b;

    vec2 depth = vec2(0.);
    vec3 scattered = vec3(0.);
    float haze = 0.;
    float previous = 0.;
    for (int i=1;i<=STEPS;i++) {
        // Shorter steps near the viewer, where the air is densest.
        float f = float(i)/float(STEPS);
        float next = range*f*f;
        float stride = next-previous;
        vec3 p = origin+ray*(next-.5*stride);
        previous = next;
        float radius = length(p);
        vec2 density = exp(-max(0.,radius-PLANET)/SCALE_HEIGHT);
        vec2 segment = density*stride;
        vec2 toLight = density*SCALE_HEIGHT*airMass(dot(p,toMoon)/radius);
        vec2 path = depth+.5*segment+toLight;
        vec3 transmitted = exp(-rayleigh*path.x-mie*path.y);
        scattered += transmitted*segment.x;
        haze += transmitted.r*segment.y;
        depth += segment;
    }
    // Square roots keep values up to 16 within reach of 8-bit fallback targets.
    color = .25*sqrt(vec4(scattered*rayleigh*source,haze*mie*source.r));
}
