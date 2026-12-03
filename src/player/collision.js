// Spatial-hash collision: circles (trunks, rocks) and oriented boxes (walls, floors, furniture).
import { heightAt, insideMine, POI, MINE, mineHalfWidth, mineZForHalfWidth } from '../world/layout.js';

const CELL = 8;

export class Colliders {
  constructor() {
    this.grid = new Map();
    this.boxes = [];
  }

  key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }

  insert(obj, minX, minZ, maxX, maxZ) {
    const i0 = Math.floor(minX / CELL), i1 = Math.floor(maxX / CELL);
    const j0 = Math.floor(minZ / CELL), j1 = Math.floor(maxZ / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = this.key(i, j);
      let a = this.grid.get(k);
      if (!a) { a = []; this.grid.set(k, a); }
      a.push(obj);
    }
  }

  addCircle(x, z, r, y0 = -1e9, y1 = 1e9) {
    const o = { t: 0, x, z, r, y0, y1 };
    this.insert(o, x - r, z - r, x + r, z + r);
    return o;
  }

  // Oriented box: center (cx, cz), half sizes (hw along local x, hd along local z), rotation ry, vertical span y0..y1.
  addBox(cx, cz, hw, hd, ry, y0, y1, opts = {}) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const o = { t: 1, cx, cz, hw, hd, c, s, y0, y1, walk: opts.walk !== false, id: opts.id, enabled: true };
    const ext = Math.abs(c) * hw + Math.abs(s) * hd, extz = Math.abs(s) * hw + Math.abs(c) * hd;
    this.insert(o, cx - ext, cz - extz, cx + ext, cz + extz);
    this.boxes.push(o);
    return o;
  }

  query(x, z, r) {
    const out = new Set();
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
    const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const a = this.grid.get(this.key(i, j));
      if (a) for (const o of a) out.add(o);
    }
    return out;
  }

  // local coords of point in box frame
  toLocal(b, x, z) {
    const dx = x - b.cx, dz = z - b.cz;
    // rotation ry about Y: local x = dx*c - dz*s ; local z = dx*s + dz*c  (inverse of Object3D rotation)
    return [dx * b.c - dz * b.s, dx * b.s + dz * b.c];
  }

  // Ground height under the player considering walkable box tops.
  groundAt(x, z, feetY, step = 0.55) {
    let g;
    if (insideMine(x, z, 0.6)) g = POI.mine.floor;
    else g = heightAt(x, z);
    const near = this.query(x, z, 0.4);
    for (const o of near) {
      if (o.t !== 1 || !o.walk || !o.enabled) continue;
      const [lx, lz] = this.toLocal(o, x, z);
      if (Math.abs(lx) <= o.hw + 0.05 && Math.abs(lz) <= o.hd + 0.05) {
        if (o.y1 <= feetY + step && o.y1 > g) g = o.y1;
      }
    }
    return g;
  }

  // Push the player circle out of obstacles. pos = {x, y(feet), z}
  resolve(pos, radius, height = 1.75, step = 0.55) {
    const near = this.query(pos.x, pos.z, radius + 1);
    for (let iter = 0; iter < 2; iter++) {
      for (const o of near) {
        if (o.t === 0) {
          if (pos.y > o.y1 || pos.y + height < o.y0) continue;
          const dx = pos.x - o.x, dz = pos.z - o.z;
          const d = Math.hypot(dx, dz), m = o.r + radius;
          if (d < m && d > 1e-5) { pos.x = o.x + (dx / d) * m; pos.z = o.z + (dz / d) * m; }
        } else {
          if (!o.enabled) continue;
          if (o.walk && o.y1 <= pos.y + step) continue; // it's a floor we can step on
          if (pos.y >= o.y1 || pos.y + height <= o.y0) continue;
          const [lx, lz] = this.toLocal(o, pos.x, pos.z);
          const qx = Math.max(-o.hw, Math.min(o.hw, lx)), qz = Math.max(-o.hd, Math.min(o.hd, lz));
          let dx = lx - qx, dz = lz - qz;
          const d = Math.hypot(dx, dz);
          let nlx, nlz;
          if (d > 1e-5) {
            if (d >= radius) continue;
            nlx = qx + (dx / d) * radius; nlz = qz + (dz / d) * radius;
          } else {
            // inside: push out along smallest axis
            const px = o.hw - Math.abs(lx), pz = o.hd - Math.abs(lz);
            if (px < pz) { nlx = Math.sign(lx || 1) * (o.hw + radius); nlz = lz; } else { nlz = Math.sign(lz || 1) * (o.hd + radius); nlx = lx; }
          }
          // back to world
          pos.x = o.cx + nlx * o.c + nlz * o.s;
          pos.z = o.cz - nlx * o.s + nlz * o.c;
        }
      }
    }
    // mine walls: tunnel, the flare where it opens up, chamber (shape shared with the rock shell via mineHalfWidth)
    let lx = pos.x - MINE.mouth.x, lz = pos.z - MINE.mouth.z;
    const zEnd = -(MINE.length + MINE.chamber.len);
    if (lz < -0.3 && lz > zEnd - 2 && Math.abs(lx) < 14) {
      const ax = Math.abs(lx), hw = mineHalfWidth(lz) - radius;
      if (ax > hw) {
        // push sideways, or back into the chamber when the flare wall is closer that way
        const zFit = mineZForHalfWidth(ax + radius);
        if (zFit !== null && lz - zFit > 0 && lz - zFit < ax - hw) lz = zFit;
        else lx = Math.sign(lx || 1) * hw;
      }
      lz = Math.max(lz, zEnd + radius);
      pos.x = MINE.mouth.x + lx; pos.z = MINE.mouth.z + lz;
    }
  }
}
