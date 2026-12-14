// The photograph already supplies the star field. Sample it once to find
// isolated highlights, then vary only their scintillation, never their positions.
const random = (min,max) => min + Math.random()*(max-min);

export class NightSky {
  constructor() {
    this.stars = [];
    this.reset();
  }

  sample(photo) {
    if (!photo?.naturalWidth || photo.src === this.source) return;
    this.source = photo.src;
    const probe = document.createElement('canvas');
    const w = probe.width = Math.round(photo.naturalWidth/2);
    const h = probe.height = Math.floor(photo.naturalHeight*.115);
    const g = probe.getContext('2d', { willReadFrequently: true });
    g.drawImage(photo,0,0,photo.naturalWidth,h*2,0,0,w,h);
    const pixels = g.getImageData(0,0,w,h).data;
    const stars = [];
    const stride = 68;
    for (let y=5; y<h-5; y+=stride) {
      for (let x=5; x<w-5; x+=stride) {
        let best = 65, sx, sy;
        for (let j=y; j<Math.min(y+stride,h-4); j++) {
          for (let i=x; i<Math.min(x+stride,w-4); i++) {
            const k = (j*w+i)*4+1;
            const local = (pixels[k-12]+pixels[k+12]+pixels[k-12*w]+pixels[k+12*w])*.25;
            const excess = pixels[k]-local;
            if (excess > best) { best=excess; sx=i; sy=j; }
          }
        }
        if (sx === undefined) continue;
        const strength = Math.min(1,best/182);
        stars.push({
          x: (sx+.5)/w, y: (sy+.5)*2/photo.naturalHeight,
          color: sx%5 === 0 ? '#ffecd3' : '#e1efff',
          phase: sx*.79+sy*1.42, speed: 1.7+(sx%11)*.32, strength
        });
      }
    }
    this.stars = stars;
  }

  drawStars(ctx, scene, t, opacity) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const star of this.stars) {
      const {x,y} = scene.imgToScreen(star.x,star.y);
      if (x<0 || x>scene.width || y<0) continue;
      const pulse = t*star.speed + star.phase;
      const flicker = .75 + .16*Math.sin(pulse) + .09*Math.sin(pulse*2.37);
      const strength = star.strength;
      ctx.fillStyle = star.color;
      const alpha = opacity * strength * flicker * (1-star.y*2.6);
      if (strength > .8) {
        ctx.globalAlpha = alpha * .15;
        ctx.beginPath();
        ctx.arc(x,y,2.1,0,2*Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x,y,.43+.53*strength,0,2*Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }

  reset() {
    this.trails = [];
    this.showerIn = random(8,16);
    this.singleIn = random(27,46);
  }

  // The radiant lies above the visible sky. All members of a shower
  // diverge from that point, with one brighter meteor near the peak.
  spawn(shower, compact) {
    const fromRight = Math.random() < .5;
    const radiant = random(.87,1.07);
    const startY = random(-.62,-.21);
    const peak = random(2.6,4.2);
    const delays = shower
      ? [0,random(.8,1.7),peak-.27,peak,peak+.19,peak+random(1,2),peak+random(2.8,4.6)]
      : [0];
    for (const [i, delay] of delays.entries()) {
      if (compact && i===2) continue;
      const bright = i===3;
      const u = shower ? (i*.377 + random(.07,.24))%1 : Math.random();
      const x = .25+.52*u;
      const y = random(.08,.53);
      const span = Math.min(random(.26,.59),(.91-y)/(y-startY),(x-.02)/(radiant-x));
      this.trails.push({
        age: -delay-(delay ? random(-.09,.09) : 0),
        x: fromRight ? x : 1-x, y,
        dx: (radiant-x)*span*(fromRight ? -1 : 1), dy: (y-startY)*span,
        duration: bright ? .81 : random(.41,.73),
        brightness: bright ? 1 : random(.43,.81),
        tail: bright ? .72 : random(.32,.62),
        color: bright ? '255,229,191' : '181,216,255'
      });
    }
  }

  drawMeteors(ctx, scene, dt, opacity) {
    const {width, isCompactViewport} = scene;
    const { y:bottom, drawH } = scene.imgToScreen(.5,.251);
    const top = Math.max(0,bottom - drawH*.251);
    const height = bottom - top;
    if (height < 42 || dt <= 0) return;
    this.showerIn -= dt;
    this.singleIn -= dt;
    if (this.showerIn <= 0) {
      this.spawn(true,isCompactViewport);
      this.showerIn = random(115,215);
      this.singleIn = random(30,55);
    } else if (this.singleIn <= 0 && this.showerIn > 8) {
      this.spawn(false,isCompactViewport);
      this.singleIn = random(25,57);
    }
    if (!this.trails.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i=this.trails.length-1; i>=0; i--) {
      const m = this.trails[i];
      m.age += dt;
      if (m.age < 0) continue;
      const t = m.age/m.duration;
      if (t >= 1) { this.trails.splice(i,1); continue; }
      const length = Math.min(t,m.tail);
      const x = (m.x + t*m.dx)*width, y = top+(m.y+t*m.dy)*height;
      const tx = x-length*m.dx*width, ty = y-length*m.dy*height;
      const power = m.brightness * opacity * Math.min(1,t*6) * Math.min(1,(1-t)*2.25);
      const trail = ctx.createLinearGradient(x,y,tx,ty);
      trail.addColorStop(0,'#f6fbff');
      trail.addColorStop(.22,'rgba('+m.color+',.68)');
      trail.addColorStop(1,'rgba('+m.color+',0)');
      ctx.strokeStyle = trail;
      ctx.beginPath();
      ctx.moveTo(tx,ty);
      ctx.lineTo(x,y);
      ctx.globalAlpha = power*.12;
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.globalAlpha = power;
      ctx.lineWidth = .44+.86*m.brightness;
      ctx.stroke();
      const size = 5*m.brightness;
      const glow = ctx.createRadialGradient(x,y,0,x,y,size);
      glow.addColorStop(0,'#fff');
      glow.addColorStop(.27,'rgba('+m.color+',.34)');
      glow.addColorStop(1,'rgba('+m.color+',0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x-size,y-size,size*2,size*2);
    }
    ctx.restore();
  }
}
