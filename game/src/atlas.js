// Every texture in the game, painted pixel by pixel at load into one 256 x 256 atlas.
// Nothing is loaded from disk or the network: the stone, the soil and the glowing cinders are
// all drawn here from a seeded random, so the game ships as code alone.

export const TILE_PX = 32;
export const GRID = 8;
export const ATLAS_PX = TILE_PX * GRID;

/** A tiny seeded random so the same tile paints the same way every load. */
function painter(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return (s >>> 8) / 16777216;
  };
}

function hex(color) {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/**
 * Paint one tile: a noisy base colour, then a few hundred speckles of the lighter and darker
 * tones, then optional cracks and glints. `opts` describes the look of each material.
 */
function paintTile(ctx, index, opts) {
  const base = hex(opts.base);
  const light = hex(opts.light);
  const dark = hex(opts.dark);
  const px = TILE_PX;
  const ox = (index % GRID) * px;
  const oy = Math.floor(index / GRID) * px;
  const random = painter(0x51ed + index * 7919);
  const image = ctx.createImageData(px, px);
  const data = image.data;
  for (let y = 0; y < px; y += 1) {
    for (let x = 0; x < px; x += 1) {
      const lump = random();
      const shade = random();
      let color = mix(base, shade > 0.5 ? light : dark, lump * (opts.contrast ?? 0.35));
      // Faint horizontal bedding, so a wall of stone reads as layers rather than a flat wash.
      if (opts.bedding) {
        const seam = Math.abs(((y + Math.round(4 * Math.sin(x * 0.4))) % 11) - 5) < 0.9;
        if (seam) color = mix(color, dark, 0.3);
      }
      const i = (y * px + x) * 4;
      data[i] = color[0];
      data[i + 1] = color[1];
      data[i + 2] = color[2];
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, ox, oy);

  // Cracks: a couple of wandering dark lines, so the surface has some grain at a glance.
  if (opts.cracks) {
    ctx.strokeStyle = `rgba(${dark[0]},${dark[1]},${dark[2]},0.55)`;
    ctx.lineWidth = 1;
    for (let c = 0; c < 2; c += 1) {
      let x = ox + 4 + random() * (px - 8);
      let y = oy + random() * px;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let step = 0; step < 5; step += 1) {
        x += (random() - 0.5) * 8;
        y += 3 + random() * 4;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // Glints: bright pixels for ore and moss, which is what makes a cinder readable from across the hollow.
  if (opts.glints) {
    for (let g = 0; g < opts.glints; g += 1) {
      const gx = ox + 3 + Math.floor(random() * (px - 6));
      const gy = oy + 3 + Math.floor(random() * (px - 6));
      const size = random() < 0.3 ? 3 : 2;
      ctx.fillStyle = `rgb(${light[0]},${light[1]},${light[2]})`;
      ctx.fillRect(gx, gy, size, size);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(gx, gy, 1, 1);
    }
  }
}

/**
 * Build the atlas canvas: tile 0 Voidstone, 1 Soil, 2 Rock, 3 Deeprock, 4 Gravel, 5 Cinder,
 * 6 Plinth, 7 Heart, 8 Heart awake, 9 Glowmoss.
 */
export function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, ATLAS_PX, ATLAS_PX);

  paintTile(ctx, 0, { base: 0x1b1e2c, light: 0x2a2f42, dark: 0x0c0e17, contrast: 0.5, cracks: true });
  paintTile(ctx, 1, { base: 0x7d5636, light: 0x9c6b44, dark: 0x543a24, contrast: 0.42 });
  paintTile(ctx, 2, { base: 0x6b7280, light: 0x878f9d, dark: 0x4a515c, contrast: 0.38, bedding: true, cracks: true });
  paintTile(ctx, 3, { base: 0x3b4656, light: 0x4e5c70, dark: 0x232b37, contrast: 0.4, bedding: true, glints: 3 });
  paintTile(ctx, 4, { base: 0x8a7a60, light: 0xab9a7c, dark: 0x5e5142, contrast: 0.55 });
  paintTile(ctx, 5, { base: 0x4a362a, light: 0xffc24a, dark: 0x241a13, contrast: 0.5, glints: 26 });
  paintTile(ctx, 6, { base: 0x35605f, light: 0x467b78, dark: 0x223f3f, contrast: 0.3, cracks: false });
  paintTile(ctx, 7, { base: 0x3a3168, light: 0x8f7ae8, dark: 0x1b1740, contrast: 0.45, glints: 6 });
  paintTile(ctx, 8, { base: 0xffd98a, light: 0xfff6d8, dark: 0xc07a24, contrast: 0.5, glints: 30 });
  paintTile(ctx, 9, { base: 0x1b4a4d, light: 0x6cf0d6, dark: 0x0d2a2c, contrast: 0.4, glints: 18 });

  // A quiet bevel around the plinth tile, so player-built blocks look made rather than dug.
  const ox = (6 % GRID) * TILE_PX;
  const oy = Math.floor(6 / GRID) * TILE_PX;
  ctx.strokeStyle = 'rgba(140,200,196,0.30)';
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 2.5, oy + 2.5, TILE_PX - 5, TILE_PX - 5);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.strokeRect(ox + 5.5, oy + 5.5, TILE_PX - 11, TILE_PX - 11);

  return canvas;
}
