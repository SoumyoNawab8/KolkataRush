// DOM side of the game: menu, HUD, pause and finish sheets.

import { RouteMap } from './routeMap.js';
import { SIGN_FONT } from '../world/textures.js';

const $ = (id) => document.getElementById(id);

export const formatTime = (t) => {
  const c = Math.floor(t * 100 + 1e-6);
  return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
};
export const ordinal = (n) => ['1st', '2nd', '3rd', '4th'][n - 1];
const formatDelta = (d) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`;

export class UI {
  constructor() {
    for (const id of ['hud', 'pad', 'menu', 'pause', 'finish', 'over', 'rotate', 'loading', 'time', 'place', 'speed', 'gear', 'tach', 'nitro', 'lapNo', 'routeFill', 'split', 'drift', 'toast', 'count', 'rushEdge', 'btnMute']) this[id] = $(id);
    this.timers = {};
    this.shown = {};
  }

  loading_(text, f) {
    $('loadText').textContent = text;
    $('loadFill').style.clipPath = `inset(0 ${(1 - f) * 100}% 0 0)`;
  }

  setTrack(track) {
    const { def } = track;
    $('mapName').textContent = def.name;
    $('mapVia').textContent = def.via;
    this.preview = new RouteMap($('mapPreview'), track, { line: '#f4f7fa', width: 15, labels: SIGN_FONT, pad: 44 });
    this.mini = new RouteMap($('minimap'), track, { line: '#f4f7fa', casing: 'rgba(12,22,46,.75)', width: 11, pad: 30 });
    $('routePins').innerHTML = '';
    this.pins = track.checkpoints.map((c) => {
      const i = document.createElement('i');
      i.style.left = `${track.progress(c.s) * 100}%`;
      $('routePins').append(i);
      return i;
    });
  }

  /** The race that was chosen: how many laps or which route, and the best time over it. */
  race({ laps, goal, open, def, route }, best) {
    document.body.classList.toggle('sprint', !!open); // no laps to count
    if (open) $('mapVia').textContent = def.routes[route].via;
    $('mapKm').textContent = `${(goal / 1000).toFixed(1)} km`;
    $('mapBest').textContent = best ? formatTime(best.time) : 'Not set';
    $('bestLine').textContent = best ? `Best ${formatTime(best.time)}` : '';
    $('lapOf').textContent = `/${laps}`;
  }

  /** Colours the little car by what has happened to each side of it. */
  damage(d) {
    for (const k of ['front', 'rear', 'left', 'right']) {
      const v = d[k];
      this.#set(`dmg-${k}`, v < 0.04 ? '' : v < 0.35 ? 'light' : v < 0.7 ? 'mid' : 'bad', (c) => ($(`dmg-${k}`).className = c));
    }
    this.#set('dmgText', d.total < 0.02 ? '' : `<span>Damage </span>${Math.floor(d.total * 100)}%`, (v) => ($('dmgText').innerHTML = v));
  }

  muted(on) {
    this.btnMute.classList.toggle('off', on);
    $('btnSound').textContent = on ? 'Sound off' : 'Sound on';
  }

  /** Builds a segmented control. */
  segment(id, options, value, onChange) {
    const root = $(id);
    root.innerHTML = '';
    // A long list, like the weather of a whole year in the hills, folds into a drop-down.
    const long = options.length > 8;
    root.classList.toggle('long', long);
    if (long) {
      const s = document.createElement('select');
      s.setAttribute('aria-label', root.closest('fieldset')?.querySelector('legend')?.textContent || '');
      for (const [key, label] of options) s.add(new Option(label, key, false, key === value));
      s.onchange = () => onChange(s.value);
      root.append(s);
      return;
    }
    for (const [key, label] of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset.key = key;
      b.setAttribute('aria-pressed', String(key === value));
      b.onclick = () => {
        for (const x of root.children) x.setAttribute('aria-pressed', String(x === b));
        onChange(key);
      };
      root.append(b);
    }
  }

  press(id, key) {
    const list = $(id).querySelector('select');
    if (list) list.value = key;
    else for (const x of $(id).children) x.setAttribute('aria-pressed', String(x.dataset.key === key));
  }

  /** What the chosen car is good at, each measured against the best of the four. */
  car(design, all) {
    const top = ({ tune: { power = 1, drag = 1 } }) => Math.cbrt(power / drag);
    const of = { Speed: top, Launch: (d) => d.tune.traction ?? 1, Grip: (d) => d.tune.grip ?? 1 };
    $('carTraits').innerHTML = Object.entries(of)
      .map(([name, f]) => {
        const values = all.map(f);
        const [least, most] = [Math.min(...values), Math.max(...values)];
        const share = 0.45 + (0.55 * (f(design) - least)) / (most - least); // the differences are small: shown larger than they are
        const rank = 1 + values.filter((v) => v > f(design) + 1e-6).length;
        return `<span role="img" aria-label="${name}: ${ordinal(rank)} of ${all.length}">${name}<i style="--v:${share.toFixed(2)}"></i></span>`;
      })
      .join('');
  }

  /** Where the menu leaves the car in sight, as parts of the window: beside it, or between the title and the sign. */
  room(now) {
    if (this.free && Math.abs(now - this.free.at) < 0.4) return this.free;
    const W = innerWidth;
    const H = innerHeight;
    const box = (q) => document.querySelector(`#menu ${q}`).getBoundingClientRect();
    const [title, sign, options, go] = ['h1', '.sign', '.options', '.go'].map(box);
    const right = Math.max(sign.right, options.right, go.right);
    const end = options.left > sign.right ? options.left : W;
    const rooms = [
      { x: right, y: 0, w: W - right, h: H },
      { x: 0, y: title.bottom, w: end, h: sign.top - title.bottom },
    ];
    const size = (r) => Math.min(r.w / 2.3, r.h); // a car is about that much wider than high
    let r = size(rooms[1]) > size(rooms[0]) ? rooms[1] : rooms[0];
    if (size(r) < 40) r = { x: 0, y: 0, w: W, h: H }; // hardly any: let it be behind everything
    const part = (v, of) => Math.max(0.05, v / of);
    this.free = { x: r.x / W, y: r.y / H, w: part(r.w, W), h: part(r.h, H), at: now };
    return this.free;
  }

  paints(list, value, onChange) {
    const root = $('optPaint');
    root.innerHTML = '';
    for (const p of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = p.color;
      b.setAttribute('aria-label', p.name);
      b.title = p.name;
      b.setAttribute('aria-pressed', String(p.id === value));
      b.onclick = () => {
        for (const x of root.children) x.setAttribute('aria-pressed', String(x === b));
        onChange(p.id);
      };
      root.append(b);
    }
  }

  /** screen: 'menu' | 'race' | 'pause' | 'finish' | 'wreck' (nothing but the picture) | 'over' */
  show(screen, touch) {
    this.menu.hidden = screen !== 'menu';
    this.pause.hidden = screen !== 'pause';
    this.finish.hidden = screen !== 'finish';
    this.over.hidden = screen !== 'over';
    this.hud.hidden = !['race', 'pause'].includes(screen);
    this.pad.hidden = !(touch && screen === 'race') || this.padded;
    this.screen = screen;
    if (this.padded) this.focusFirst();
  }

  /** A controller was plugged in or pulled out. sony: its buttons carry shapes instead of letters. */
  controller(on, sony, touch) {
    this.padded = on;
    document.body.classList.toggle('padded', on);
    $('boardKeys').hidden = on;
    const hint = $('padKeys');
    hint.hidden = !on;
    this.pad.hidden = !(touch && this.screen === 'race') || on;
    if (!on) return;
    const [gas, brake, nitro, drift, lights, camera, horn, pause] = sony ? ['R2', 'L2', 'Cross', 'Circle', 'Square', 'Triangle', 'L1', 'Options'] : ['RT', 'LT', 'A', 'B', 'X', 'Y', 'LB', 'Menu'];
    hint.innerHTML = [['Left stick', 'steer'], [gas, 'gas'], [brake, 'brake'], [drift, 'drift'], [nitro, 'nitro'], [camera, 'camera'], [lights, 'lights'], [horn, 'horn'], ['D-pad', 'indicators'], [pause, 'pause']].map(([k, v]) => `<kbd>${k}</kbd> ${v}`).join(', ');
    this.focusFirst();
  }

  get sheet() {
    return [this.pause, this.finish, this.over, this.menu].find((e) => !e.hidden);
  }

  focusFirst() {
    const { sheet } = this;
    if (sheet) (sheet.querySelector('#btnRace, .primary') || sheet.querySelector('button'))?.focus();
  }

  /** Moves the focus to the nearest button in a direction, for controllers. */
  move(dx, dy) {
    const { sheet } = this;
    if (!sheet) return;
    const at = document.activeElement;
    if (!sheet.contains(at) || at.tagName !== 'BUTTON') return this.focusFirst();
    const a = at.getBoundingClientRect();
    const mid = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    const [ax, ay] = mid(a);
    let best = null;
    let least = Infinity;
    for (const b of sheet.querySelectorAll('button')) {
      if (b === at || !b.offsetParent) continue;
      const r = b.getBoundingClientRect();
      const [bx, by] = mid(r);
      const along = dx ? (bx - ax) * dx : (by - ay) * dy;
      if (along < 4) continue;
      // Up and down: rows overlap sideways, so distance to the button's nearest edge counts, not to its middle.
      const aside = dx ? Math.abs(by - ay) : Math.max(0, r.left - ax, ax - r.right);
      if (dx && aside > a.height) continue;
      const d = along + aside * 2.5;
      if (d < least) [least, best] = [d, b];
    }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
  }

  accept() {
    const at = document.activeElement;
    if (this.sheet?.contains(at) && at.tagName === 'BUTTON') at.click();
    else this.focusFirst();
  }

  resetRace() {
    for (const p of this.pins) p.classList.remove('done');
    for (const id of ['split', 'drift', 'toast']) this[id].classList.remove('on');
    this.countdown('');
    this.shown = {};
  }

  /** Writes only what changed: DOM writes are the expensive part on phones. */
  #set(key, value, write) {
    if (this.shown[key] === value) return;
    this.shown[key] = value;
    write(value);
  }

  /** place: { at, of, note } in the race. rivals: for the map. */
  update({ time, car, progress, lap, driftRun, place, rivals }) {
    this.#set('time', formatTime(time), (v) => (this.time.textContent = v));
    this.#set('speed', Math.round(Math.abs(car.speed) * 3.6), (v) => (this.speed.textContent = v));
    this.#set('gear', car.vf < -0.5 ? 'R' : car.gear, (v) => (this.gear.textContent = v));
    this.#set('hot', car.rpm > 0.93, (v) => this.gear.classList.toggle('hot', v));
    this.#set('rpm', Math.round((1 - car.rpm) * 100), (v) => (this.tach.style.clipPath = `inset(0 ${v}% 0 0)`));
    this.#set('nitro', Math.round((1 - car.nitro) * 200) / 2, (v) => (this.nitro.style.clipPath = `inset(0 ${v}% 0 0)`));
    this.#set('burn', car.nitroOn, (v) => this.nitro.classList.toggle('burn', v));
    this.#set('edge', car.nitroOn ? 1 : 0, (v) => {
      this.rushEdge.style.transition = 'opacity .25s';
      this.rushEdge.style.opacity = v;
    });
    this.#set('lap', lap, (v) => (this.lapNo.textContent = v));
    this.#set('fill', Math.round((1 - progress) * 1000) / 10, (v) => (this.routeFill.style.clipPath = `inset(0 ${v}% 0 0 round 5px)`));
    if (place) {
      this.#set('place', place.at, (v) => (this.place.firstElementChild.textContent = v));
      this.#set('placeNote', place.note, (v) => (this.place.lastElementChild.textContent = v));
    }
    if (driftRun > 40) {
      this.#set('drift', Math.round(driftRun / 10) * 10, (v) => (this.drift.textContent = `Drift ${v}`));
      this.#flash('drift', 700);
    }
    this.mini.draw(car, rivals);
  }

  #flash(id, ms) {
    this[id].classList.add('on');
    clearTimeout(this.timers[id]);
    this.timers[id] = setTimeout(() => this[id].classList.remove('on'), ms);
  }

  driftResult(points) {
    this.drift.textContent = `Drift +${points}`;
    this.shown.drift = null;
    this.#flash('drift', 1300);
  }

  notify(text, ms = 1100) {
    this.toast.textContent = text;
    this.#flash('toast', ms);
  }

  /** Something the crowd calls out, at a place on the screen (0..1). */
  shout(text, x, y) {
    const b = document.createElement('b');
    b.textContent = text;
    b.style.left = `${(Math.min(0.88, Math.max(0.12, x)) * 100).toFixed(1)}%`;
    b.style.top = `${(Math.min(0.7, Math.max(0.16, y)) * 100).toFixed(1)}%`;
    b.style.animationDuration = `${(1.1 + text.length * 0.05).toFixed(2)}s`; // time enough to read it
    b.onanimationend = () => b.remove();
    const box = document.getElementById('shouts');
    const others = [...box.children];
    box.append(b);
    // Whole on the screen, and in the driver's seat on a phone clear of the clock on the left.
    const { classList } = document.body;
    const half = b.offsetWidth / 2;
    const from = half + (classList.contains('touch') && classList.contains('inside') ? 130 : 10);
    b.style.left = `${Math.max(from, Math.min(box.offsetWidth - half - 10, b.offsetLeft))}px`;
    // A new call takes the place of an older one that it would be written across.
    for (const o of others) {
      const wide = (o.offsetWidth + b.offsetWidth) / 2 + 12;
      if (Math.abs(o.offsetLeft - b.offsetLeft) < wide && Math.abs(o.offsetTop - b.offsetTop) < b.offsetHeight + 30) o.remove();
    }
  }

  checkpoint(index, name, time, delta) {
    this.pins[index]?.classList.add('done');
    const d = delta == null ? '' : `<span class="${delta < 0 ? 'ahead' : 'behind'}">${formatDelta(delta)}</span>`;
    this.split.innerHTML = `${name}<b class="num">${formatTime(time)} ${d}</b>`;
    this.#flash('split', 4200);
  }

  /** The line was crossed with more laps to go: the route bar starts afresh. */
  lap(n, time, delta) {
    this.checkpoint(-1, `Lap ${n}`, time, delta);
    for (const p of this.pins) p.classList.remove('done');
  }

  countdown(text) {
    for (const b of this.count.children) b.classList.toggle('pop', b.textContent === text);
  }

  /** The race as it stands: rivals still on the road have no time yet. */
  standings(order) {
    const first = order[0].time;
    const won = order[0].player;
    const at = order.findIndex((e) => e.player) + 1;
    $('finishTitle').textContent = won ? `You won at ${this.goal}` : `You came ${ordinal(at)} at ${this.goal}`;
    $('finalOrder').innerHTML = order
      .map((e, i) => `<tr class="${e.player ? 'you' : ''}"><td class="num">${i + 1}</td><td><i style="background:${e.dot || 'var(--brake)'}"></i>${e.name}</td><td>${e.time == null ? (e.out ? 'Wrecked' : 'On the road') : i ? `+${(e.time - first).toFixed(2)}` : formatTime(e.time)}</td></tr>`)
      .join('');
  }

  /** The car blew up before the finish. */
  gameOver({ done, left, near, lap, time, place, topSpeed, broken, bill, joke }) {
    const km = (m) => `${(m / 1000).toFixed(1)} km`;
    $('overDone').textContent = km(done);
    $('overNote').textContent = `Your car blew up near ${near}${lap ? ` on lap ${lap}` : ''}, ${km(left)} short of the finish.`;
    $('overJoke').textContent = `“${joke}”`;
    $('overTime').textContent = formatTime(time);
    $('overPlace').textContent = ordinal(place) || '';
    $('overTop').textContent = `${Math.round(topSpeed * 3.6)} km/h`;
    $('overBroken').textContent = broken;
    $('overBill').textContent = `₹${bill.toLocaleString('en-IN')}`;
  }

  results({ time, best, previous, isBest, splits, topSpeed, drift, finishName, damage, broken, bill, order }) {
    this.goal = finishName;
    this.standings(order);
    $('finalTime').textContent = formatTime(time);
    $('finalNote').textContent = isBest
      ? previous ? `New best time, ${(previous - time).toFixed(2)} s faster than before` : 'First time on the board. Now beat it.'
      : `${(time - best).toFixed(2)} s off your best`;
    $('finalSplits').innerHTML = splits
      .map((s) => `<tr><td>${s.name}</td><td>${formatTime(s.time)}</td><td class="${s.delta < 0 ? 'ahead' : 'behind'}">${s.delta == null ? '' : formatDelta(s.delta)}</td></tr>`)
      .join('');
    $('finalTop').textContent = `${Math.round(topSpeed * 3.6)} km/h`;
    $('finalDrift').textContent = Math.round(drift).toLocaleString('en-IN');
    $('finalBest').textContent = formatTime(best);
    $('finalDamage').textContent = `${Math.round(damage * 100)}%`;
    $('finalBroken').textContent = broken;
    $('finalBill').textContent = `₹${bill.toLocaleString('en-IN')}`;
  }
}
