// Periodic 3D density, shared by the valley and the storm ceiling. Bake
// once on startup so each ray step only needs hardware trilinear sampling.
const SIDE = 64;

function densityVolume(random) {
  const field = new Float32Array(SIDE ** 3);
  let weight = .51;
  for (let n = 4; n <= SIDE; n *= 2) {
    const samples = Float32Array.from({ length: n ** 3 }, random);
    const mask = n - 1;
    const shift = Math.log2(SIDE/n);
    const blends = Float32Array.from({length: SIDE}, (_,i) => {
      const f = (i*n/SIDE) % 1;
      return f*f*(3-2*f);
    });
    let index = 0;
    for (let z=0; z<SIDE; z++) {
      const z0 = (z>>shift)*n*n;
      const z1 = (((z>>shift)+1)&mask)*n*n;
      for (let y=0; y<SIDE; y++) {
        const y0 = (y>>shift)*n;
        const y1 = (((y>>shift)+1)&mask)*n;
        const fy = blends[y], fz = blends[z];
        for (let x=0; x<SIDE; x++) {
          const a = x>>shift, b = (a+1)&mask, fx = blends[x];
          const p = samples[z0+y0+a]*(1-fx)+samples[z0+y0+b]*fx;
          const q = samples[z0+y1+a]*(1-fx)+samples[z0+y1+b]*fx;
          const r = samples[z1+y0+a]*(1-fx)+samples[z1+y0+b]*fx;
          const s = samples[z1+y1+a]*(1-fx)+samples[z1+y1+b]*fx;
          field[index++] += weight*((p*(1-fy)+q*fy)*(1-fz)+(r*(1-fy)+s*fy)*fz);
        }
      }
    }
    weight *= .53;
  }
  return Uint8Array.from(field,v => Math.min(255,Math.max(0,128+(v-.52)*330)));
}

// Masks follow the two valley walls. The nearest outcrop, fire and figure
// must remain entirely in front of drifting vapour at every aspect ratio.
const near = [
  [0,.385],[.04,.44],[.095,.50],[.13,.427],[.169,.436],[.206,.498],
  [.241,.492],[.282,.549],[.326,.607],[.365,.63],[.401,.702],[.425,.723],
  [.45,.82],[.5,.96],[.551,.856],[.577,.747],[.61,.69],[.655,.569],
  [.678,.566],[.706,.604],[.737,.54],[.769,.493],[.785,.5],[.822,.409],[1,.43]
];
const middle = [
  [0,.32],[.087,.34],[.15,.39],[.187,.362],[.22,.395],[.268,.42],
  [.311,.335],[.338,.294],[.363,.31],[.4,.387],[.435,.318],[.448,.286],
  [.467,.321],[.488,.29],[.51,.299],[.545,.255],[.58,.26],[1,.29]
];

// Extra depth cuts. The saddle is behind the central peaks, the lowest
// stream of vapour passes in front of their feet but behind the campsite.
const saddle = [
  [0,.38],[.148,.402],[.22,.39],[.25,.411],[.279,.416],[.31,.388],
  [.336,.358],[.353,.39],[.385,.379],[.402,.388],[.424,.398],[.45,.405],
  [.481,.372],[.506,.364],[1,.35]
];
const cliff = [
  [0,.755],[.05,.849],[.115,.944],[.162,.89],[.214,.902],[.258,.894],
  [.28,.909],[.302,.836],[.329,.83],[.342,.775],[.36,.774],[.369,.826],
  [.383,.842],[.398,.901],[.409,.963],[.432,1],[1,1]
];

function profile(points,x) {
  const i = points.findIndex(p => p[0]>=x);
  if (i<=0) return points[0][1];
  const [ax,ay]=points[i-1], [bx,by]=points[i];
  return ay+(by-ay)*(x-ax)/(bx-ax);
}

export function bindCloudField(gl, program, random) {
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,SIDE,SIDE,SIDE,0,gl.RED,gl.UNSIGNED_BYTE,densityVolume(random));
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(program,'volume'),1);

  const width = 1024;
  const terrain = new Uint8Array(width*4);
  for (let i=0; i<width; ++i) {
    const x = i/(width-1);
    terrain[i*4]   = Math.round(255*profile(near,x));
    terrain[i*4+1] = Math.round(255*profile(middle,x));
    terrain[i*4+2] = Math.round(255*profile(saddle,x));
    terrain[i*4+3] = Math.round(255*profile(cliff,x));
  }
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,1,0,gl.RGBA,gl.UNSIGNED_BYTE,terrain);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program,'terrain'),2);
  gl.activeTexture(gl.TEXTURE0);
}
