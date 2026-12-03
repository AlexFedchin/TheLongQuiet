// Procedural geometry builder: accumulates vertex-colored triangles into one BufferGeometry.
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m3 = new THREE.Matrix3();

export function col(hex) {
  return new THREE.Color(hex);
}

export class GeoBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.uv = [];
  }

  get count() { return this.pos.length / 3; }

  // Append a geometry (non-indexed or indexed) transformed by matrix, with a color (or color fn).
  addGeometry(geo, matrix, color, opts = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    if (!n) g.computeVertexNormals();
    const nn = g.attributes.normal;
    _m3.getNormalMatrix(matrix);
    const c = typeof color === 'function' ? null : color instanceof THREE.Color ? color : new THREE.Color(color);
    const gc = g.attributes.color;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i);
      const ly = _v.y, lx = _v.x, lz = _v.z;
      _v.applyMatrix4(matrix);
      _n.fromBufferAttribute(nn, i).applyMatrix3(_m3).normalize();
      if (opts.normalFn) opts.normalFn(_v, _n, lx, ly, lz);
      this.pos.push(_v.x, _v.y, _v.z);
      this.nor.push(_n.x, _n.y, _n.z);
      let cc = c;
      if (!cc) cc = color(lx, ly, lz, _v, i);
      if (gc && opts.multiplyVertexColor) {
        this.col.push(cc.r * gc.getX(i), cc.g * gc.getY(i), cc.b * gc.getZ(i));
      } else this.col.push(cc.r, cc.g, cc.b);
      if (opts.uv) this.uv.push(opts.uv[0], opts.uv[1]); // constant uv (e.g. a plain texel of an atlas)
      else if (uv) this.uv.push(uv.getX(i) * (opts.uvScale ? opts.uvScale[0] : 1), uv.getY(i) * (opts.uvScale ? opts.uvScale[1] : 1));
      else this.uv.push(0, 0);
    }
    if (g !== geo) g.dispose();
    return this;
  }

  box(w, h, d, matrix, color, opts) {
    const g = new THREE.BoxGeometry(w, h, d);
    this.addGeometry(g, matrix, color, opts);
    g.dispose();
    return this;
  }

  // Box positioned by center/rotation helpers
  boxAt(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0, base) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    if (base) m.premultiply(base);
    return this.box(w, h, d, m, color);
  }

  cylAt(rt, rb, h, seg, x, y, z, color, rx = 0, ry = 0, rz = 0, base, open = false) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    if (base) m.premultiply(base);
    this.addGeometry(g, m, color);
    g.dispose();
    return this;
  }

  // Beam between two points
  beam(a, b, thick, color, base, sides = 4) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const g = sides === 4 ? new THREE.BoxGeometry(thick, len, thick) : new THREE.CylinderGeometry(thick / 2, thick / 2, len, sides);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    if (base) m.premultiply(base);
    this.addGeometry(g, m, color);
    g.dispose();
    return this;
  }

  tri(a, b, c, color, nrm) {
    const n = nrm || new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    for (const p of [a, b, c]) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(color.r, color.g, color.b);
      this.uv.push(0, 0);
    }
  }

  quad(a, b, c, d, color) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export function mat4(x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(sx, sy, sz),
  );
}

// Displaced low-poly blob (rocks / foliage clumps)
export function blobGeometry(radius, detail, rng, amp = 0.25, squashY = 1) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let s = seen.get(key);
    if (s === undefined) { s = 1 + (rng() - 0.5) * 2 * amp; seen.set(key, s); }
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * squashY, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
}

// Canvas texture with text for signs/notes on props
export function textTexture(lines, opts = {}) {
  const w = opts.w || 512, h = opts.h || 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = opts.bg || '#6b4a2b';
  x.fillRect(0, 0, w, h);
  if (opts.grain !== false) {
    for (let i = 0; i < 90; i++) {
      x.strokeStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.08})`;
      x.lineWidth = 1 + Math.random() * 3;
      x.beginPath();
      const yy = Math.random() * h;
      x.moveTo(0, yy);
      x.bezierCurveTo(w * 0.3, yy + (Math.random() - 0.5) * 12, w * 0.6, yy + (Math.random() - 0.5) * 12, w, yy + (Math.random() - 0.5) * 8);
      x.stroke();
    }
  }
  if (opts.border) {
    x.strokeStyle = opts.border; x.lineWidth = 10; x.strokeRect(12, 12, w - 24, h - 24);
  }
  x.fillStyle = opts.fg || '#f2e2b8';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const size = opts.size || 48;
  x.font = `${opts.weight || 700} ${size}px ${opts.font || '"Josefin Sans", sans-serif'}`;
  const lh = size * 1.18;
  const y0 = h / 2 - ((lines.length - 1) * lh) / 2;
  const maxW = w - (opts.border ? 64 : 36);
  lines.forEach((l, i) => {
    const o = typeof l === 'object' ? l : { t: l };
    // shrink a line until it fits inside the board (and its border)
    let sz = o.size || size;
    const font = () => `${o.weight || opts.weight || 700} ${sz}px ${o.font || opts.font || '"Josefin Sans", sans-serif'}`;
    x.font = font();
    while (sz > 10 && x.measureText(o.t).width > maxW) { sz -= 2; x.font = font(); }
    const ty = y0 + i * lh + sz * 0.06; // Josefin sits high in its em box
    if (opts.routed) {
      // routed into the board: the cut's shadowed far wall, then the paint inside, a little uneven
      x.fillStyle = 'rgba(20,12,6,0.75)'; x.fillText(o.t, w / 2 + sz * 0.05, ty + sz * 0.06);
      x.fillStyle = 'rgba(255,240,210,0.18)'; x.fillText(o.t, w / 2 - sz * 0.025, ty - sz * 0.03);
      x.fillStyle = opts.fg || '#f2e2b8';
    }
    x.fillText(o.t, w / 2, ty);
  });
  if (opts.routed) {
    // weathered paint: chips and thin spots where the board shows through, a grey bloom of sun bleaching
    let sd = 1;
    for (const ch of lines.map((l) => (typeof l === 'object' ? l.t : l)).join('')) sd = (sd * 31 + ch.charCodeAt(0)) % 2147483647;
    const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    x.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 260; i++) {
      x.fillStyle = r() < 0.7 ? `rgba(70,46,26,${0.35 + r() * 0.5})` : `rgba(120,100,80,${0.2 + r() * 0.3})`;
      const px = r() * w, py = r() * h, rr = 0.6 + r() * 2.6;
      x.beginPath(); x.ellipse(px, py, rr * (1 + r() * 2), rr, r() * 3, 0, 6.283); x.fill();
    }
    const gr = x.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, 'rgba(160,150,135,0.16)'); gr.addColorStop(0.5, 'rgba(160,150,135,0)'); gr.addColorStop(1, 'rgba(40,24,12,0.18)');
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16; // clamped to what the GPU supports; keeps text readable at grazing angles
  return t;
}
