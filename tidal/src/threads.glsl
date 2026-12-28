#version 300 es
precision highp float;
in vec3 position;
in vec3 slope;
in vec2 strand;
uniform float mesh;
uniform vec3 moonlight;
uniform vec3 moon;
out vec4 color;

void main() {
    float z = position.z;
    vec3 eye = normalize(-position);
    vec3 normal = normalize(vec3(-slope.x, 1.0-.65*slope.z, -slope.y));
    float edge = abs(dot(normal,eye));
    float crest = smoothstep(-.24,.91,slope.z);
    float rim = exp(-7.*edge);
    vec3 source = normalize(vec3(moon.xy,1.));
    float axis = (position.x/z-moon.x)*5.6;
    float tilt = dot(slope.xy,normalize(source.xz))+.5*(eye.y-source.y);
    float glint = exp(-axis*axis-abs(tilt)*5.);
    float intensity = strand.y*exp(-strand.x*1.25);
    intensity *= min(1.,10./z)*(1.-smoothstep(26.,83.,z));
    vec3 tint = vec3(.036,.95,1.);
    tint *= .24 + .81*crest*crest + (.33+1.03*crest)*rim;
    tint += moonlight*vec3(.72,.78,.78)*glint;
    color = vec4(tint * mesh * intensity,0.);
}
