#version 300 es
precision highp float;
in vec3 position;
in vec3 slope;
uniform sampler2D ripples;
uniform sampler2D sky;
uniform vec4 camera;
uniform vec3 moon;
uniform float time;
uniform vec3 moonlight;
uniform float mesh;
uniform float height;
out vec4 color;

vec2 detail(vec2 p) {
    return texture(ripples, p).rg*2.-1.;
}

// Thin, broken traces along the folds of the surface. Fade out detail
// once two neighbouring traces would project onto the same pixel.
float filament(float band) {
    float width = max(.015, fwidth(band));
    float line = abs(fract(band)-.5);
    return (1.-smoothstep(.0, width, line))*(1.-smoothstep(.13, .72, width));
}

// Moonlight that enters the back of a wave and leaves toward the viewer.
// Water absorbs red first, so thin crests glow and thick ones fade to teal.
vec3 transmission(vec3 eye, vec3 toMoon, vec3 n, float crest) {
    float aboveSea = position.y+camera.w;
    float reach = .55*height;
    float thickness = max(.04,reach-aboveSea)*1.6/(.35+length(slope.xy));
    vec3 absorbed = exp(-vec3(3.2,.62,.74)*thickness);
    float through = pow(max(0.,dot(eye,-normalize(toMoon+.35*n))),5.);
    float facesViewer = smoothstep(-.10,.55,slope.y);
    return moonlight*absorbed*through*facesViewer*smoothstep(-.05,.65,crest);
}

void main() {
    float z = position.z;
    vec3 eye = normalize(-position);
    vec2 p = position.xz;
    // Nested wind ripples perturb the reflection, at scales much smaller
    // than the geometry. The mip chain smooths them into the distance.
    vec2 a = detail(p*vec2(.28,.54) + time*vec2(.031,.13));
    vec2 b = detail(p.yx*vec2(1.22,.69) + a*.047 + time*vec2(.19,-.07));
    vec2 c = detail(p*vec2(2.1,3.7) + b*.034 + time*vec2(-.12,.39));
    vec2 fine = (a*.31 + b.yx*.32 + c*.30)*sqrt(height);
    float crest = slope.z + fine.y*.45;
    vec2 bend = slope.xy / max(.45,1.-.61*slope.z) + fine;
    vec3 n = normalize(vec3(-bend.x,1.,-bend.y));
    float facing = abs(dot(eye,n));
    float foam = smoothstep(.10,.92,crest);
    float rim = exp(-9.*facing);
    float mist = 1.-exp(-max(0.,z-12.)*(.008+.003*height));
    vec3 sea = vec3(.002,.011,.026);
    // Fresnel reflection increases toward grazing angles. Project the
    // reflected ray into the same sky that is visible above the horizon.
    vec3 reflected = reflect(-eye,n);
    vec2 projected = camera.y*reflected.xy/max(.001,reflected.z);
    vec2 skyUv = projected/camera.xz+vec2(.5,0.);
    float visible = (1.-smoothstep(.45,.55,abs(skyUv.x-.5))) *
                    (1.-smoothstep(.9,1.1,skyUv.y))*smoothstep(-.04,.05,reflected.y);
    float fresnel = .02+.98*pow(1.-min(facing,1.),5.);
    vec3 environment = mix(vec3(.004,.039,.065),texture(sky,skyUv).rgb,visible);
    sea += environment*(.13+.7*fresnel);
    sea += vec3(.008,.43,.435)*mesh*(foam*foam*.41 + rim*(.12+foam*.67));
    sea += vec3(.01,.12,.12)*rim;

    // Compare wave slopes with the half vector in a frame aligned with
    // the moon. Surface roughness widens its broken trail toward the eye.
    vec3 source = normalize(vec3(moon.xy,1.));
    vec2 forward = normalize(source.xz);
    vec2 side = vec2(forward.y,-forward.x);
    vec3 halfway = eye+source;
    vec2 error = vec2(dot(bend,side)+dot(halfway.xz,side)/(.39+halfway.y),
                      dot(bend,forward)+dot(halfway.xz,forward)/halfway.y);
    error.y *= .78;
    float e = dot(error,error);
    float axis = position.x/z-moon.x;
    float path = exp(-axis*axis/(.011+.048*source.y+.061*eye.y));
    float focus = exp(-20.*(eye.y-source.y)*(eye.y-source.y));
    path *= .5+.72*focus;
    float glitter = (2.9*exp(-280.*e)+.71*exp(-38.*e)+.15*exp(-8.*e));
    glitter *= (.055+1.42*path)*(1.-smoothstep(.06+source.y,.52+source.y,eye.y));
    glitter *= clamp(height,.46,1.5);
    glitter *= .65 + .85*foam + .2*rim;
    sea += moonlight * glitter;
    sea += vec3(.35,.67,.79)*moonlight*path*(rim*.28+.08)*exp(-eye.y*4.);

    sea += vec3(.38,1.2,1.12)*(1.-fresnel)*transmission(eye,source,n,crest);

    float contour = position.y*.76 - z*.34 + .036*a.y;
    float threads = filament(19.*contour+.24*b.x) + .7*filament(32.*contour-.33*slope.x);
    threads *= smoothstep(-.35,.48,a.y + b.x*.42);
    vec3 silver = path*(1.-smoothstep(.05+source.y,.43+source.y,eye.y))*moonlight;
    sea += threads*(mesh*vec3(.04,.35,.35)*(.08+.74*foam+rim)
                   + vec3(.92,.95,1.)*silver*(.21+rim+.56*exp(-19.*e)));
    sea += vec3(.7,.8,.81)*silver*(.07+.17*foam+.13*rim);

    vec3 haze = texture(sky,vec2(.5+camera.y*position.x/(camera.x*z),.012)).rgb;
    sea = mix(sea,haze,.92*mist);
    color = vec4(sea,1.);
}
