import { bindCloudField } from './cloudField.js';
import fragment from './alpine.frag?raw';
import { SCENE_FEATURES } from './sceneFeatures.js';

const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4(p*2.-1., 0., 1.);
  uv = vec2(p.x, 1.-p.y);
}`;

// Only light and vapour pass through the GPU buffer. The native image stays in
// the DOM at display resolution, including on hardware with a small texture limit.
export class AlpineSky {
  constructor(parent) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'alpine-sky';
    this.light = [0, 0, 0];
    this.mix = [0, 0, 0];
    this.last = -1;
    this.active = false;
    this.gl = this.canvas.getContext('webgl2', {
      alpha: true, antialias: false, depth: false, powerPreference: 'low-power'
    });
    if (!this.gl) return;
    this.canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      this.setActive(false);
    });
    this.canvas.addEventListener('webglcontextrestored', () => this.init());
    parent.append(this.canvas);
    this.init();
  }

  setActive(value) {
    this.active = value;
    this.canvas.parentElement?.classList.toggle('has-sky', value);
    this.canvas.hidden = !value;
  }

  init() {
    const gl = this.gl;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('Using canvas atmosphere', gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      this.setActive(false);
      return;
    }
    gl.useProgram(program);
    this.uniform = Object.fromEntries(['seconds','flowTime','framing','weather','light','valley']
      .map(name => [name, gl.getUniformLocation(program, name)]));
    let seed = 9389;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const tile = Uint8Array.from({length: 256*256}, () => random()*256);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, tile);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    bindCloudField(gl, program, random);
    this.last = -1;
    this.setActive(true);
  }

  draw(t, scene) {
    if (!this.active) return;
    const {width, height, state, prefersReducedMotion} = scene;
    const {lightKey, weather, timePhase} = state;
    const gl = this.gl, u = this.uniform;
    // Integrate gusts so changing weather alters speed without moving a bank
    // instantly to a new position. Skip time spent away from the cover.
    if (t >= this.last && t-this.last < 1/15 - .003 && !prefersReducedMotion) return;
    const elapsed = t-this.last;
    if (this.last < 0 || prefersReducedMotion || elapsed < 0) {
      this.flowTime = t;
    } else {
      this.flowTime += Math.min(elapsed, .15) * (.67 + .39*scene.getWind(t));
    }
    const fade = this.last < 0 || prefersReducedMotion || elapsed < 0 ? 1 : 1-Math.exp(-elapsed*3.4);
    this.last = t;
    const budget = scene.isCompactViewport ? 270000 : 560000;
    const scale = Math.min(1, Math.sqrt(budget/(width*height)));
    const w = Math.round(width*scale), h = Math.round(height*scale);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    ['rain','snow','mist'].forEach((kind, i) => {
      this.mix[i] += (Number(kind === weather) - this.mix[i])*fade;
    });
    const {x,y,drawW,drawH} = scene.imgToScreen(0,0);
    gl.uniform4f(u.framing,-x/drawW,(scene.stageParallaxY-y)/drawH,width/drawW,height/drawH);
    gl.uniform1f(u.seconds,t);
    gl.uniform1f(u.flowTime, this.flowTime);
    gl.uniform3fv(u.weather, this.mix);
    const aurora = SCENE_FEATURES.auroraFlow && lightKey === 'night';
    const target = [Number(lightKey === 'night'), Number(lightKey === 'golden'),
      aurora ? (timePhase === 'dusk' ? .63 : 1) : 0];
    for (let i=0; i<3; i++) this.light[i] += (target[i] - this.light[i])*fade;
    gl.uniform3fv(u.light, this.light);
    gl.uniform1f(u.valley, Number(SCENE_FEATURES.cloudShimmer));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
