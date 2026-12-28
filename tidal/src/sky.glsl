#version 300 es
precision highp float;
in vec2 uv;
uniform vec4 camera;
uniform vec3 moon;
uniform vec2 resolution;
uniform float time;
uniform vec3 moonlight;
uniform sampler2D atmosphere;
uniform sampler2D clouds;
uniform vec3 rayleigh;
out vec4 color;

float hash(vec2 p) {
    vec3 v = fract(p.xyx*vec3(.1031,.103,.0973));
    v += dot(v, v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
}

float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(cell), hash(cell+vec2(1,0)), f.x),
               mix(hash(cell+vec2(0,1)), hash(cell+1.), f.x), f.y);
}

float turbulence(vec2 p) {
    float n = 0.;
    float amount = .52;
    for (int i=0;i<6;i++) {
        n += noise(p)*amount;
        p = mat2(1.66,1.23,-1.23,1.66)*p+3.7;
        amount *= .5;
    }
    return n;
}

float stars(vec2 p, float size, float seed) {
    vec2 id = floor(p/size+seed);
    float chance = hash(id);
    if (chance < .68) return 0.;
    vec2 pt = .1 + .8*vec2(hash(id+2.1),hash(id+8.3));
    vec2 d = (fract(p/size+seed)-pt)*size;
    float strength = pow((chance-.68)/.32,4.);
    float r = dot(d,d)/(.21+.52*strength);
    float twinkle = .86+.14*sin(time*(.56+pt.y)+635.*chance);
    return (exp(-r)+strength*.1*exp(-.08*r))*(.19+.78*strength)*twinkle;
}

vec3 lunarSurface(vec2 q) {
    // Project the lunar plains and highlands onto the visible hemisphere.
    float z = sqrt(max(0.,1.-dot(q,q)));
    vec2 p = q/(1.+z)*1.56;
    float relief = turbulence(4.7*p+13.4);
    float maria = smoothstep(.46,.65,relief+.09*q.y);
    float craters = turbulence(p*22.);
    float ray = length(q+vec2(.18,.47));
    float shade = .98-.28*maria+.38*(craters-.45)+.16*exp(-29.*ray);
    shade *= .86+.16*z+.044*q.x;
    return mix(vec3(.65,.85,1.),vec3(1.,1.02,1.02),shade)*shade;
}

float henyey(float mu, float g) {
    float g2 = g*g;
    return (1.-g2)/(12.566*pow(1.+g2-2.*g*mu,1.5));
}

// Recover coloured Mie light from the single channel in atmosphere.glsl, then
// weight each kind of scattering by its phase function.
vec3 scattering(float mu) {
    vec4 stored = texture(atmosphere,uv);
    stored *= 16.*stored;
    vec3 mie = stored.rgb*(stored.a/max(stored.r,.0001))*(rayleigh.r/rayleigh);
    float air = .0597*(1.+mu*mu);
    // A broad lobe lights the horizon. A narrow one draws the lunar halo.
    float haze = .82*henyey(mu,.76)+.18*henyey(mu,.95);
    return stored.rgb*air+mie*haze;
}

// Blend neighbouring pixels to hide the jitter of the low resolution march.
vec4 cloudLayer() {
    vec2 texel = 1./vec2(textureSize(clouds,0));
    return .25*(texture(clouds,uv+texel*vec2(-.75,-.25))+
                texture(clouds,uv+texel*vec2(.25,-.75))+
                texture(clouds,uv+texel*vec2(.75,.25))+
                texture(clouds,uv+texel*vec2(-.25,.75)));
}

// Linear radiance. Values above one survive until the tone map in scene.glsl.
void main() {
    float y = uv.y;
    vec2 plane = vec2((uv.x-.5)*camera.x,y*camera.z);
    vec3 ray = normalize(vec3(plane/camera.y,1.));
    vec2 offset = plane-moon.xy*camera.y;
    float r = length(offset)/moon.z;

    vec3 night = scattering(dot(ray,normalize(vec3(moon.xy,1.))));
    // Airglow keeps the horizon teal when the moon is dim.
    night += mix(vec3(.003,.010,.030),vec3(.001,.055,.080),pow(1.-y,1.8));
    night += vec3(.0,.150,.145)*exp(-y*5.);

    float edge = .78*camera.z/(resolution.y*moon.z);
    float disc = 1.-smoothstep(1.-edge,1.+edge,r);
    vec2 pixel = uv*resolution;
    float dust = stars(pixel,15.,76.)*.72 + stars(pixel,31.,36.) + stars(pixel,9.,42.)*.24;
    night += vec3(.78,.94,1.)*dust*smoothstep(.04,.5,y)*(1.-disc);
    if (disc > 0.) {
        night += disc*lunarSurface(offset/moon.z)*(.12+.60*moonlight);
    }

    vec4 cloud = cloudLayer();
    color = vec4(night*cloud.a+cloud.rgb,1.);
}
