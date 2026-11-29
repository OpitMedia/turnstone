// The WebGL renderer: one atlas texture, one buffer per chunk, a small shader that lights each
// face from whichever way "up" is at the moment (so the floor stays bright when the world turns),
// distance fog, and a wireframe box around the block the lamplighter is aiming at.

const CHUNK_VERT = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute float aAO;
attribute vec3 aNormal;
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform vec3 uUp;
varying vec2 vUV;
varying float vLight;
varying float vFog;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vUV = aUV;
  float facing = max(dot(aNormal, uUp), 0.0);
  float light = 0.40 + 0.50 * facing + 0.10 * max(aNormal.y, 0.0);
  vLight = light * aAO;
  vFog = clamp((length(aPos - uEye) - 30.0) / 48.0, 0.0, 1.0);
}`;

const CHUNK_FRAG = `
precision mediump float;
uniform sampler2D uAtlas;
uniform vec3 uFogColor;
varying vec2 vUV;
varying float vLight;
varying float vFog;
void main() {
  vec3 texel = texture2D(uAtlas, vUV).rgb;
  vec3 lit = texel * vLight;
  gl_FragColor = vec4(mix(lit, uFogColor, vFog), 1.0);
}`;

const LINE_VERT = `
attribute vec3 aPos;
uniform mat4 uViewProj;
uniform vec3 uOffset;
uniform float uScale;
void main() {
  gl_Position = uViewProj * vec4(uOffset + aPos * uScale, 1.0);
}`;

const LINE_FRAG = `
precision mediump float;
uniform vec4 uColor;
void main() {
  gl_FragColor = uColor;
}`;

const FOG = [0.043, 0.055, 0.094];

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader failed');
  return shader;
}

function program(gl, vertSrc, fragSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vertSrc));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fragSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'program failed');
  return prog;
}

/** Column-major 4x4 multiply: out = a * b. */
export function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      out[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

/** A perspective matrix, `fov` in radians. */
export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function norm(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

/** A view matrix from an eye point and an oriented camera frame. */
export function viewMatrix(eye, fwd, up) {
  const r = norm(cross(fwd, up));
  const u = cross(r, fwd);
  const out = new Float32Array(16);
  out[0] = r[0];
  out[1] = u[0];
  out[2] = -fwd[0];
  out[3] = 0;
  out[4] = r[1];
  out[5] = u[1];
  out[6] = -fwd[1];
  out[7] = 0;
  out[8] = r[2];
  out[9] = u[2];
  out[10] = -fwd[2];
  out[11] = 0;
  out[12] = -(r[0] * eye[0] + r[1] * eye[1] + r[2] * eye[2]);
  out[13] = -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]);
  out[14] = fwd[0] * eye[0] + fwd[1] * eye[1] + fwd[2] * eye[2];
  out[15] = 1;
  return out;
}

export function createRenderer(canvas, atlasCanvas, fov) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false }) ||
    canvas.getContext('webgl', { antialias: true, alpha: false });
  if (!gl) throw new Error('no WebGL');
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  gl.clearColor(FOG[0], FOG[1], FOG[2], 1);

  const chunkProg = program(gl, CHUNK_VERT, CHUNK_FRAG);
  const chunkLoc = {
    pos: gl.getAttribLocation(chunkProg, 'aPos'),
    uv: gl.getAttribLocation(chunkProg, 'aUV'),
    ao: gl.getAttribLocation(chunkProg, 'aAO'),
    normal: gl.getAttribLocation(chunkProg, 'aNormal'),
    viewProj: gl.getUniformLocation(chunkProg, 'uViewProj'),
    eye: gl.getUniformLocation(chunkProg, 'uEye'),
    up: gl.getUniformLocation(chunkProg, 'uUp'),
    atlas: gl.getUniformLocation(chunkProg, 'uAtlas'),
    fog: gl.getUniformLocation(chunkProg, 'uFogColor'),
  };

  const lineProg = program(gl, LINE_VERT, LINE_FRAG);
  const lineLoc = {
    pos: gl.getAttribLocation(lineProg, 'aPos'),
    viewProj: gl.getUniformLocation(lineProg, 'uViewProj'),
    offset: gl.getUniformLocation(lineProg, 'uOffset'),
    scale: gl.getUniformLocation(lineProg, 'uScale'),
    color: gl.getUniformLocation(lineProg, 'uColor'),
  };

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const chunks = new Map();
  const proj = new Float32Array(16);

  // A unit cube's twelve edges, for the aiming box.
  const EDGES = [];
  const corners = [
    [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1],
    [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1],
  ];
  const pairs = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (const [a, b] of pairs) EDGES.push(...corners[a], ...corners[b]);
  const edgeBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, edgeBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(EDGES), gl.STATIC_DRAW);

  /** Upload (or replace) one chunk's mesh. */
  function upload(key, mesh) {
    let entry = chunks.get(key);
    if (!entry) {
      entry = { vbo: gl.createBuffer(), ibo: gl.createBuffer(), count: 0 };
      chunks.set(key, entry);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, entry.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    entry.count = mesh.count;
  }

  function resize(width, height) {
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  }

  function setProjection(width, height) {
    const p = perspective(fov, Math.max(0.2, width / Math.max(1, height)), 0.08, 260);
    proj.set(p);
  }

  /**
   * Paint one frame. `eye` and `fwd` place the camera, `up` is the current visual up (it rolls
   * while the world turns), and `aim` is the block under the crosshair, outlined when present.
   */
  function draw(eye, fwd, up, aim, highlight) {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const view = viewMatrix(eye, fwd, up);
    const viewProj = multiply(proj, view);

    gl.useProgram(chunkProg);
    gl.uniformMatrix4fv(chunkLoc.viewProj, false, viewProj);
    gl.uniform3f(chunkLoc.eye, eye[0], eye[1], eye[2]);
    gl.uniform3f(chunkLoc.up, up[0], up[1], up[2]);
    gl.uniform3f(chunkLoc.fog, FOG[0], FOG[1], FOG[2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(chunkLoc.atlas, 0);

    for (const [key, entry] of chunks) {
      if (entry.count === 0) continue;
      const cx = ((key % 5) + 0.5) * 16;
      const cy = ((Math.floor(key / 5) % 5) + 0.5) * 16;
      const cz = (Math.floor(key / 25) + 0.5) * 16;
      // Skip chunks wholly behind the eye.
      const dx = cx - eye[0];
      const dy = cy - eye[1];
      const dz = cz - eye[2];
      if (dx * fwd[0] + dy * fwd[1] + dz * fwd[2] < -14) continue;

      gl.bindBuffer(gl.ARRAY_BUFFER, entry.vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.ibo);
      gl.enableVertexAttribArray(chunkLoc.pos);
      gl.vertexAttribPointer(chunkLoc.pos, 3, gl.FLOAT, false, 36, 0);
      gl.enableVertexAttribArray(chunkLoc.uv);
      gl.vertexAttribPointer(chunkLoc.uv, 2, gl.FLOAT, false, 36, 12);
      gl.enableVertexAttribArray(chunkLoc.ao);
      gl.vertexAttribPointer(chunkLoc.ao, 1, gl.FLOAT, false, 36, 20);
      gl.enableVertexAttribArray(chunkLoc.normal);
      gl.vertexAttribPointer(chunkLoc.normal, 3, gl.FLOAT, false, 36, 24);
      gl.drawElements(gl.TRIANGLES, entry.count, gl.UNSIGNED_INT, 0);
    }

    if (aim) {
      gl.useProgram(lineProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, edgeBuffer);
      gl.enableVertexAttribArray(lineLoc.pos);
      gl.vertexAttribPointer(lineLoc.pos, 3, gl.FLOAT, false, 12, 0);
      gl.uniformMatrix4fv(lineLoc.viewProj, false, viewProj);
      gl.uniform3f(lineLoc.offset, aim.x - 0.004, aim.y - 0.004, aim.z - 0.004);
      gl.uniform1f(lineLoc.scale, 1.008);
      const pulse = highlight ?? 0.55;
      gl.uniform4f(lineLoc.color, 1.0, 0.82, 0.35, pulse);
      gl.drawArrays(gl.LINES, 0, 24);
      gl.disableVertexAttribArray(chunkLoc.pos);
      gl.disableVertexAttribArray(chunkLoc.uv);
      gl.disableVertexAttribArray(chunkLoc.ao);
      gl.disableVertexAttribArray(chunkLoc.normal);
      gl.disableVertexAttribArray(lineLoc.pos);
    }
  }

  return { gl, upload, resize, setProjection, draw, projection: proj };
}
