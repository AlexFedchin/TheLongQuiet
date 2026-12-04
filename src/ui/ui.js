import { paperImage, drawLily } from './paper.js';
import { GRID, POI, LAKE, RESERVOIR, heightAt, pathAt, waterLevelAt, buildWorld, TOWER_FAR } from '../world/layout.js';
import { densityAt } from '../world/terrain.js';
import { NOTES, CHAPTERS } from '../story/script.js';
import { notebookEntries, REQUEST_LINES, REPORT_NAMES, ANIMAL_NAMES } from '../story/side.js';

import { wait, TIMING } from '../engine/timing.js';
import { ACTIONS, K, DEFAULT_BINDINGS, keyName, kn, kb, is } from '../input.js';
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const DAY_WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
// things you can recognise and place yourself by (Explorer navigation)
const LANDMARKS = ['cabin', 'truck', 'campsite', 'repeaterA', 'repeaterB', 'repeaterC', 'damHouse', 'station', 'bridge', 'overlook', 'town', 'mine', 'woodcamp', 'weather', 'dock', 'blind', 'beaver', 'homestead', 'orecart', 'burntruck', 'trailhead', 'dam'];

export class UI {
  constructor(root) {
    this.root = root;
    this.layers = {};
    const mk = (id, cls = 'layer') => { const e = el('div', cls); e.id = id; root.appendChild(e); this.layers[id] = e; return e; };
    // loading
    // the loading screen is already in index.html (so it paints full-size before the scripts load); adopt it
    let ld = document.getElementById('loading');
    if (ld) this.layers.loading = ld;
    else { ld = mk('loading'); ld.innerHTML = '<div class="t">The Long Quiet</div><div class="bar"><i></i></div><div class="s">Preparing the basin</div>'; }
    // hud
    const hud = mk('hud');
    hud.innerHTML = `
      <div id="glasses"></div>
      <div id="crosshair"></div>
      <svg id="hold" class="hidden" viewBox="0 0 46 46"><circle cx="23" cy="23" r="19" stroke="rgba(255,255,255,0.2)"/><circle id="holdArc" cx="23" cy="23" r="19" stroke="#ffd9a8" stroke-dasharray="119.4" stroke-dashoffset="119.4" transform="rotate(-90 23 23)"/></svg>
      <div id="prompt"></div>
      <div id="objective" style="opacity:0"><div class="d"></div><div class="o"></div></div>
      <div id="compass"></div>
      <div id="clock"><svg viewBox="0 0 64 34"><path class="arc" d="M4 30 A28 28 0 0 1 60 30"/><line class="hz" x1="0" y1="30" x2="64" y2="30"/><circle class="sun" r="4" cx="4" cy="30"/></svg><div class="w"></div><div class="free"></div></div>
      <div id="toasts"></div>
      <div id="edge" style="opacity:0">I shouldn't wander too far from the basin.</div>
      <div id="subs"><div id="choices"></div><div id="subline" style="opacity:0"><span class="who"></span><span class="txt"></span></div></div>`;
    hud.classList.add('hidden');
    mk('fade').style.cssText = 'background:#000;opacity:0;transition:opacity 1s;z-index:20';
    const title = mk('title');
    title.classList.add('hidden');
    title.innerHTML = `<div class="logo"><h1>The Long<b>Quiet</b></h1><p>Kestrel Basin · 1989</p></div><div class="menu interactive"></div><div class="foot">v1.0</div>`;
    mk('note').classList.add('hidden');
    mk('map').classList.add('hidden');
    mk('journal').classList.add('hidden');
    mk('pause', 'layer panel-wrap interactive').classList.add('hidden');
    mk('card').classList.add('hidden');
    mk('cine').classList.add('hidden');
    mk('credits').classList.add('hidden');
    this.compass = hud.querySelector('#compass');
    this.buildCompass();
    this.hasMap = false;
    this.objText = '';
    this.objTimer = 0;
    this.modal = null;
  }

  // ------------------------------------------------------------ loading/title
  progress(p, label) {
    this.layers.loading.querySelector('i').style.width = `${Math.round(p * 100)}%`;
    if (label) this.layers.loading.querySelector('.s').textContent = label;
  }
  hideLoading() {
    const l = this.layers.loading;
    l.style.opacity = 0;
    setTimeout(() => l.classList.add('hidden'), 1300);
  }

  showTitle(items) {
    const t = this.layers.title;
    t.classList.remove('hidden');
    t.style.opacity = 1;
    const m = t.querySelector('.menu');
    m.innerHTML = '';
    items.forEach((it, i) => {
      const b = el('button', null, it.label);
      if (it.note) b.appendChild(el('span', 'note', it.note));
      b.disabled = !!it.disabled;
      b.style.animationDelay = `${0.8 + i * 0.12}s`;
      b.onclick = () => { this.sound?.click(); it.action(); };
      b.onmouseenter = () => { if (!b.disabled) this.sound?.hover(); };
      m.appendChild(b);
    });
    this.layers.hud.classList.add('hidden');
  }
  hideTitle() {
    const t = this.layers.title;
    t.style.opacity = 0;
    setTimeout(() => t.classList.add('hidden'), 1500);
  }
  showHUD(on) { this.layers.hud.classList.toggle('hidden', !on); }

  // ------------------------------------------------------------ hud pieces
  buildCompass() {
    const c = this.compass;
    c.innerHTML = '<div class="center"></div>';
    this.compassItems = [];
    const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = 0; d < 360; d += 15) {
      const t = el('div', 'tick');
      c.appendChild(t);
      this.compassItems.push({ e: t, deg: d });
      if (labels[d] !== undefined) {
        const l = el('div', 'lbl' + (d % 90 === 0 ? ' card' : ''), labels[d]);
        c.appendChild(l);
        this.compassItems.push({ e: l, deg: d });
      }
    }
    this.markObj = el('div', 'mk');
    this.markTower = el('div', 'mk tower');
    c.appendChild(this.markObj);
    c.appendChild(this.markTower);
  }

  // heading: radians, 0 = north (-z), clockwise toward east
  updateCompass(heading, px, pz, target, showObj) {
    const W = 520, span = 200; // degrees visible
    const hd = (heading * 180) / Math.PI;
    const place = (e, deg) => {
      let d = deg - hd;
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      const vis = Math.abs(d) < span / 2;
      e.style.display = vis ? '' : 'none';
      if (vis) e.style.left = `${W / 2 + (d / span) * W}px`;
    };
    for (const it of this.compassItems) place(it.e, it.deg);
    const bearing = (x, z) => ((Math.atan2(x - px, -(z - pz)) * 180) / Math.PI + 360) % 360;
    place(this.markTower, bearing(TOWER_FAR.x, TOWER_FAR.z));
    if (target && showObj) place(this.markObj, bearing(target.x, target.z)); else this.markObj.style.display = 'none';
  }

  // time of day, under the compass: the sun (or moon) on its arc and a word for the hour; in free time a reminder of how
  // to pass the day
  updateClock(h, free) {
    const key = Math.round(h * 20) + (free ? 'f' : '');
    if (key === this.clockKey) return;
    this.clockKey = key;
    const c = this.layers.hud.querySelector('#clock');
    const day = h >= 5.2 && h < 21.2;
    const t = day ? (h - 5.2) / 16 : ((h - 21.2 + 24) % 24) / 8;
    const a = Math.PI * (1 - Math.min(1, Math.max(0, t)));
    const sun = c.querySelector('.sun');
    sun.setAttribute('cx', (32 + Math.cos(a) * 28).toFixed(1));
    sun.setAttribute('cy', (30 - Math.sin(a) * 28).toFixed(1));
    sun.classList.toggle('moon', !day);
    const word = h < 4.5 ? 'deep night' : h < 6.2 ? 'dawn' : h < 8 ? 'early morning' : h < 11 ? 'morning' : h < 13.5 ? 'midday' : h < 16.5 ? 'afternoon' : h < 18.8 ? 'late afternoon' : h < 20.2 ? 'evening' : h < 21.3 ? 'dusk' : 'night';
    c.querySelector('.w').textContent = word;
    c.querySelector('.free').textContent = free ? 'free time · the bed or the porch rocker passes the day' : '';
  }

  showObjective(text, flash = false, dayLabel) {
    const o = this.layers.hud.querySelector('#objective');
    if (text != null) this.objText = text;
    o.querySelector('.o').textContent = this.objText;
    o.querySelector('.d').textContent = dayLabel || this.dayLabel || '';
    o.style.opacity = this.objText ? 1 : 0;
    this.objTimer = flash ? 9 : 5;
  }
  setDayLabel(t) { this.dayLabel = t; }

  tick(dt) {
    if (this.objTimer > 0) {
      this.objTimer -= dt;
      if (this.objTimer <= 0) this.layers.hud.querySelector('#objective').style.opacity = 0;
    }
  }

  setPrompt(items) {
    const p = this.layers.hud.querySelector('#prompt');
    const key = JSON.stringify(items);
    if (key === this.lastPrompt) return;
    this.lastPrompt = key;
    p.innerHTML = '';
    this.layers.hud.querySelector('#crosshair').classList.toggle('active', !!(items && items.length));
    if (!items) return;
    for (const it of items) {
      const r = el('div', 'p' + (it.disabled ? ' dis' : ''));
      r.innerHTML = it.disabled ? `<span>${it.label}</span>` : `<span class="key">${it.key}</span><span>${it.label}${it.hold ? ' (hold)' : ''}</span>`;
      p.appendChild(r);
    }
  }

  setHold(frac) {
    const h = this.layers.hud.querySelector('#hold');
    h.classList.toggle('hidden', frac <= 0);
    h.querySelector('#holdArc').setAttribute('stroke-dashoffset', String(119.4 * (1 - frac)));
  }

  toast(text) {
    const t = el('div', 'toast', text);
    this.layers.hud.querySelector('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 4600);
  }

  // field glasses: two overlapping circles of view, the rest dark (k 0..1)
  setGlasses(k) {
    if (Math.abs((this.glassK || 0) - k) < 0.004) return;
    this.glassK = k;
    const g = this.layers.hud.querySelector('#glasses');
    g.style.opacity = Math.min(1, k * 1.4).toFixed(3);
    g.style.setProperty('--gk', k.toFixed(3));
  }

  setEdge(on) { this.layers.hud.querySelector('#edge').style.opacity = on ? 1 : 0; }

  // ------------------------------------------------------------ subtitles
  subtitle(speaker, name, text, mod) {
    const s = this.layers.hud.querySelector('#subline');
    if (!speaker) { s.style.opacity = 0; return; }
    s.className = speaker + (mod ? ' ' + mod : '');
    s.querySelector('.who').textContent = name || '';
    s.querySelector('.txt').textContent = text;
    s.style.opacity = 1;
  }

  async typeSubtitle(speaker, name, text, mod, skipFn) {
    const s = this.layers.hud.querySelector('#subline');
    s.className = speaker + (mod ? ' ' + mod : '');
    s.querySelector('.who').textContent = name || '';
    const tx = s.querySelector('.txt');
    s.style.opacity = 1;
    const speed = (speaker === 'D' ? 0.045 : 0.022);
    if (TIMING.fast) { s.querySelector('.txt').textContent = text; return; }
    for (let i = 1; i <= text.length; i += 2) {
      if (skipFn()) break;
      let shown = text.slice(0, i);
      if (speaker === 'D' && Math.random() < 0.3) shown = shown.replace(/.$/, '▒');
      tx.textContent = shown;
      await wait(speed);
    }
    tx.textContent = text;
  }

  cancelChoice() { /* replaced while a choice is open */ }

  choose(options, timeout = 0, silentIdx = -1) {
    return new Promise((resolve) => {
      if (TIMING.fast) { setTimeout(() => resolve(TIMING.pick ? TIMING.pick(options) : 0), 5); return; }
      const box = this.layers.hud.querySelector('#choices');
      box.innerHTML = '';
      let done = false;
      const finish = (i, cancel = false) => {
        if (done) return;
        done = true;
        this.cancelChoice = () => {};
        window.removeEventListener('keydown', onKey);
        box.innerHTML = '';
        clearInterval(timer);
        if (!cancel) resolve(i);
      };
      this.cancelChoice = () => finish(-1, true); // a load/new game drops the old game's question unanswered
      options.forEach((t, i) => {
        const c = el('div', 'choice', `<span class="key">${i + 1}</span><span>${t}</span>`);
        c.onclick = () => finish(i);
        box.appendChild(c);
      });
      let timer = null;
      if (timeout > 0) {
        const bar = el('div', null, '<i></i>');
        bar.id = 'choiceTimer';
        box.appendChild(bar);
        const t0 = performance.now();
        timer = setInterval(() => {
          const f = 1 - (performance.now() - t0) / 1000 / timeout;
          bar.firstChild.style.width = `${Math.max(0, f) * 100}%`;
          if (f <= 0) finish(silentIdx >= 0 ? silentIdx : options.length - 1);
        }, 50);
      }
      const onKey = (e) => {
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= options.length) finish(n - 1);
      };
      window.addEventListener('keydown', onKey);
    });
  }

  // ------------------------------------------------------------ tuning dial (relay receivers, direction finding)
  // A radio dial on the screen: turn it with the left/right keys (held), the mouse wheel or by moving the mouse; the
  // meter follows the signal, peaking at `target` (a gaussian `width` wide). Holding within `tol` of the peak for a
  // moment locks it. Esc lets go (resolves false). opts: title, sub, min, max, start, target, width, tol, unit, fmt,
  // ticks (labelled every), minor, wrap (a circular scale, e.g. compass bearings), label(v) for tick text, onSignal(sig).
  tuneDial(o) {
    return new Promise((resolve) => {
      if (TIMING.fast) { setTimeout(() => resolve(true), 5); return; }
      let L = this.layers.dial;
      if (!L) { L = el('div', 'layer'); L.id = 'dial'; this.root.appendChild(L); this.layers.dial = L; }
      const range = o.max - o.min;
      const ticks = [];
      for (let v = Math.ceil(o.min / o.minor) * o.minor; v <= o.max + 1e-6; v += o.minor) {
        const major = Math.abs(v / o.ticks - Math.round(v / o.ticks)) < 1e-4;
        const x = ((v - o.min) / range) * 100;
        ticks.push(`<i class="${major ? 'M' : ''}" style="left:${x}%"></i>${major ? `<b style="left:${x}%">${o.label ? o.label(v) : o.fmt(v)}</b>` : ''}`);
      }
      L.innerHTML = `<div class="dialbox">
        <div class="ttl">${o.title}</div><div class="sub">${o.sub || ''}</div>
        <div class="scale"><div class="ticks">${ticks.join('')}<div class="needle"></div></div></div>
        <div class="read"><span class="v"></span> <span class="u">${o.unit || ''}</span></div>
        <div class="meter"><span>SIGNAL</span><div class="bar"><i></i></div><div class="lock"></div></div>
        <div class="hint">${kn('left')} / ${kn('right')} or the mouse wheel to turn &nbsp;·&nbsp; hold steady on the peak &nbsp;·&nbsp; Esc to step away</div></div>`;
      L.classList.remove('hidden');
      this.modal = 'dial';
      const needle = L.querySelector('.needle'), read = L.querySelector('.v'), bar = L.querySelector('.bar i'), lockEl = L.querySelector('.lock');
      let v = o.start, held = { l: false, r: false }, lockT = 0, last = performance.now(), done = false, sigS = 0, wob = 0;
      const clampV = (x) => (o.wrap ? ((x - o.min) % range + range) % range + o.min : Math.max(o.min, Math.min(o.max, x)));
      const dist = (a, b) => { let d = a - b; if (o.wrap) { d = ((d + range / 2) % range + range) % range - range / 2; } return Math.abs(d); };
      const finish = (ok) => {
        if (done) return;
        done = true;
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('keyup', onUp, true);
        window.removeEventListener('wheel', onWheel, true);
        document.removeEventListener('mousemove', onMove, true);
        if (ok) { lockEl.textContent = 'LOCKED'; L.classList.add('locked'); }
        setTimeout(() => { L.classList.add('hidden'); L.classList.remove('locked'); this.modal = null; resolve(ok); }, ok ? 900 : 50);
      };
      const onKey = (e) => {
        if (e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); finish(false); return; }
        if (is(e, 'left') || e.code === 'ArrowLeft') held.l = true;
        if (is(e, 'right') || e.code === 'ArrowRight') held.r = true;
      };
      const onUp = (e) => {
        if (is(e, 'left') || e.code === 'ArrowLeft') held.l = false;
        if (is(e, 'right') || e.code === 'ArrowRight') held.r = false;
      };
      const onWheel = (e) => { v = clampV(v + Math.sign(e.deltaY) * -(o.minor / 4)); };
      const onMove = (e) => { if (document.pointerLockElement) v = clampV(v + e.movementX * range * 0.00045); };
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('keyup', onUp, true);
      window.addEventListener('wheel', onWheel, true);
      document.addEventListener('mousemove', onMove, true);
      const frame = () => {
        if (done) return;
        const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const dir = (held.r ? 1 : 0) - (held.l ? 1 : 0);
        if (dir) { held.t = (held.t || 0) + dt; v = clampV(v + dir * range * dt * (0.04 + Math.min(1, held.t) * 0.12)); } else held.t = 0;
        const d = dist(v, o.target);
        const sig = Math.exp(-((d / o.width) ** 2));
        wob += dt * 9;
        sigS += (sig - sigS) * Math.min(1, dt * 8);
        const shown = Math.max(0, Math.min(1, sigS + (Math.sin(wob) * 0.5 + Math.sin(wob * 2.7) * 0.5) * 0.04 * (1 - sigS) + 0.03));
        needle.style.left = `${((v - o.min) / range) * 100}%`;
        read.textContent = o.fmt(v);
        bar.style.width = `${(shown * 100).toFixed(1)}%`;
        if (o.onSignal) o.onSignal(sigS);
        if (d < o.tol) { lockT += dt; lockEl.textContent = lockT > 0.25 ? 'holding…' : ''; if (lockT > 1.0) { finish(true); return; } } else { lockT = 0; lockEl.textContent = ''; }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }

  // ------------------------------------------------------------ notes
  showNote(note) {
    return new Promise((resolve) => {
      const L = this.layers.note;
      let page = 0;
      const render = () => {
        L.innerHTML = '';
        const pg = note.pages[page], drawn = typeof pg === 'object';
        // a page is text, or { draw: 'lily', style } for a drawing; { text, style } overrides the note's paper style
        const style = (drawn && pg.style) || note.style;
        const p = el('div', 'paper ' + style + ' interactive' + (pg && pg.draw ? ' drawing' : ''));
        if (note.title && !(pg && pg.draw)) p.appendChild(el('div', 'ttl', note.title));
        const b = el('div', 'body');
        if (pg && pg.draw === 'lily') {
          const cv = document.createElement('canvas');
          cv.width = 1000; cv.height = 680;
          b.appendChild(cv);
          (document.fonts ? document.fonts.load('40px "Reenie Beanie"') : Promise.resolve()).then(() => drawLily(cv), () => drawLily(cv));
        } else b.textContent = drawn ? pg.text : pg;
        p.appendChild(b);
        const nav = el('div', 'nav');
        nav.innerHTML = `<span>${note.pages.length > 1 ? `<span class="key">${kn('left')}</span> prev &nbsp; <span class="key">${kn('right')}</span> next` : ''}</span><span>${note.pages.length > 1 ? `${page + 1} / ${note.pages.length}` : ''}</span><span><span class="key">${kn('interact')}</span> ${note.pages.length > 1 && page < note.pages.length - 1 ? 'next' : 'close'}</span>`;
        p.appendChild(nav);
        L.appendChild(p);
        // the sheet itself: old paper painted to its size (torn edge, stains, creases), its shadow following the outline
        const kind = pg && pg.draw ? 'school' : style === 'hand' ? 'hand' : 'typed';
        const paint = () => { if (p.offsetWidth < 20) return requestAnimationFrame(paint); p.style.backgroundImage = `url(${paperImage(note.title + '|' + page, p.offsetWidth, p.offsetHeight, kind)})`; };
        paint();
      };
      if (TIMING.fast) { render(); setTimeout(resolve, 5); return; }
      L.classList.remove('hidden');
      render();
      this.modal = 'note';
      const onKey = (e) => {
        if (is(e, 'right') || e.code === 'ArrowRight') { if (page < note.pages.length - 1) { page++; render(); } return; }
        if (is(e, 'left') || e.code === 'ArrowLeft') { if (page > 0) { page--; render(); } return; }
        if (is(e, 'interact') || e.code === 'Escape' || is(e, 'skip') || e.code === 'Space') {
          if (e.code !== 'Escape' && page < note.pages.length - 1) { page++; render(); return; }
          e.stopPropagation();
          window.removeEventListener('keydown', onKey, true);
          L.classList.add('hidden');
          setTimeout(() => { this.modal = null; }, 50);
          if (this.onNoteClosed) this.onNoteClosed(); // still inside the key press: the game can take the mouse back
          resolve();
        }
      };
      setTimeout(() => window.addEventListener('keydown', onKey, true), 150);
    });
  }

  // ------------------------------------------------------------ map
  setHasMap(v) { this.hasMap = v; }

  buildMap() {
    buildWorld();
    const S = 1400;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    const img = x.createImageData(S, S);
    const R = 620; // world half-extent shown
    const toW = (p) => (p / S) * 2 * R - R;
    const paper = [233, 220, 190];
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const wx = toW(i), wz = toW(j);
        const h = heightAt(wx, wz);
        let c0 = paper.slice();
        const d = densityAt(wx, wz);
        c0 = c0.map((v, k) => v * (1 - d * 0.16) + [150, 170, 120][k] * d * 0.16);
        const wl = waterLevelAt(wx, wz);
        if (wl > -1e8 && h < wl) c0 = [150, 184, 190];
        const hx = heightAt(wx + 1, wz);
        const hz = heightAt(wx, wz + 1);
        const shade = (hx - h) * -0.9 + (hz - h) * -0.6;
        c0 = c0.map((v) => v + shade * 6);
        const step = 8;
        const band = Math.floor(h / step);
        const bandR = Math.floor(heightAt(wx + 1.2, wz) / step), bandD = Math.floor(heightAt(wx, wz + 1.2) / step);
        if ((band !== bandR || band !== bandD) && !(wl > -1e8 && h < wl)) {
          const major = band % 5 === 0;
          c0 = c0.map((v, k) => v * (major ? 0.55 : 0.75) + [120, 80, 40][k] * (major ? 0.2 : 0.1));
        }
        // paper grain
        const n = (Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1;
        c0 = c0.map((v) => v + n * 6);
        const o = (j * S + i) * 4;
        img.data[o] = c0[0]; img.data[o + 1] = c0[1]; img.data[o + 2] = c0[2]; img.data[o + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    const P = (wx) => ((wx + R) / (2 * R)) * S;
    const W = buildWorld();
    // creeks
    x.strokeStyle = 'rgba(60,110,140,0.9)'; x.lineWidth = 3; x.lineJoin = 'round';
    for (const cr of W.creeks) { x.beginPath(); cr.line.forEach(([a, b], k) => (k ? x.lineTo(P(a), P(b)) : x.moveTo(P(a), P(b)))); x.stroke(); }
    // trails
    for (const p of W.paths) {
      x.setLineDash(p.kind === 'road' ? [] : [10, 7]);
      x.strokeStyle = p.kind === 'road' ? 'rgba(110,70,40,0.85)' : 'rgba(150,50,30,0.85)';
      x.lineWidth = p.kind === 'road' ? 4 : 2.5;
      x.beginPath(); p.line.forEach(([a, b], k) => (k ? x.lineTo(P(a), P(b)) : x.moveTo(P(a), P(b)))); x.stroke();
    }
    x.setLineDash([]);
    // labels
    x.fillStyle = 'rgba(60,40,24,0.9)';
    x.textAlign = 'center';
    const label = (t, wx, wz, size = 22, style = 'italic 600') => { x.font = `${style} ${size}px "Cormorant Garamond", serif`; x.fillText(t, P(wx), P(wz)); };
    label('MIRROR LAKE', LAKE.x, LAKE.z + 6, 26, '700');
    label('ORRIN RESERVOIR', RESERVOIR.x + 20, RESERVOIR.z + 10, 26, '700');
    label('BIRCH RIDGE', -380, -60, 24);
    label('Kestrel Cabin', POI.cabin.x, POI.cabin.z + 26);
    label('Guard Sta.', POI.station.x + 10, POI.station.z + 26);
    label('Kestrel Mine', POI.mine.x, POI.mine.z + 30);
    label('Old Orrin', POI.town.x - 20, POI.town.z + 34);
    label('Orrin Dam', POI.dam.x + 30, POI.dam.z + 30);
    label('Overlook', POI.overlook.x, POI.overlook.z + 24);
    label('Kestrel Creek', 360, -330, 20);
    label('Old Burn', POI.burn.x, POI.burn.z, 20);
    label('Road closed', POI.trailhead.x - 20, POI.trailhead.z + 34, 18);
    label('Wx Sta. 14', POI.weather.x, POI.weather.z - 14, 17);
    label('Old dock', POI.dock.x - 16, POI.dock.z + 18, 17);
    label('Hollis place', POI.homestead.x, POI.homestead.z + 22, 17);
    label('Beaver ponds', POI.beaver.x + 24, POI.beaver.z + 20, 17);
    // structures
    x.fillStyle = 'rgba(40,30,20,0.9)';
    for (const k of ['cabin', 'station', 'damHouse', 'mine']) { const q = POI[k]; x.fillRect(P(q.x) - 5, P(q.z) - 5, 10, 10); }
    // June's red-pen relay circles + notes
    x.strokeStyle = 'rgba(180,30,25,0.85)'; x.fillStyle = 'rgba(180,30,25,0.9)'; x.lineWidth = 3;
    const relays = { A: POI.repeaterA, B: POI.repeaterB, C: POI.repeaterC, D: POI.damHouse };
    for (const [k, q] of Object.entries(relays)) {
      x.beginPath();
      for (let a = 0; a <= 6.6; a += 0.2) { const r = 20 + Math.sin(a * 3 + k.charCodeAt(0)) * 2; const px = P(q.x) + Math.cos(a) * r, pz = P(q.z) + Math.sin(a) * r; a ? x.lineTo(px, pz) : x.moveTo(px, pz); }
      x.stroke();
      x.font = 'italic 700 26px "Cormorant Garamond", serif';
      x.fillText(k, P(q.x) + 30, P(q.z) - 18);
    }
    // compass rose + title
    x.font = '700 30px "Josefin Sans", sans-serif'; x.fillStyle = 'rgba(60,40,24,0.85)'; x.textAlign = 'left';
    x.fillText('KESTREL BASIN', 50, 70);
    x.font = '400 16px "Josefin Sans", sans-serif';
    x.fillText('U.S. FOREST SERVICE  ·  CONTOUR INTERVAL 8 M', 50, 98);
    x.textAlign = 'center';
    x.font = '700 26px "Josefin Sans", sans-serif';
    x.fillText('N', S - 80, 64);
    x.beginPath(); x.moveTo(S - 80, 74); x.lineTo(S - 92, 120); x.lineTo(S - 80, 110); x.lineTo(S - 68, 120); x.closePath(); x.fill();
    // vignette edge
    const g = x.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,60,30,0.35)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    this.mapBase = c;
    this.mapR = R;
    const L = this.layers.map;
    L.innerHTML = '<div class="wrap"></div><div class="legend"></div>';
    const wrap = L.querySelector('.wrap');
    wrap.appendChild(c);
    const ov = document.createElement('canvas');
    ov.width = ov.height = S;
    wrap.appendChild(ov);
    this.mapOverlay = ov;
  }

  toggleMap(on) {
    if (!this.mapBase) this.buildMap();
    this.mapLegendKey = kb('map');
    this.layers.map.querySelector('.legend').innerHTML = `${kb('map')} close<br>— trail${this.navMode === 'explorer' ? '' : ' &nbsp; ◇ objective'}`;
    this.layers.map.classList.toggle('hidden', !on);
    this.mapOpen = on;
  }

  drawMapOverlay(px, pz, heading, target, relays, story) {
    if (!this.mapOpen) return;
    const ov = this.mapOverlay, x = ov.getContext('2d');
    const S = ov.width, R = this.mapR;
    const P = (w) => ((w + R) / (2 * R)) * S;
    x.clearRect(0, 0, S, S);
    // relay checkmarks
    x.strokeStyle = 'rgba(30,110,40,0.95)'; x.lineWidth = 5;
    const rp = { A: POI.repeaterA, B: POI.repeaterB, C: POI.repeaterC, D: POI.damHouse };
    for (const k of Object.keys(rp)) if (relays[k]) {
      const q = rp[k]; x.beginPath(); x.moveTo(P(q.x) - 10, P(q.z)); x.lineTo(P(q.x) - 2, P(q.z) + 9); x.lineTo(P(q.x) + 14, P(q.z) - 12); x.stroke();
    }
    // night 4: the bearings from each relay, ruled in pencil (they cross at the mine)
    if (story && story.bearings) {
      x.strokeStyle = 'rgba(50,40,36,0.75)'; x.lineWidth = 2; x.setLineDash([14, 5]);
      for (const k of Object.keys(story.bearings)) {
        const q = rp[k] && (rp[k].relay || rp[k]); if (!q) continue;
        const a = (story.bearings[k] * Math.PI) / 180;
        const len = Math.hypot(POI.mine.x - q.x, POI.mine.z - q.z) + 140; // ruled a little past where they cross
        x.beginPath(); x.moveTo(P(q.x), P(q.z)); x.lineTo(P(q.x + Math.sin(a) * len), P(q.z - Math.cos(a) * len)); x.stroke();
      }
      x.setLineDash([]);
    }
    // Lily's treasures, copied onto my map in red crayon once her map is found: an X for each, circled when found
    if (story && (story.flags.lilyMap || story.lily.length) && POI.lilyStones) {
      x.lineCap = 'round';
      for (const [n, q] of Object.entries(POI.lilyStones)) {
        const found = story.lily.includes(+n);
        if (!found && !story.flags.lilyMap) continue;
        const cx = P(q.x), cz = P(q.z);
        x.strokeStyle = found ? 'rgba(170,60,140,0.55)' : 'rgba(200,40,60,0.9)'; x.lineWidth = 4;
        x.beginPath(); x.moveTo(cx - 8, cz - 8); x.lineTo(cx + 8, cz + 8); x.moveTo(cx + 8, cz - 8); x.lineTo(cx - 8, cz + 8); x.stroke();
        if (found) { x.lineWidth = 2.5; x.beginPath(); x.arc(cx, cz, 14, 0, Math.PI * 2); x.stroke(); }
      }
    }
    // Explorer navigation: no objective diamond, and I only know where I am when I can tell from the land:
    // on a trail or within sight of a landmark
    const explorer = this.navMode === 'explorer';
    if (explorer) {
      let known = pathAt(px, pz).mask > 0.3;
      if (!known) for (const k of LANDMARKS) { const q = POI[k]; if (q && Math.hypot(q.x - px, q.z - pz) < 38) { known = true; break; } }
      if (!known) {
        this.layers.map.querySelector('.legend').innerHTML = `${this.mapLegendKey} close<br><i>Off the trail — find a trail or a landmark to get your bearings</i>`;
        return;
      }
      this.layers.map.querySelector('.legend').innerHTML = `${this.mapLegendKey} close<br>— trail`;
      target = null;
    }
    if (target) {
      x.strokeStyle = 'rgba(232,121,74,1)'; x.lineWidth = 3;
      x.save(); x.translate(P(target.x), P(target.z)); x.rotate(Math.PI / 4); x.strokeRect(-10, -10, 20, 20); x.restore();
    }
    // player arrow
    x.save();
    x.translate(P(px), P(pz));
    x.rotate(heading);
    x.fillStyle = '#c0301c'; x.strokeStyle = '#fff'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, -16); x.lineTo(10, 12); x.lineTo(0, 6); x.lineTo(-10, 12); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }

  // ------------------------------------------------------------ journal: Sam's field notebook
  // Left page: what he wrote each day (from what actually happened, see notebookEntries). Right page: today's task,
  // the relays, the side things, June's favors, places June hasn't heard about yet, and the papers he picked up.
  showJournal(on, story) {
    const L = this.layers.journal;
    this.journalOpen = on;
    L.classList.toggle('hidden', !on);
    if (!on) return;
    L.innerHTML = '';
    const s = story.s;
    const book = el('div', 'notebook interactive');
    const left = el('div', 'page left'), right = el('div', 'page right');
    left.appendChild(el('h2', null, 'Field Notebook'));
    left.appendChild(el('div', 'who', 'S. &nbsp;·&nbsp; Kestrel Cabin, June 1989'));
    const entries = notebookEntries(s);
    for (const e of entries) {
      const ch = CHAPTERS[e.day];
      left.appendChild(el('div', 'day', `Day ${DAY_WORDS[e.day]} <span>${ch.date.replace(', 1989', '')}</span>`));
      const ul = el('ul');
      for (const l of e.lines) ul.appendChild(el('li', null, l));
      left.appendChild(ul);
    }
    if (!entries.length) left.appendChild(el('div', 'empty', 'Nothing written yet.'));
    const sec = (t) => right.appendChild(el('div', 'sec', t));
    const line = (t, cls) => right.appendChild(el('div', 'entry' + (cls ? ' ' + cls : ''), t));
    sec('Today');
    line(story.objective ? story.objective.t : '—', 'task');
    sec('Relays');
    line(['A', 'B', 'C', 'D'].map((k) => `<b class="${s.relays[k] ? 'on' : ''}">${k}</b>`).join('') + `<span class="rel">${Object.values(s.relays).filter(Boolean).length} of 4 back on the air</span>`, 'relays');
    const side = [];
    if (s.wildlife.length || s.inv.radio) side.push(`June's wildlife log: ${s.wildlife.length} of 4${s.wildlife.length ? ' (' + s.wildlife.map((k) => ANIMAL_NAMES[k]).join(', ') + ')' : ` — point at an animal and press ${kb('report')}`}`);
    if (s.flags.lilyMap || s.lily.length) side.push(`Lily's treasures: ${s.lily.length} of 5${s.flags.lilyMap ? '' : ' — there may be a map somewhere'}`);
    if (s.bestSkip) side.push(`Best stone skip off the old dock: ${s.bestSkip}`);
    if (s.bestFish) side.push(`Biggest trout: ${s.bestFish} inches (let go)`);
    if (side.length) { sec('On the side'); for (const t of side) line(t); }
    const rq = Object.entries(s.requests || {});
    if (rq.length) { sec('June asked'); for (const [, r] of rq) line(REQUEST_LINES[r.id].short, r.done ? 'done' : ''); }
    const untold = (s.seenR || []).filter((id) => REPORT_NAMES[id] && !s.reports.includes(id));
    if (untold.length && s.inv.radio && s.day < 5) { sec('June hasn\'t heard about'); line(untold.map((id) => REPORT_NAMES[id]).join(' · '), 'untold'); }
    sec('Papers');
    if (!s.notes.length) line('<i>Nothing yet.</i>');
    const papers = el('div', 'papers');
    for (const id of s.notes) {
      const n = NOTES[id];
      if (!n) continue;
      const e = el('span', 'paperlink', n.title);
      e.onclick = async () => { L.classList.add('hidden'); await this.showNote(n); if (this.journalOpen) L.classList.remove('hidden'); };
      papers.appendChild(e);
    }
    right.appendChild(papers);
    right.appendChild(el('div', 'hint', `${kb('journal')} close &nbsp;·&nbsp; ${kb('map')} map &nbsp;·&nbsp; ${kb('report')} radio June &nbsp;·&nbsp; ${kb('glasses')} field glasses &nbsp;·&nbsp; ${kb('flashlight')} flashlight`));
    book.appendChild(left); book.appendChild(right);
    L.appendChild(book);
    const paint = (pg, kind) => { if (pg.offsetWidth < 20) return requestAnimationFrame(() => paint(pg, kind)); pg.style.backgroundImage = `url(${paperImage('notebook|' + kind, pg.offsetWidth, pg.offsetHeight, 'hand')})`; };
    paint(left, 'l'); paint(right, 'r');
    left.scrollTop = left.scrollHeight; // the latest day in view
  }

  // "Previously": a few lines from the notebook after loading a save
  recap(lines, label) {
    if (TIMING.fast) return;
    let r = this.layers.recap;
    if (!r) { r = el('div', 'layer'); r.id = 'recap'; this.root.appendChild(r); this.layers.recap = r; }
    r.innerHTML = `<div class="box"><div class="h">Previously &nbsp;·&nbsp; ${label}</div>${lines.map((l) => `<p>${l}</p>`).join('')}</div>`;
    r.classList.remove('hidden');
    r.style.opacity = 0;
    clearTimeout(this.recapT);
    setTimeout(() => { r.style.opacity = 1; }, 1200);
    this.recapT = setTimeout(() => { r.style.opacity = 0; setTimeout(() => r.classList.add('hidden'), 1600); }, 11000);
  }

  // after the credits: what was found, and how it went
  summaryScreen(sum) {
    return new Promise((resolve) => {
      if (TIMING.fast) { setTimeout(resolve, 5); return; }
      let L = this.layers.summary;
      if (!L) { L = el('div', 'layer interactive'); L.id = 'summary'; this.root.appendChild(L); this.layers.summary = L; }
      L.innerHTML = `<div class="box"><div class="k">Ending</div><h1>${sum.ending}</h1><div class="ln">${sum.line}</div>
        <div class="rows">${sum.rows.map(([a, b2]) => `<div class="r"><span>${a}</span><b>${b2}</b></div>`).join('')}</div>
        <button class="btn cont">Continue</button></div>`;
      L.classList.remove('hidden');
      L.style.opacity = 0;
      setTimeout(() => { L.style.opacity = 1; }, 50);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.removeEventListener('keydown', onKey, true);
        L.style.opacity = 0;
        setTimeout(() => { L.classList.add('hidden'); resolve(); }, 1200);
      };
      const onKey = (e) => { if (is(e, 'skip') || is(e, 'interact') || e.code === 'Escape' || e.code === 'Space') { e.stopPropagation(); finish(); } };
      setTimeout(() => window.addEventListener('keydown', onKey, true), 1500);
      L.querySelector('.cont').onclick = () => { this.sound?.click(); finish(); };
    });
  }

  chaptersPanel(chapters, onPick, onBack) {
    this.showPanel(`<h2>Chapters</h2><div class="chapters"></div><div class="hint">Each day starts from where your finished playthrough began it.</div><button class="btn back">Back</button>`, (p) => {
      const box = p.querySelector('.chapters');
      for (const d of [1, 2, 3, 4, 5]) {
        const c = chapters[d];
        const r = el('div', 'slot', `<div><div class="n">Day ${DAY_WORDS[d]} — ${c.title}</div><div class="m">${c.date}</div></div>`);
        r.onclick = () => { this.sound?.click(); onPick(d); };
        r.onmouseenter = () => this.sound?.hover();
        box.appendChild(r);
      }
      p.querySelector('.back').onclick = onBack;
    }, onBack);
  }

  // ------------------------------------------------------------ pause / saves / settings
  showPanel(html, onBuild, back = null) {
    this.panelBack = back; // what Esc does inside this panel (null: close the menu)
    const L = this.layers.pause;
    L.innerHTML = '';
    const p = el('div', 'panel');
    p.innerHTML = html;
    L.appendChild(p);
    L.classList.remove('hidden');
    if (onBuild) onBuild(p);
    return p;
  }
  hidePanel() { this.layers.pause.classList.add('hidden'); this.panelBack = null; }

  menuPanel(title, items, footer = '') {
    return this.showPanel(`<h2>${title}</h2><div class="menu"></div>${footer}`, (p) => {
      const m = p.querySelector('.menu');
      for (const it of items) {
        const b = el('button', null, it.label);
        b.disabled = !!it.disabled;
        b.onclick = () => { this.sound?.click(); it.action(); };
        b.onmouseenter = () => { if (!b.disabled) this.sound?.hover(); };
        m.appendChild(b);
      }
    });
  }

  slotsPanel(title, slots, onPick, onBack, mode) {
    this.showPanel(`<h2>${title}</h2><div class="slots"></div><button class="btn back">Back</button>`, (p) => {
      const box = p.querySelector('.slots');
      for (const s of slots) {
        const d = el('div', 'slot' + (s.meta ? '' : ' empty') + (mode === 'load' && !s.meta ? ' disabled' : ''));
        const when = s.meta ? new Date(s.meta.savedAt).toLocaleString() : '';
        d.innerHTML = `<div><div class="n">${s.label}</div><div class="m">${s.meta ? `Day ${DAY_WORDS[s.meta.day]} — ${s.meta.title} · ${s.meta.clock} · ${when}` : 'Empty'}</div></div>`;
        if (!(mode === 'load' && !s.meta) && !(mode === 'save' && s.readonly)) d.onclick = () => onPick(s);
        else if (mode === 'save' && s.readonly) d.classList.add('disabled');
        box.appendChild(d);
      }
      p.querySelector('.back').onclick = onBack;
    }, onBack);
  }

  settingsPanel(settings, onChange, onBack) {
    const row = (label, inner) => `<div class="row"><label>${label}</label>${inner}</div>`;
    const range = (k, min, max, step) => `<input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${settings[k]}">`;
    const check = (k) => `<input type="checkbox" data-k="${k}" ${settings[k] ? 'checked' : ''}>`;
    const html = `<h2>Settings</h2>
      ${row('Graphics quality', `<select data-k="quality"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>`)}
      ${row('Field of view', range('fov', 55, 95, 1))}
      ${row('Mouse sensitivity', range('sensitivity', 0.2, 3, 0.05))}
      ${row('Invert mouse Y', check('invertY'))}
      ${row('Head bob', check('headBob'))}
      ${row('Toggle run (tap instead of hold)', check('toggleRun'))}
      ${row('Navigation', `<select data-k="navigation"><option value="guided">Guided — marker and map position</option><option value="explorer">Explorer — find your own way</option></select>`)}
      ${row('Objective marker on compass', check('marker'))}
      ${row('Fullscreen', check('fullscreen'))}
      ${row('Master volume', range('master', 0, 1, 0.01))}
      ${row('Music', range('music', 0, 1, 0.01))}
      ${row('Ambience', range('ambience', 0, 1, 0.01))}
      ${row('Effects', range('sfx', 0, 1, 0.01))}
      ${row('Voices & radio', range('voice', 0, 1, 0.01))}
      <div class="btnrow"><button class="btn controls">Controls</button><button class="btn back">Back</button></div>`;
    this.showPanel(html, (p) => {
      p.querySelector('[data-k="quality"]').value = settings.quality;
      p.querySelector('[data-k="navigation"]').value = settings.navigation || 'guided';
      p.querySelector('.controls').onclick = () => { this.sound?.click(); this.controlsPanel(settings, onChange, () => this.settingsPanel(settings, onChange, onBack)); };
      p.querySelectorAll('[data-k]').forEach((inp) => {
        const k = inp.dataset.k;
        const ev = inp.type === 'range' ? 'input' : 'change';
        inp.addEventListener(ev, () => {
          settings[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? parseFloat(inp.value) : inp.value;
          onChange(settings, k);
        });
      });
      p.querySelector('.back').onclick = onBack;
    }, onBack);
  }

  // Controls: click an action, press the key (or mouse button) to put it on; Esc cancels. A key already used by another
  // action is swapped onto that one, so nothing is ever left unbound by accident.
  controlsPanel(settings, onChange, onBack) {
    const html = `<h2>Controls</h2><div class="binds"></div>
      <div class="hint">Click an action, then press a key or mouse button. Esc cancels. Arrow keys always move; 1 2 3 pick a reply.</div>
      <div class="btnrow"><button class="btn reset">Reset to defaults</button><button class="btn back">Back</button></div>`;
    this.showPanel(html, (p) => {
      const box = p.querySelector('.binds');
      const draw = () => {
        box.innerHTML = '';
        for (const a of ACTIONS) {
          const r = el('div', 'row bind', `<label>${a.label}</label><button class="key">${keyName(K[a.id])}</button>`);
          r.querySelector('button').onclick = (ev) => { ev.stopPropagation(); this.sound?.click(); capture(a, r.querySelector('button')); };
          box.appendChild(r);
        }
      };
      const capture = (a, btn) => {
        btn.textContent = 'press a key…';
        btn.classList.add('wait');
        const done = (code) => {
          window.removeEventListener('keydown', onKey, true);
          window.removeEventListener('mousedown', onMouse, true);
          this.capturing = false;
          if (code) {
            const b = { ...K };
            const other = Object.keys(b).find((k) => k !== a.id && b[k] === code);
            if (other) b[other] = b[a.id]; // swap
            b[a.id] = code;
            settings.bindings = b;
            onChange(settings, 'bindings');
          }
          draw();
        };
        const onKey = (e) => { e.preventDefault(); e.stopImmediatePropagation(); done(e.code === 'Escape' ? null : e.code); };
        const onMouse = (e) => { e.preventDefault(); e.stopImmediatePropagation(); done('Mouse' + e.button); };
        this.capturing = true;
        window.addEventListener('keydown', onKey, true);
        setTimeout(() => window.addEventListener('mousedown', onMouse, true), 80); // not the click that opened it
      };
      draw();
      p.querySelector('.reset').onclick = () => { this.sound?.click(); settings.bindings = { ...DEFAULT_BINDINGS }; onChange(settings, 'bindings'); draw(); };
      p.querySelector('.back').onclick = onBack;
    }, onBack);
  }

  // ------------------------------------------------------------ cinematic
  async chapterCard(day, title, date) {
    const c = this.layers.card;
    c.innerHTML = `<div class="day">Day ${DAY_WORDS[day]}</div><div class="ttl">${title}</div><div class="date">${date}</div>`;
    c.style.opacity = 0;
    c.classList.remove('hidden');
    this.setDayLabel(`Day ${DAY_WORDS[day]} · ${title}`);
    await wait(0.1);
    c.style.opacity = 1;
    await wait(4.2);
    c.style.opacity = 0;
    setTimeout(() => c.classList.add('hidden'), 1700);
  }

  async textSlides(lines, opts = {}) {
    const c = this.layers.cine;
    c.innerHTML = `<div class="txt"></div><div class="skip">${kn('skip')} — continue</div>`;
    c.classList.remove('hidden');
    c.style.opacity = 1;
    const tx = c.querySelector('.txt');
    let skip = false;
    const onKey = (e) => { if (is(e, 'skip') || is(e, 'interact') || e.code === 'Space') skip = true; };
    window.addEventListener('keydown', onKey);
    for (const l of lines) {
      tx.style.opacity = 0;
      tx.textContent = l;
      await wait(0.3);
      tx.style.opacity = 1;
      skip = false;
      const dur = ((opts.slow ? 3.5 : 2.6) + l.length * 0.035) * TIMING.scale;
      const t0 = performance.now();
      while ((performance.now() - t0) / 1000 < dur && !skip) await wait(0.05);
      tx.style.opacity = 0;
      await wait(1.3);
    }
    window.removeEventListener('keydown', onKey);
    c.style.opacity = 0;
    await wait(1.0);
    c.classList.add('hidden');
  }

  async credits() {
    const c = this.layers.credits;
    c.innerHTML = `<h1>THE LONG QUIET</h1><p>A story of the Kestrel Basin</p><p style="margin-top:30px">Written and built with three.js and a lot of pine trees</p><p>Music by <b>bbatv</b>, <b>migfus20</b> and <b>SpringySpringo</b> (OpenGameArt.org) — CC BY 3.0 / 4.0</p><p>and <b>Kevin MacLeod</b> (incompetech.com) — CC BY 4.0</p><p>Field recordings &amp; foley by the <b>Freesound.org</b> community</p><p style="font-size:11px">full list in CREDITS.md</p><p style="margin-top:40px">Thank you for listening.</p>`;
    c.style.opacity = 0;
    c.classList.remove('hidden');
    await wait(0.1);
    c.style.opacity = 1;
    await wait(11);
    c.style.opacity = 0;
    await wait(2.2);
    c.classList.add('hidden');
  }

  // ------------------------------------------------------------ intro cinematic
  ensureCine() {
    if (this.cineEl) return this.cineEl;
    const e = el('div', 'layer');
    e.id = 'cinelayer';
    e.innerHTML = `<div class="lb top"></div><div class="lb bot"></div><div class="cap"></div><div class="skiph"><svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="12" class="bg"/><circle cx="15" cy="15" r="12" class="fg" stroke-dasharray="75.4" stroke-dashoffset="75.4" transform="rotate(-90 15 15)"/></svg><span>Hold Space or ${kn('skip')} to skip</span></div><div class="tcard"><h1>The Long<b>Quiet</b></h1></div>`;
    this.root.appendChild(e);
    this.cineEl = e;
    return e;
  }
  letterbox(on) { this.ensureCine().classList.toggle('lbon', on); }
  caption(text) {
    const c = this.ensureCine().querySelector('.cap');
    if (!text) { c.classList.remove('on'); return; }
    c.textContent = text;
    void c.offsetWidth;
    c.classList.add('on');
  }
  skipHint(p) {
    const e = this.ensureCine().querySelector('.skiph');
    e.classList.toggle('on', p > 0 || this.cineEl.classList.contains('lbon'));
    e.querySelector('.fg').setAttribute('stroke-dashoffset', String(75.4 * (1 - p)));
  }
  async titleCard() {
    const t = this.ensureCine().querySelector('.tcard');
    t.classList.add('on');
    await wait(5.5);
    t.classList.remove('on');
    await wait(2.0);
  }

  fade(on, time = 1) {
    const f = this.layers.fade;
    f.style.transition = `opacity ${time}s`;
    f.style.opacity = on ? 1 : 0;
    return wait(time);
  }
}
