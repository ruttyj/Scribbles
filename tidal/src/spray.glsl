uniform float time;
uniform float pixelScale;
uniform vec3 moon;
uniform vec3 moonlight;
out vec3 radiance;

float random(float seed) {
    vec3 p = fract(seed*vec3(.1031,.1030,.0973));
    p += dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}

void main() {
    // A fixed pool of GPU slots. Each group of six droplets shares a
    // launch site. Recycle the slot after landing, without CPU updates.
    float groupId = floor(float(gl_VertexID)/6.);
    float cycle = time/.87 + random(groupId);
    float seed = groupId + 3517.*mod(floor(cycle),211.);
    float id = seed*6.+mod(float(gl_VertexID),6.);
    float age = fract(cycle)*.87-random(id+4.)*.095;
    float speed = (.86+1.74*random(id+11.))*(.75+.31*height);
    float progress = age*4.905/speed;
    gl_Position = vec4(2.,2.,2.,1.);
    gl_PointSize = 1.;
    radiance = vec3(0.);
    if (progress <= 0. || progress >= 1.) return;

    float z = 4.8*exp(1.86*random(seed+17.));
    float x = (random(seed+7.)-.5)*z*(camera.x/camera.y+.26);
    vec3 slope;
    vec3 position = waveAt(vec2(x,z),age,slope);
    float crest = smoothstep(.47-.10*height,.90-.12*height,slope.z);
    if (crest < .01) return;
    vec3 velocity = vec3(.57*height+1.5*(random(id+29.)-.5),
                         speed-4.905*age, -1.74+1.14*random(id+21.));
    position += age*velocity;
    gl_Position = project(position);
    gl_PointSize = clamp(pixelScale*(.009+.013*random(id+19.))/position.z,1.,5.);
    float axis = position.x/position.z-moon.x;
    float fade = crest*sin(3.14159*progress)*smoothstep(.27,1.68,height);
    radiance = fade * (vec3(.29,.82,.89)+vec3(.93,1.05,1.05)*moonlight*exp(-22.*axis*axis));
}
