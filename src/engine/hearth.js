// A small, local heat grid. Fuel pockets fluctuate independently between the
// logs. Each tick advects heat upwards with a crosswind and cools the edges.
const W = 64, H = 84;
export class Hearth {
  constructor() {
    const surface = document.createElement('canvas');
    surface.width = W;
    surface.height = H;
    this.ctx = surface.getContext('2d');
    this.pixels = this.ctx.createImageData(W,H);
    this.field = new Float32Array(W*H);
    this.reset();
  }

  reset() {
    this.field.fill(0);
    // Prime the full height even for a single reduced-motion frame.
    this.acc = H / (2*48);
    this.clock = 0;
  }

  step(wind, force) {
    const heat = this.field;
    const t = this.clock += 1/48;
    // Three fuel beds flicker out of phase. The central log burns longest.
    const left = .57 + .23*Math.sin(t*9.3);
    const centre = .91 + .16*Math.sin(t*13.4+.8);
    const right = .64 + .25*Math.sin(t*7.7+2);
    for (let x = 9; x < W-9; ++x) {
      const fuel = left*Math.max(0,1-((x-18)/8)**2) +
        centre*Math.max(0,1-((x-31)/9)**2) +
        right*Math.max(0,1-((x-44)/7)**2);
      heat[W*(H-2)+x] = heat[W*(H-1)+x] = fuel*force*(.73+.53*Math.random());
    }
    for (let y = 0; y < H-2; y++) {
      const f = 1-y/H;
      const drift = Math.max(-1.45,Math.min(1.45,wind))*(.10+.24*f) +
        Math.sin(y*.14+t*11)*(.15+f*.69) + Math.sin(t*5+f*5)*.37;
      for (let x = 3; x < W-3; x++) {
        const jitter = .82*(Math.random()-.5);
        const from = Math.max(1, Math.min(W-2.01, x-drift+(x-W*.5)*.022+jitter));
        const ix = Math.floor(from);
        const frac = from-ix;
        const i = (y+2)*W+ix;
        const v = heat[i]*(1-frac) + heat[i+1]*frac;
        heat[y*W+x] = Math.max(0, .93*v+.035*(heat[i-1]+heat[i+2]) - .014 - Math.random()*.019);
      }
    }
  }

  // Cache the local albedo once per light change. Preserve the actual stone
  // and armour relief, attenuating the reflected firelight towards the sky.
  prepareReflection(photo) {
    if (!photo?.naturalWidth || photo.src === this.source) return;
    this.source = photo.src;
    const patch = document.createElement('canvas');
    patch.width = 480;
    patch.height = 300;
    const g = patch.getContext('2d');
    g.drawImage(photo, .248*photo.naturalWidth, .835*photo.naturalHeight,
      .12*photo.naturalWidth, .165*photo.naturalHeight, 0,0,480,300);
    const buffer = g.getImageData(0,0,480,300);
    for (let i=0; i<buffer.data.length; i+=4) {
      const x = (i/4 % 480)/480, y = Math.floor(i/1920)/300;
      const d = Math.hypot((x-.5)*2,(y-.5)*1.7);
      const facing = Math.max(0, Math.min(1, (y-.32)*7 + (x-.65)*4));
      const value = Math.min(1,buffer.data[i]/160);
      const weight = Math.max(0,1-d)**2 * facing * value;
      buffer.data[i] = 255;
      buffer.data[i+1] = 151;
      buffer.data[i+2] = 58;
      buffer.data[i+3] = weight*255;
    }
    g.putImageData(buffer,0,0);
    this.reflection = patch;
  }

  bounce(ctx, anchor, intensity) {
    if (!this.reflection) return;
    const {x,y,drawW,drawH} = anchor;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(.75, intensity);
    ctx.drawImage(this.reflection,x-.06*drawW,y-.0814*drawH,.12*drawW,.165*drawH);
    ctx.restore();
  }

  draw(ctx, dt, anchor, wind, force, opacity) {
    this.acc += dt;
    while (this.acc >= 1/48) {
      this.step(wind, Math.min(1.53,force*1.12));
      this.acc -= 1/48;
    }
    let energy = 0;
    const pixels = this.pixels.data;
    for (let i = 0; i < this.field.length; i++) {
      const v = this.field[i];
      energy += v;
      pixels[4*i] = 255;
      pixels[4*i+1] = 54+v*269;
      pixels[4*i+2] = v*v*204;
      const y = Math.floor(i/W);
      pixels[4*i+3] = Math.min(223,v*552) * Math.min(1,(H-y)/12,y/14);
    }
    this.bounce(ctx, anchor, opacity * Math.max(0, energy/590 - .34));
    this.ctx.putImageData(this.pixels,0,0);
    const s = anchor.drawH / 1350;
    ctx.save();
    ctx.globalAlpha = Math.min(.82, opacity*.85);
    ctx.translate(anchor.x-4*s,anchor.y+9*s);
    ctx.drawImage(this.ctx.canvas, -W*s*.5,-H*s,W*s,H*s);
    ctx.restore();
  }
}
