// The horizon is traced in the native coordinate system of all three panoramas.
// The centre summits intentionally hide the wings and the body at different times.
const ridge = [
  [0,.328],[.03,.337],[.055,.36],[.085,.338],[.151,.388],[.19,.363],
  [.223,.391],[.28,.354],[.31,.322],[.328,.307],[.338,.294],[.346,.305],
  [.359,.3],[.371,.327],[.388,.313],[.41,.347],[.438,.306],[.449,.285],
  [.464,.312],[.488,.3],[.503,.285],[.518,.291],[.532,.281],[.542,.26],
  [.549,.268],[.555,.277],[.565,.267],[.578,.262],[.585,.267],[.598,.297],
  [.605,.302],[.615,.286],[.629,.3],[.652,.29],[.686,.317],[.713,.306],
  [.726,.317],[.75,.288],[.775,.315],[.794,.294],[.837,.309],[.849,.327],
  [.868,.32],[.89,.341],[.93,.301],[.97,.334],[1,.327]
];

const palettes = {
  night: ['#050e1b','#0a1829','#142739','#395463','#759ba5'],
  golden: ['#281c21','#36242a','#512f2b','#874c33','#edac65'],
  day: ['#162233','#25354a','#334862','#5c7186','#adc3d0']
};
const {sin, cos} = Math;

// Model axes: x towards the snout, y up, z towards the near wing.
// Roll before yaw so a bank really changes the projected span and exposes
// the underside of the opposite wing. Pitch follows the world-space path.
function camera(bank, yaw, pitch) {
  const cb = cos(bank), sb = sin(bank), cy = cos(yaw), sy = sin(yaw);
  const cp = cos(pitch), sp = sin(pitch);
  return ([x,y,z]) => {
    const up = y*cb - z*sb, across = y*sb + z*cb;
    const along = x*cy - across*sy;
    const lens = 20 / (20 - x*sy - across*cy);
    return [(along*cp + up*sp)*lens, (along*sp - up*cp)*lens];
  };
}

function paint(g, colour, vertices) {
  g.beginPath();
  g.moveTo(...vertices[0]);
  for (let i=1; i<vertices.length; ++i) g.lineTo(...vertices[i]);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
}

// Each joint is a 3D centre and a tapered radius. Draw the projected outline
// of a tube, using its local tangent to keep the neck and tail continuous.
function limb(g, project, colour, joints) {
  const line = joints.map(project);
  const left = [], right = [];
  for (let i=0; i<line.length; ++i) {
    const a = line[Math.max(0,i-1)], b = line[Math.min(i+1,line.length-1)];
    const dx = b[0]-a[0], dy = b[1]-a[1];
    const r = joints[i][3] / Math.max(.001, Math.hypot(dx,dy));
    const [x,y] = line[i];
    left.push([x+dy*r,y-dx*r]);
    right.push([x-dy*r,y+dx*r]);
  }
  paint(g,colour,left.concat(right.reverse()));
}

function wing(g, project, palette, side, phase, amplitude) {
  // The elbow pitches first, the wrist follows and the outer digits lag.
  // During recovery the wrist folds back to reduce the area facing the air.
  const beat = a => amplitude * sin(phase-a);
  const fold = amplitude * Math.max(0, cos(phase-.4));
  const bone = ([x,y,z], length, elevation, sweep) => {
    const reach = length*cos(elevation);
    return [x + reach*sin(sweep), y + length*sin(elevation), z + side*reach*cos(sweep)];
  };
  const root = [.25,.054,side*.113];
  const elbow = bone(root, .65, .26+beat(0), -.42-.27*fold);
  const wrist = bone(elbow,.88,.08+beat(.27),.47+.13*fold);
  const bend = .035 + beat(.54);
  const tip = bone(wrist,1.57,bend,-.76-.14*fold);
  const fingers = [
    tip, bone(wrist,1.39,bend-.055,-1.15-.12*fold),
    bone(wrist,1.32,bend-.10,-1.54-.10*fold),
    bone(wrist,1.16,bend-.15,-1.98-.10*fold),
    [-.51,.015,side*.46],[-.38,.02,side*.07]
  ];
  const edge = project(wrist);
  const tint = side < 0 ? palette[2] : palette[1];
  const end = project(tip);
  const web = g.createLinearGradient(...edge,...end);
  web.addColorStop(0, palette[0]);
  web.addColorStop(.55,tint);
  web.addColorStop(1,palette[3]);
  // Scallops trail under tension between the finger bones.
  g.beginPath();
  g.moveTo(...project(root));
  g.lineTo(...project(elbow));
  g.lineTo(...edge);
  g.lineTo(...end);
  for (let i=1; i<fingers.length; ++i) {
    const a=fingers[i-1], b=fingers[i];
    const bow = a.map((v,j) => .39*(v+b[j]) + .22*wrist[j]);
    g.quadraticCurveTo(...project(bow), ...project(b));
  }
  g.closePath();
  g.fillStyle = web;
  g.fill();
  for (const digit of fingers) {
    limb(g,project,palette[0],[[...wrist,.024],[...digit,.004]]);
  }
  limb(g,project,palette[0],[[...root,.084],[...elbow,.055],[...wrist,.041],[...tip,.006]]);
  const hook = bone(wrist,.158,.42+beat(.34),1.23);
  limb(g,project,palette[0],[[...wrist,.034],[...hook,.001]]);
  g.strokeStyle = palette[4];
  g.lineWidth = .012;
  g.globalAlpha = .58;
  g.beginPath();
  g.moveTo(...project(elbow));
  g.lineTo(...edge);
  g.lineTo(...end);
  g.stroke();
  g.globalAlpha = 1;
}

function body(g, project, d, t, palette) {
  const wave = t*1.55+d.altSeed;
  const spine = [];
  for (let i=18; i>=1; --i) {
    const s = i/18;
    spine.push([-.42-1.86*s, -.025+.21*s*sin(wave-4*s),
      .37*s*sin(wave*.8-3.7*s), .091*(1-s)+.007]);
  }
  spine.push([-.46,0,0,.10],[-.19,.017,0,.157],[.14,.02,0,.216],[.35,.035,0,.17],
    [.52,.044,0,.115],[.73,.017,0,.075],[.88,.044,0,.064],[1.09,.126,0,.084]);
  limb(g,project,palette[0],spine);
  // The catches of light travel over the top of the back as the torso rolls.
  const crest = spine.map(([x,y,z,r]) => [x,y+r*.81,z,r*.16]);
  limb(g,project,palette[2],crest);
  for (let i=7; i<crest.length-1; ++i) {
    const [x,y,z,r] = crest[i];
    paint(g,palette[1],[[x-.066,y-.02,z],[x-.12,y+.028+3.5*r,z],[x+.035,y-.04,z]].map(project));
  }
  for (const s of [-1,1]) {
    const tuck = s*.055 + .035*sin(wave);
    const foot = [-.68+tuck,-.205,s*.16];
    limb(g,project,palette[0],[[-.21,-.04,s*.07,.09],[-.35+tuck,-.199,s*.14,.073],
      [-.52+tuck,-.124,s*.17,.04],[...foot,.028]]);
    for (let j=-1; j<=1; ++j) {
      limb(g,project,palette[1],[[...foot,.018],[-.778+tuck,-.224+j*.031,s*.17,.007],
        [-.8+tuck,-.26+j*.032,s*.177,.002]]);
    }
    limb(g,project,palette[1],[[1.105,.193,s*.055,.038],[.966,.242,s*.102,.021],
      [.825,.326,s*.152,.003]]);
  }
  paint(g,palette[0],[[.965,.093,0],[1.065,.234,0],[1.204,.208,0],
    [1.267,.153,0],[1.425,.137,0],[1.39,.048,0],[1.17,.032,0],[1.09,.016,0]].map(project));
  limb(g,project,palette[2],[[1.05,.152,.067,.049],[1.203,.173,.074,.026],[1.31,.126,.052,.003]]);
}

export function drawDragon(scene,ctx,d,t,pos,pitch,size,opacity,light,bank) {
  const buf = scene.dragonCanvas, g = scene.dragonCtx;
  const res = 2;
  const yaw = .32*sin(d.u*7.8-.65) + .19;
  const project = camera(bank,yaw,pitch);
  const palette = palettes[light];
  g.clearRect(0,0,buf.width,buf.height);
  g.save();
  g.translate(buf.width*.5,buf.height*.5);
  g.scale(size*res*d.dir,size*res);
  wing(g,project,palette,-1,d.flapPhase,d.amplitude);
  body(g,project,d,t,palette);
  wing(g,project,palette,1,d.flapPhase,d.amplitude);
  g.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0,0);
  for (const [x,y] of ridge) {
    const p = scene.imgToScreen(x,y);
    ctx.lineTo(p.x,p.y);
  }
  ctx.lineTo(scene.width,0);
  ctx.closePath();
  ctx.clip();
  ctx.globalAlpha = opacity;
  const heave = .1*size*d.amplitude*sin(d.flapPhase-.82);
  ctx.drawImage(buf,pos.x-buf.width/(2*res),pos.y+heave-buf.height/(2*res),buf.width/res,buf.height/res);
  ctx.restore();
}
