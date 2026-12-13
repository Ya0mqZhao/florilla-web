/* Florilla Web - tiny WebGL2 renderer for the meadow walk.
   One shader, instanced meshes, linear fog, warm hemisphere light.
   No dependencies. */

/* ---------- small matrix helpers (column-major, like WebGL wants) ---------- */

export function mIdentity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function mMul(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function mTranslate(x, y, z) {
  const m = mIdentity();
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}

export function mScale(x, y, z) {
  const m = mIdentity();
  m[0] = x; m[5] = y; m[10] = z;
  return m;
}

export function mRotX(a) {
  const m = mIdentity(), c = Math.cos(a), s = Math.sin(a);
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
  return m;
}

export function mRotY(a) {
  const m = mIdentity(), c = Math.cos(a), s = Math.sin(a);
  m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
  return m;
}

export function mRotZ(a) {
  const m = mIdentity(), c = Math.cos(a), s = Math.sin(a);
  m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
  return m;
}

export function point(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

export function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

/* View matrix from eye position and yaw/pitch (yaw 0 looks towards -z). */
export function viewMatrix(eye, yaw, pitch, out = new Float32Array(16)) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const fx = sy * cp, fy = sp, fz = -cy * cp;   // forward
  const rx = cy, ry = 0, rz = sy;               // right
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  const uLen = Math.hypot(ux, uy, uz) || 1;
  const nx = ux / uLen, ny = uy / uLen, nz = uz / uLen;
  out[0] = rx; out[1] = nx; out[2] = -fx; out[3] = 0;
  out[4] = ry; out[5] = ny; out[6] = -fy; out[7] = 0;
  out[8] = rz; out[9] = nz; out[10] = -fz; out[11] = 0;
  out[12] = -(rx * eye[0] + ry * eye[1] + rz * eye[2]);
  out[13] = -(nx * eye[0] + ny * eye[1] + nz * eye[2]);
  out[14] = (fx * eye[0] + fy * eye[1] + fz * eye[2]);
  out[15] = 1;
  return out;
}

/* ---------- shaders ---------- */

const VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in float aFlex;
layout(location = 4) in float aPart;

layout(location = 5) in vec3 iPos;
layout(location = 6) in vec3 iScale;
layout(location = 7) in float iYaw;
layout(location = 8) in vec3 iTint;
layout(location = 9) in float iSpin;

uniform mat4 uVP;
uniform float uTime;
uniform float uWind;

out vec3 vCol;
out vec3 vNrm;
out vec3 vWorld;

void main() {
  float c = cos(iYaw), s = sin(iYaw);
  float cs = cos(iSpin), ss = sin(iSpin);
  vec3 p0 = aPos * iScale;
  vec3 p = vec3(p0.x * cs - p0.y * ss, p0.x * ss + p0.y * cs, p0.z);
  vec3 wp = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iPos;

  float sway = aFlex * uWind;
  float ph = iPos.x * 0.55 + iPos.z * 0.85;
  wp.x += sin(uTime * 1.7 + ph) * sway;
  wp.z += cos(uTime * 1.3 + ph * 1.4) * sway * 0.6;

  vec3 n0 = vec3(aNrm.x * cs - aNrm.y * ss, aNrm.x * ss + aNrm.y * cs, aNrm.z);
  vec3 n = vec3(c * n0.x + s * n0.z, n0.y, -s * n0.x + c * n0.z);

  vCol = mix(aCol, iTint, aPart);
  vNrm = n;
  vWorld = wp;
  gl_Position = uVP * vec4(wp, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;

in vec3 vCol;
in vec3 vNrm;
in vec3 vWorld;

uniform vec3 uCam;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;

out vec4 outColor;

void main() {
  vec3 n = normalize(vNrm);
  n = gl_FrontFacing ? n : -n;
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 amb = mix(uGroundAmb, uSkyAmb, n.y * 0.5 + 0.5);
  vec3 col = vCol * (amb + uSunColor * ndl);
  float d = distance(vWorld, uCam);
  float f = smoothstep(uFogNear, uFogFar, d);
  col = mix(col, uFogColor, f);
  outColor = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error('Shader: ' + gl.getShaderInfoLog(sh));
  }
  return sh;
}

/* ---------- renderer ---------- */

export const INSTANCE_FLOATS = 11;

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.canvas = canvas;

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Link: ' + gl.getProgramInfoLog(prog));
    }
    this.prog = prog;

    const u = (n) => gl.getUniformLocation(prog, n);
    this.u = {
      vp: u('uVP'), time: u('uTime'), wind: u('uWind'),
      cam: u('uCam'), fogColor: u('uFogColor'),
      fogNear: u('uFogNear'), fogFar: u('uFogFar'),
      sunDir: u('uSunDir'), sunColor: u('uSunColor'),
      skyAmb: u('uSkyAmb'), groundAmb: u('uGroundAmb'),
    };

    this.atlas = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      .map((n) => gl.getAttribLocation(prog, [
        'aPos', 'aNrm', 'aCol', 'aFlex', 'aPart',
        'iPos', 'iScale', 'iYaw', 'iTint', 'iSpin',
      ][n]));

    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);

    this.dpr = 1;
    this.width = 1;
    this.height = 1;
  }

  resize(w, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.width = w;
    this.height = h;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /* Build a mesh from a geometry object and an instance capacity. */
  mesh(geo, capacity = 1) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const attrib = (index, data, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, 0, 0);
      return buf;
    };

    const count = geo.p.length / 3;
    const buffers = {
      pos: attrib(this.atlas[0], geo.p, 3),
      nrm: attrib(this.atlas[1], geo.n, 3),
      col: attrib(this.atlas[2], geo.c, 3),
      flex: attrib(this.atlas[3], geo.f, 1),
      part: attrib(this.atlas[4], geo.m, 1),
    };

    const idx = new Uint16Array(geo.i);
    const indexBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

    const data = new Float32Array(capacity * INSTANCE_FLOATS);
    for (let i = 0; i < capacity; i++) {
      data[i * INSTANCE_FLOATS + 3] = 1;   // scale x
      data[i * INSTANCE_FLOATS + 4] = 1;   // scale y
      data[i * INSTANCE_FLOATS + 5] = 1;   // scale z
      data[i * INSTANCE_FLOATS + 7] = 1;   // tint
      data[i * INSTANCE_FLOATS + 8] = 1;
      data[i * INSTANCE_FLOATS + 9] = 1;
    }

    const instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);

    const stride = INSTANCE_FLOATS * 4;
    const iAttr = (index, offset, size) => {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(index, 1);
    };
    iAttr(this.atlas[5], 0, 3);
    iAttr(this.atlas[6], 12, 3);
    iAttr(this.atlas[7], 24, 1);
    iAttr(this.atlas[8], 28, 3);
    iAttr(this.atlas[9], 40, 1);

    gl.bindVertexArray(null);

    return {
      vao, buffers, indexBuf, instBuf,
      count: geo.i.length,
      vertexCount: count,
      capacity,
      data,
      used: 0,
      geo,
    };
  }

  /* Replace the vertex data of a mesh, keeping its instance slots. */
  updateMesh(mesh, geo) {
    const gl = this.gl;
    mesh.geo = geo;
    mesh.count = geo.i.length;
    mesh.vertexCount = geo.p.length / 3;
    gl.bindVertexArray(mesh.vao);
    const upload = (buf, data) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    };
    upload(mesh.buffers.pos, geo.p);
    upload(mesh.buffers.nrm, geo.n);
    upload(mesh.buffers.col, geo.c);
    upload(mesh.buffers.flex, geo.f);
    upload(mesh.buffers.part, geo.m);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geo.i), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  setInstance(mesh, i, x, y, z, sx, sy, sz, yaw, tint) {
    const d = mesh.data, o = i * INSTANCE_FLOATS;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = sx; d[o + 4] = sy; d[o + 5] = sz;
    d[o + 6] = yaw;
    if (tint) { d[o + 7] = tint[0]; d[o + 8] = tint[1]; d[o + 9] = tint[2]; }
    else { d[o + 7] = 1; d[o + 8] = 1; d[o + 9] = 1; }
  }

  setTint(mesh, i, tint) {
    const d = mesh.data, o = i * INSTANCE_FLOATS;
    d[o + 7] = tint[0]; d[o + 8] = tint[1]; d[o + 9] = tint[2];
  }

  setSpin(mesh, i, value) {
    mesh.data[i * INSTANCE_FLOATS + 10] = value;
  }

  upload(mesh, count = mesh.capacity) {
    const gl = this.gl;
    mesh.used = Math.min(count, mesh.capacity);
    if (!mesh.used) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.data, 0, mesh.used * INSTANCE_FLOATS);
  }

  draw(mesh, count = mesh.used) {
    if (!count) return;
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0, count);
  }

  begin(camera, env, time) {
    const gl = this.gl;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.u.vp, false, camera.vp);
    gl.uniform3f(this.u.cam, camera.eye[0], camera.eye[1], camera.eye[2]);
    gl.uniform1f(this.u.time, time);
    gl.uniform1f(this.u.wind, env.wind);
    gl.uniform3f(this.u.fogColor, env.fog[0], env.fog[1], env.fog[2]);
    gl.uniform1f(this.u.fogNear, env.fogNear);
    gl.uniform1f(this.u.fogFar, env.fogFar);
    gl.uniform3f(this.u.sunDir, env.sunDir[0], env.sunDir[1], env.sunDir[2]);
    gl.uniform3f(this.u.sunColor, env.sun[0], env.sun[1], env.sun[2]);
    gl.uniform3f(this.u.skyAmb, env.skyAmb[0], env.skyAmb[1], env.skyAmb[2]);
    gl.uniform3f(this.u.groundAmb, env.groundAmb[0], env.groundAmb[1], env.groundAmb[2]);
  }
}
