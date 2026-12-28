#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 uv;
uniform sampler3D noise;
uniform vec4 camera;
uniform vec3 moon;
uniform vec3 moonlight;
uniform float time;
uniform float height;
uniform int steps;
out vec4 color;

// Kilometres. The layer is flat because it fades out before the curve shows.
const float BASE = 1.3;
const float TOP = 3.1;
const float EXTINCTION = 2.4;

float densityAt(vec3 p) {
    float level = (p.y-BASE)/(TOP-BASE);
    if (level <= 0. || level >= 1.) {
        return 0.;
    }
    p.xz += time*vec2(.11,-.042);
    float bank = texture(noise,p*vec3(.021,.05,.021)).r;
    vec2 billow = texture(noise,p*vec3(.095,.16,.095)+.37).rg;
    float wisp = .65*texture(noise,p*.37).g+.35*texture(noise,p*.93).g;
    float shape = .5*bank+.34*billow.r+.16*billow.g;
    // Flat bases, rounded tops. Stronger seas bring heavier cover.
    float profile = smoothstep(0.,.16,level)*(1.-smoothstep(.35,1.,level));
    float cover = shape-.45+.045*(height-1.)-.11*(1.-profile);
    return clamp(cover*8.-.85*(1.-wisp),0.,1.)*profile;
}

// Optical depth from a point in the cloud toward the moon.
float shadowDepth(vec3 p, vec3 toMoon) {
    float depth = 0.;
    float stride = .12;
    for (int i=0;i<4;i++) {
        p += toMoon*stride;
        depth += densityAt(p)*stride;
        stride *= 1.7;
    }
    return depth*EXTINCTION;
}

float henyey(float mu, float g) {
    float g2 = g*g;
    return (1.-g2)/(12.566*pow(1.+g2-2.*g*mu,1.5));
}

void main() {
    vec2 plane = vec2((uv.x-.5)*camera.x,uv.y*camera.z)/camera.y;
    vec3 ray = normalize(vec3(plane,1.));
    float near = BASE/max(ray.y,.001);
    if (near > 75.) {
        color = vec4(0.,0.,0.,1.);
        return;
    }
    vec3 toMoon = normalize(vec3(moon.xy,1.));
    float mu = dot(ray,toMoon);
    float phase = .72*henyey(mu,.72)+.28*henyey(mu,-.15);
    float stride = (TOP-BASE)/ray.y/float(steps);
    float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));

    float transmittance = 1.;
    vec3 radiance = vec3(0.);
    for (int i=0;i<steps;i++) {
        vec3 p = ray*(near+(float(i)+jitter)*stride);
        float density = densityAt(p);
        if (density <= 0.) {
            continue;
        }
        float shadow = shadowDepth(p,toMoon);
        // The second, softer term stands in for light scattered many times.
        float lit = phase*exp(-shadow)+.045*exp(-.22*shadow);
        vec3 ambient = vec3(.009,.034,.058)*(.6+.4*(p.y-BASE)/(TOP-BASE));
        float kept = exp(-density*EXTINCTION*stride);
        radiance += transmittance*(1.-kept)*(moonlight*lit+ambient);
        transmittance *= kept;
        if (transmittance < .02) {
            break;
        }
    }
    // Distant banks dissolve into the haze.
    float visible = exp(-near*.034)*(1.-smoothstep(45.,75.,near));
    color = vec4(radiance*visible,mix(1.,transmittance,visible));
}
