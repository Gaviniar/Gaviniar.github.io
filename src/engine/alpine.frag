#version 300 es
precision highp float;
in vec2 uv;
out vec4 outColor;

uniform sampler2D grain;
uniform highp sampler3D volume;
uniform sampler2D terrain;
uniform vec4 framing;  // left, top, width, height in original image UV
uniform vec3 weather;  // rain, snow, mist
uniform vec3 light;    // night, golden hour, aurora
uniform float seconds;
uniform float flowTime;
uniform float valley;

float noise(vec2 p) { return texture(grain, (p + 0.5) / 256.).r; }
// March through a shallow volume, from the observer towards the sun.
// The smaller eddies rise through the bank as its main body travels downwind.
vec4 vapor(vec2 p, vec2 scale, float speed, float depth, float sunlit) {
  vec3 q = vec3((p-vec2(.42,.5))*scale, depth*.71 + flowTime*.009);
  q.x -= flowTime*speed;
  float roll = texture(volume,q*.72+vec3(0.,.2,flowTime*.006)).r-.5;
  q.y += .135*roll;
  q.x += .065*(texture(volume,q*1.46+vec3(.3,.05,0.)).r-.5);
  vec3 shade = mix(vec3(.28,.385,.51),vec3(.012,.036,.085),light.x);
  vec3 lit = mix(vec3(1.,.99,.96),vec3(.69,.81,.96),light.x);
  lit = mix(lit,vec3(1.,.776,.54),light.y);
  vec3 ambient = mix(vec3(.58,.69,.81),vec3(.185,.29,.43),light.x);
  lit = mix(ambient,lit,sunlit);
  float edge = texture(volume,q*8.2+vec3(0.,flowTime*.016,.35)).r-.5;
  vec4 cloud = vec4(0.);
  for (int i=0; i<5; ++i) {
    float z = float(i)*.2 - .4;
    vec3 s = q + vec3(.047,-.086,.20)*z;
    float d = texture(volume,s).r;
    float detail = texture(volume,s*3.46 + vec3(.047,flowTime*.013,0.)).r-.5;
    float density = smoothstep(.427,.74,d+.37*detail-.87*z*z+.13*roll+.12*edge);
    float towardsSun = texture(volume,s+vec3(-.044,-.043,.032)).r;
    float lighting = clamp(.42+2.05*(d-towardsSun)+.56*detail+.21*edge+.28*z,0.,1.);
    float opacity = (1.-cloud.a)*density*.49;
    cloud += vec4(mix(shade,lit,lighting),1.)*opacity;
  }
  return cloud;
}

// Premultiplied front-to-back occlusion between the separate depth ranges.
void over(inout vec4 behind, vec4 front) {
  behind = front + behind*(1.-front.a);
}

float band(float y, vec4 bounds) {
  return smoothstep(bounds.x,bounds.y,y)*(1.-smoothstep(bounds.z,bounds.w,y));
}

// Advect the folds along the arc. A strand leans towards the same
// vanishing point as its neighbours; its foot moves with the sheet.
float foldNoise(vec2 p) {
  vec2 f = fract(p);
  return noise(floor(p)+f*f*(3.-2.*f))-.5;
}

vec3 curtain(float x, float y, float base, float speed, float phase) {
  float t = seconds;
  float u = x*19. + phase - t*speed;
  float drift = foldNoise(vec2(u*.68,phase+t*.043));
  float curl = u + .75*drift + .19*sin(1.8*u+t*.23);
  float small = foldNoise(vec2(curl*2.16,t*.084+phase));
  float ripple = foldNoise(vec2(curl*5.2,phase+t*.13));
  float foot = base + .049*drift + .020*small + .009*sin(curl*3.1+t*.21) + .006*ripple;
  float h = foot-y;
  float above = max(h,0.);
  float column = (x + (x-.49)*above*.255)*484. + 5.*drift - t*speed*2.;
  float filaments = noise(vec2(column,phase+t*.19))-.5;
  float folds = foldNoise(vec2(column*.20,t*.094+phase));
  float energy = .64+.57*foldNoise(vec2(curl*.84,phase+t*.056))+.22*small;
  float activeFold = smoothstep(.42,.86,energy+.19*folds);
  float lengthScale = .035+.075*activeFold+.018*folds;
  float strand = max(.12, .88+.49*filaments+.66*folds);
  float baseLight = smoothstep(-.009,.009,h)*exp(-above/lengthScale);
  float seam = exp(-abs(h-.007)*72.);
  vec3 mint = mix(vec3(.21,.98,.42),vec3(.18,.91,.77),.5+drift);
  vec3 rays = mint*(baseLight*(.68+.32*strand)+.24*seam);
  // Diffuse red oxygen emission above the main green band. Short
  // nitrogen flashes just below bright, rapidly folding sections.
  float top = smoothstep(.017,.115,above);
  float rose = .5+.5*sin(phase+u*.69+t*.085);
  vec3 high = mix(vec3(.42,.29,.88),vec3(.90,.19,.36),rose);
  rays = mix(rays, high*baseLight*1.32, top);
  rays += high*.20*exp(-abs(h-.12)*13.)*activeFold*smoothstep(0.,.058,h);
  float hem = exp(-abs(h+.004)*158.)*activeFold*activeFold;
  rays += vec3(.91,.18,.55)*hem*.52;
  return rays*energy*(.58+.42*strand);
}

void main() {
  vec2 p = framing.xy + uv * framing.zw;
  float x = p.x, y = p.y;
  float cover = min(1., weather.x + weather.y + weather.z);
  float sky = 1. - smoothstep(.243, .267, y);
  vec3 rgb = vec3(0.);
  float a = 0.;

  if (y < .28 && light.x > .001) {
    // The original exposure already contains the Milky Way and stars.
    // Extinction increases through the long sightline above the horizon.
    float horizon = smoothstep(.075,.276,y);
    float air = (.33+.38*horizon + .11*(1.-light.z))*sky*light.x;
    vec3 airlight = mix(vec3(.006,.014,.041),vec3(.104,.159,.222),horizon*horizon);
    rgb = airlight * air;
    a = air;

    if (light.z > .001 && cover < .999) {
      float left = .19+.055*sin((x-.223)*8.5);
      float right = .19-.16*sin((x-.529)*6.6);
      vec3 rays = curtain(x, y, left, .118, 1.6)*(1.-smoothstep(.285,.438,x));
      rays += curtain(x, y, right, -.091, 5.7)*smoothstep(.49,.613,x);
      float lower = .18+.053*cos((x-.62)*13.);
      rays += curtain(x, y, lower, .088, 17.4)*.62*smoothstep(.56,.719,x);
      vec3 emission = rays*.61*sky*light.z*(1.-cover);
      rgb += emission;
      a = max(a,max(emission.r,max(emission.g,emission.b)));
    }
  }

  // Upper wind stretches fine ice clouds into long, sparse strands.
  float daylight = (1.-cover)*(1.-light.x)*valley;
  if (daylight > .001 && y < .255) {
    vec3 q = vec3(x*2.8-flowTime*.008, y*6.4+.43*x,flowTime*.004);
    q.y += .12*(texture(volume,q*.62).r-.5);
    float streaks = texture(volume,q).r*.64 + texture(volume,q*2.85).r*.36;
    float ice = smoothstep(.505,.84,streaks)*daylight*band(y,vec4(-.03,.048,.17,.255));
    vec3 tint = mix(vec3(1.),vec3(1.,.79,.56),light.y);
    float alpha = ice*.235;
    rgb = mix(rgb,tint,alpha);
    a += (1.-a)*alpha;
  }

  vec4 ridge = texture(terrain,vec2(x,.5));
  float nearOpen = 1.-smoothstep(ridge.r-.035,ridge.r+.003,y);
  if (y > .28 && valley > .0) {
    float farOpen = 1.-smoothstep(ridge.g-.015,ridge.g+.002,y);
    float saddle = smoothstep(ridge.b-.007,ridge.b+.026,y);
    float left = 1.-smoothstep(.33,.488,x);
    float distant = smoothstep(.28,.314,y)*farOpen*left;
    float mid = saddle*band(y,vec4(.345,.392,.458,.524))*left*nearOpen;
    float basin = band(y,vec4(.448,.56,.722,.876))
                  *band(x,vec4(.12,.27,.604,.805))*nearOpen;
    vec4 clouds = vec4(0.);
    if (distant > .001) {
      over(clouds,vapor(p,vec2(9.1,11.2),.012,0.,1.)*distant*.52);
    }
    if (mid > .001) {
      over(clouds,vapor(p,vec2(6.9,6.4),.021,.73,.96)*mid*.72);
    }
    if (basin > .001) {
      float sunlight = .58+.42*smoothstep(.35,.49,x);
      over(clouds,vapor(p,vec2(4.55,4.1),.024,.59,sunlight)*basin*.63);
    }

    // A separate low stream wraps the cliff. Keep a gap between it and
    // the middle layer so the silhouettes of the ridges stay legible.
    float cliff = 1.-smoothstep(ridge.a-.032,ridge.a,y);
    float path = .819-.062*cos((x-.32)*18.)+.023*sin(25.*x);
    float low = band(y-path,vec4(-.128,-.037,.066,.185))
                *band(x,vec4(.06,.245,.884,1.))*cliff;
    if (low > .001) {
      float sunlight = .36+.54*band(x,vec4(.39,.532,.62,.78));
      vec2 stream = vec2(x,y-.23*path);
      over(clouds,vapor(stream,vec2(4.18,4.72),.033,.94,sunlight)*low*.67);
    }
    clouds *= valley*(1.+.16*cover);
    a = clouds.a;
    rgb = clouds.rgb;
  }

  // Project a moving storm ceiling towards the horizon.
  if (cover > .001 && y < .86) {
    // Continue sampling into the valley instead of clamping all fog below
    // the horizon to one row of voxels.
    float depth = 1./(.81-min(y,.29));
    float down = max(0.,y-.29);
    vec3 q = vec3((x-.45)*2.35*depth-flowTime*.012,depth*1.08+down*3.98,seconds*.005);
    float layer = texture(volume,q).r;
    float relief = texture(volume,q*3.7+vec3(.17,0.,seconds*.009)).r;
    float wisps = texture(volume,q*10.1+vec3(0.,.08,seconds*.016)).r;
    float bank = smoothstep(.13,.89,.63*layer + .30*relief + .14*wisps);
    float horizon = smoothstep(.01,.34,y);
    float backlight = exp(-9.*abs(x-.36)) * (.22+.78*horizon);
    vec3 base = mix(vec3(.35,.417,.50), vec3(.052,.084,.144), light.x);
    vec3 edge = mix(vec3(.97,.97,.94), vec3(.28,.366,.48), light.x);
    edge += light.y*vec3(.05,-.037,-.14);
    float illumination = clamp(.16 + .55*horizon + .61*(.5-bank) + backlight*.29
                         + .13*weather.y - .20*weather.x + .14*weather.z,0.,1.);
    vec3 clouds = mix(base,edge,illumination);
    float height = y + .043*(layer-.5);
    float ceiling = 1.-smoothstep(.239,.346,height);
    float distanceFog = (1.-smoothstep(.32,.854,height)) * (.36+.44*bank)*mix(.28,1.,nearOpen);
    float opacity = ceiling + (1.-ceiling)*distanceFog*(.71+.25*weather.y+.48*weather.z);
    opacity = clamp(opacity * (weather.x*.99+weather.y*.965+weather.z*.86),0.,1.);
    rgb = mix(rgb,clouds,opacity);
    a = a + opacity*(1.-a);
  }
  outColor = vec4(rgb,a);
}
