#version 300 es
precision highp float;
in vec2 uv;
uniform vec4 camera;
uniform vec3 moon;
uniform vec2 resolution;
uniform float time;
uniform float light;
uniform float height;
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

void main() {
    float y = uv.y;
    float x = (uv.x-.5)*camera.x;
    vec2 offset = vec2(x,y*camera.z)-moon.xy*camera.y;
    float r = length(offset)/moon.z;
    float glow = exp(-abs(offset.x)*4.6);
    float lunarLight = sqrt(light);

    vec3 night = mix(vec3(.004,.013,.042),vec3(.002,.11,.164),pow(1.-y,1.8));
    night += vec3(.0,.197,.187)*exp(-y*5.)*(.94+.12*glow);
    night += lunarLight*vec3(.13,.18,.185)*exp(-y*5.)*glow;
    vec2 pixel = uv*resolution;
    float dust = stars(pixel,15.,76.)*.72 + stars(pixel,31.,36.) + stars(pixel,9.,42.)*.24;
    night += vec3(.78,.94,1.)*dust*smoothstep(.04,.5,y);
    night += lunarLight*vec3(.44,.74,1.)*(.26*exp(-r*.31)+.38*exp(-abs(r-1.)*2.9));
    if (r < 1.2) {
        float edge = .78*camera.z/(resolution.y*moon.z);
        float disc = 1.-smoothstep(1.-edge,1.+edge,r);
        vec3 face = lunarSurface(offset/moon.z)*(.17+.97*pow(light,.31));
        night = mix(night, face, disc);
    }

    // Two wind speeds and a compressed vertical scale near the horizon
    // make the distant cloud banks move more slowly than the high wisps.
    vec2 p = vec2(x*3.25, y*2.4-1.75)/(y+.50);
    float bank = turbulence(p-vec2(.038*time,1.45));
    float wisps = turbulence(p*vec2(2.3,4.1)+vec2(9.-.083*time,bank*1.7));
    float cloud = smoothstep(.39,.75,bank*.74+wisps*.26+.076*(height-1.));
    cloud *= (.92-.70*smoothstep(.27,.97,y))*smoothstep(.0,.13,y);
    vec3 lining = vec3(.04,.102,.15)+vec3(.04,.124,.129)*exp(-y*3.);
    lining += lunarLight*vec3(.47,.72,.82)*exp(-r*.31)*(.6+wisps);
    night = mix(night,lining,cloud*(.77+.11*height));
    color = vec4(night*(1.-.31*pow(abs(uv.x-.5)*2.,2.)),1.);
}
