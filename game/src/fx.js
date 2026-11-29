// Screen-space sparks and dust on a thin 2D canvas over the world: the puff a broken block
// throws, the golden scatter a cinder gives up, and the amber wash when gravel lands on you.

export function createFx(canvas) {
  const ctx = canvas.getContext('2d');
  const motes = [];
  let flash = 0;
  let flashColor = '255,190,80';

  function resize(width, height) {
    canvas.width = width;
    canvas.height = height;
  }

  function spawn(x, y, count, color, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      motes.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - speed * 0.3,
        life: life * (0.6 + Math.random() * 0.7),
        max: life,
        color,
        size: size * (0.6 + Math.random()),
      });
    }
  }

  /** A broken block's dust, thrown from the crosshair. */
  function burst(x, y, color) {
    spawn(x, y, 16, color, 210, 0.65, 3.4);
  }

  /** A cinder's sparks: gold, wider, longer lived. */
  function sparks(x, y) {
    spawn(x, y, 34, '255,206,94', 320, 1.0, 3.8);
    spawn(x, y, 12, '255,255,236', 180, 1.3, 2.4);
    flash = 0.5;
    flashColor = '255,196,92';
  }

  function hit() {
    flash = 0.55;
    flashColor = '235,70,60';
  }

  function update(dt) {
    for (let i = motes.length - 1; i >= 0; i -= 1) {
      const m = motes[i];
      m.life -= dt;
      if (m.life <= 0) {
        motes.splice(i, 1);
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.vy += 520 * dt;
      m.vx *= 1 - 1.6 * dt;
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 1.9);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const m of motes) {
      const alpha = Math.max(0, m.life / m.max);
      ctx.fillStyle = `rgba(${m.color},${alpha * 0.85})`;
      ctx.fillRect(m.x - m.size / 2, m.y - m.size / 2, m.size, m.size);
    }
    if (flash > 0.01) {
      const gradient = ctx.createRadialGradient(
        canvas.width / 2, canvas.height / 2, canvas.height * 0.2,
        canvas.width / 2, canvas.height / 2, canvas.height * 0.95,
      );
      gradient.addColorStop(0, `rgba(${flashColor},0)`);
      gradient.addColorStop(1, `rgba(${flashColor},${flash * 0.5})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  return { resize, burst, sparks, hit, update, draw };
}
