// Draws the track spline for both the menu's highway sign and the in-race minimap.

export class RouteMap {
  constructor(canvas, track, { line, casing, width = 11, labels = null, pad = 34 }) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { willReadFrequently: true });
    this.track = track;
    const { P } = track;
    const i0 = P.indexAt(track.startS);
    const i1 = P.indexAt(track.finishS);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = i0; i <= i1; i++) {
      x0 = Math.min(x0, P.x[i]);
      x1 = Math.max(x1, P.x[i]);
      z0 = Math.min(z0, P.z[i]);
      z1 = Math.max(z1, P.z[i]);
    }
    const { width: w, height: h } = canvas;
    const k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (z1 - z0));
    this.map = (x, z) => [w / 2 + (x - (x0 + x1) / 2) * k, h / 2 + (z - (z0 + z1) / 2) * k];

    const base = (this.base = document.createElement('canvas'));
    base.width = w;
    base.height = h;
    const g = base.getContext('2d', { willReadFrequently: true });
    g.lineCap = g.lineJoin = 'round';
    const trace = (a, b) => {
      g.beginPath();
      for (let i = a; i <= b; i += 3) g.lineTo(...this.map(P.x[i], P.z[i]));
      g.stroke();
    };
    if (casing) {
      g.strokeStyle = casing;
      g.lineWidth = width + 8;
      trace(i0, i1);
    }
    g.strokeStyle = line;
    g.lineWidth = width;
    trace(i0, i1);
    // Landmark pins.
    for (const l of track.landmarks) {
      const [x, y] = this.map(l.x, l.z);
      g.fillStyle = '#f7b90a';
      g.strokeStyle = labels ? '#0b6a3c' : '#14264a';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(x, y, width * 0.95, 0, 7);
      g.fill();
      g.stroke();
    }
    if (labels) {
      g.font = `600 27px ${labels}`;
      g.fillStyle = '#f4f7fa';
      g.textBaseline = 'middle';
      for (const l of track.landmarks) {
        const [x, y] = this.map(l.x, l.z);
        // Beside the pin, or above or below it where the road runs on to both sides.
        if (l.label) {
          const reach = g.measureText(l.name).width / 2 + 14;
          g.textAlign = 'center';
          g.fillText(l.name, Math.max(reach, Math.min(w - reach, x)), y + (l.label === 'above' ? -40 : 42));
          continue;
        }
        const left = x > w * 0.5;
        g.textAlign = left ? 'right' : 'left';
        g.fillText(l.name, x + (left ? -28 : 28), y);
      }
    }
    this.draw();
  }

  /** Pass a car state to add the player's arrow. others: [{ dot, at: { x, z } }], the rivals. */
  draw(car = null, others = []) {
    const { g, canvas } = this;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(this.base, 0, 0);
    if (!car) return;
    for (const o of others) {
      const [u, v] = this.map(o.at.x, o.at.z);
      g.beginPath();
      g.arc(u, v, 11, 0, 7);
      g.fillStyle = o.dot;
      g.strokeStyle = '#14264a';
      g.lineWidth = 4;
      g.fill();
      g.stroke();
    }
    const [x, y] = this.map(car.x, car.z);
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI - car.heading);
    g.beginPath();
    g.moveTo(0, -21);
    g.lineTo(15, 16);
    g.lineTo(0, 8);
    g.lineTo(-15, 16);
    g.closePath();
    g.fillStyle = '#e5392b';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 5;
    g.stroke();
    g.fill();
    g.restore();
  }
}
