/**
 * Bake the two small volumes for the wardrobe. No runtime canvas or WebGL.
 * Run from the repository root with the dashboard dependencies installed.
 */
const path = require('node:path');
const fs = require('node:fs/promises');
const dashboard = path.resolve(__dirname, '../../dashboard');
const sharp = require(require.resolve('sharp', { paths: [dashboard] }));
const directory = process.argv[2] || path.join(dashboard, 'public/images/cloudy-wardrobe');

const clamp = t => Math.max(0, Math.min(1, t));
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

// Seeded, seamless 3D value noise keeps the fine wisps fixed across appearances.
let seed = 1551;
const random = Float32Array.from({ length: 1 << 18 }, () =>
  ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648) - 1);
const sample = (x, y, z) => random[(x & 63) | (y & 63) << 6 | (z & 63) << 12];
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const a = smooth(x - i), b = smooth(y - j), c = smooth(z - k);
  const slice = w => mix(
    mix(sample(i, j, w), sample(i + 1, j, w), a),
    mix(sample(i, j + 1, w), sample(i + 1, j + 1, w), a), b);
  return mix(slice(k), slice(k + 1), c);
}

// Each puff is an ellipsoid [centre x, y, z, radius x, y, z].
// The frame spans x from -1 to 1. Negative y is up. Negative z is nearer.
const portal = [
  [-.69, .065, 0, .215,.252,.175], [-.559,-.201,.009, .212,.212,.183],
  [-.372,-.266,.057, .2,.178,.168], [-.132,-.394,.006, .291,.263,.246],
  [.123,-.38,.06, .175,.121,.157], [.342,-.34,-.037, .234,.208,.184],
  [.563,-.178,.026, .174,.163,.162], [.686,.06,0, .231,.249,.206],
  [.581,.272,.038, .209,.218,.173], [.301,.397,-.031, .185,.147,.152],
  [.012,.419,.01, .264,.163,.186], [-.32,.391,.015, .217,.155,.16],
  [-.534,.308,-.03, .215,.18,.166],
  [-.752,.266,-.12, .138,.138,.139], [-.401,.423,-.118, .092,.114,.104],
  [.454,.413,-.111, .133,.112,.129], [.765,-.134,-.027, .106,.106,.129],
  [-.394,-.438,.015, .118,.109,.126], [.059,-.518,-.078, .14,.129,.135],
  [-.707,-.132,-.122, .118,.137,.128], [.719,.244,-.137, .13,.092,.102],
  [-.133,.482,-.121, .137,.101,.117], [.185,.49,-.12, .093,.084,.093],
];
const island = [
  [0,-.022,.052, .711,.123,.305], [-.662,-.077,.019, .15,.113,.17],
  [-.807,.001,0, .117,.077,.108], [-.52,-.092,.099, .156,.127,.144],
  [-.595,.028,-.081, .157,.119,.162], [-.371,.077,-.127, .156,.12,.166],
  [-.191,.046,-.158, .148,.105,.114], [.035,.094,-.095, .202,.137,.16],
  [.296,.042,-.13, .173,.131,.147], [.52,.034,-.103, .152,.12,.149],
  [.448,-.065,.065, .182,.124,.181], [.63,-.056,.039, .145,.11,.134],
  [.741,.009,-.015, .133,.093,.139], [.874,.033,.023, .064,.043,.074],
  [.184,.122,-.141, .109,.067,.095], [-.548,.075,-.15, .101,.069,.089],
  [-.424,.005,-.197, .098,.087,.07], [.383,.043,-.196, .114,.083,.086],
  [.623,-.029,-.124, .096,.106,.088], [-.747,-.042,-.121, .087,.078,.099],
];

function render(puffs, width, height) {
  const ring = puffs === portal;
  const step = 2 / width, depth = step * 2;
  const pixels = width * height;
  const plane = () => new Float32Array(pixels);
  const opacity = plane(), light = plane(), density = plane();
  let incident = plane().fill(1), transmitted = plane();
  for (let z = -.36; z < .4; z += depth) {
    density.fill(-1);
    for (const [cx, cy, cz, rx, ry, rz] of puffs) {
      const slice = 1 - ((z - cz) / rz) ** 2;
      if (slice < -.55) continue;
      const start = Math.max(0, Math.floor((cx - rx * 1.26 + 1) / step));
      const end = Math.min(width, Math.ceil((cx + rx * 1.26 + 1) / step));
      const top = Math.max(0, Math.floor((cy - ry * 1.26) / step + height / 2));
      const bottom = Math.min(height, Math.ceil((cy + ry * 1.26) / step + height / 2));
      for (let j = top; j < bottom; j++) {
        const row = slice - (((j - height / 2) * step - cy) / ry) ** 2;
        if (row < -.55) continue;
        for (let i = start; i < end; i++) {
          const index = j * width + i;
          const field = row - ((i * step - 1 - cx) / rx) ** 2;
          density[index] = Math.max(density[index], field);
        }
      }
    }

    // Integrate light from the upper left and accumulate scattered light
    // towards the camera, front to back, one z slice at a time.
    for (let j = 0; j < height; j++) {
      const y = (j - height / 2) * step;
      for (let i = 0; i < width; i++) {
        const p = j * width + i, x = i * step - 1;
        const source = p - 2 * width - 1;
        const sun = j < 3 || i < 2 ? 1 :
          incident[source] * .4 + (incident[source - width] + incident[source + width] +
            incident[source - 1] + incident[source + 1]) * .15;
        let field = density[p];
        if (ring) {
          const aperture = (x / .615) ** 2 + ((y - .012) / .418) ** 2;
          field = Math.min(field, (aperture - .99) * 3.2 + z * z * 3);
        }
        if (field <= -.54) { transmitted[p] = sun; continue; }
        const u = x * 16, v = y * 16, w = z * 16;
        field += .29 * noise(u, v, w) + .16 * noise(u*2.15, v*2.15, w*2.15) +
          .1 * noise(u*4.4, v*4.4, w*4.4) + .07 * noise(u*9, v*9, w*9);
        const fog = smooth(clamp((field + .27) / .91));
        const absorb = Math.exp(-fog * depth * (ring ? 54 : 67));
        transmitted[p] = sun * absorb;
        const weight = (1 - opacity[p]) * (1 - absorb);
        opacity[p] += weight;
        light[p] += weight * sun;
      }
    }
    [incident, transmitted] = [transmitted, incident];
  }
  return (bright, shadow) => {
    const data = Buffer.alloc(pixels * 4);
    for (let p = 0; p < pixels; p++) {
      const alpha = opacity[p];
      if (alpha < .005) continue;
      const y = Math.floor(p / width) / height;
      const direct = light[p] / alpha;
      const edge = 1 - alpha ** 4;
      const value = clamp(1.05 * direct + .32 * (1 - y) + .13 * edge - .13);
      for (let c = 0; c < 3; c++) data[4*p+c] = Math.round(mix(shadow[c], bright[c], value));
      data[4*p+3] = Math.round(alpha * 255);
    }
    return sharp(data, { raw: { width, height, channels: 4 } });
  };
}

(async () => {
  await fs.mkdir(directory, { recursive: true });
  for (const [name, volume, width, height] of [['portal', portal, 640, 480], ['island', island, 1120, 320]]) {
    const shade = render(volume, width, height);
    for (const [theme, bright, shadow] of [['day', [255,254,250], [125,147,193]], ['dusk', [233,242,255], [30,39,73]]]) {
      const asset = shade(bright, shadow);
      await asset.webp({ quality: 92, effort: 6 }).toFile(path.join(directory, name + '-' + theme + '.webp'));
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
