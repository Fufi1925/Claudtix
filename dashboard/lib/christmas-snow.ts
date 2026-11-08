/** Small, bounded snowfall simulation. Positions are CSS pixels; time is seconds.
 * Only an actual flake crossing a ledge adds snow. No timer fills the cards. */
export const SNOW_LIMITS = { flakes: 48, dust: 36, ledges: 32, cardDepth: 7, cloudyDepth: 4.5, cloudyLoad: 6, shakeCooldown: 28 } as const;
export type SnowLedge = {
  x: number; y: number; width: number; bend: number; cloudy: boolean;
  heights: number[]; load: number; lastShake: number;
};
export type SnowFlake = { x: number; y: number; radius: number; speed: number; phase: number; alpha: number };
export type SnowDust = { x: number; y: number; vx: number; vy: number; life: number };

export function createSnowLedge(x: number, y: number, width: number, cloudy = false, bend = 0): SnowLedge {
  return { x, y, width, bend, cloudy, heights: Array(Math.max(4, Math.min(96, Math.ceil(width / 10) + 1))).fill(0), load: 0, lastShake: -Infinity };
}

export function snowEdgeY(ledge: SnowLedge, fraction: number) {
  return ledge.y + ledge.bend * (2 * fraction - 1) ** 2;
}

export function depositSnow(ledge: SnowLedge, x: number, time: number): boolean {
  const fraction = Math.max(0, Math.min(1, (x - ledge.x) / ledge.width));
  const center = fraction * (ledge.heights.length - 1);
  const limit = ledge.cloudy ? SNOW_LIMITS.cloudyDepth : SNOW_LIMITS.cardDepth;
  for (let i = Math.max(0, Math.floor(center - 3)); i <= Math.min(ledge.heights.length - 1, center + 3); i++) {
    const edgeFade = Math.min(1, i / 1.8, (ledge.heights.length - 1 - i) / 1.8);
    ledge.heights[i] = Math.min(limit, ledge.heights[i] + .34 * Math.exp(-Math.pow((i - center) / 1.6, 2)) * edgeFade);
  }
  if (ledge.cloudy) ledge.load += 1;
  if (!ledge.cloudy || ledge.load < SNOW_LIMITS.cloudyLoad || time - ledge.lastShake < SNOW_LIMITS.shakeCooldown) return false;
  ledge.heights.fill(0);
  ledge.load = 0;
  ledge.lastShake = time;
  return true;
}

export class ChristmasSnow {
  flakes: SnowFlake[] = [];
  dust: SnowDust[] = [];
  time = 0;
  private budget = 0;
  constructor(public width: number, public height: number, private random = Math.random) {}

  step(seconds: number, ledges: SnowLedge[]): SnowLedge[] {
    const dt = Math.max(0, Math.min(.08, seconds));
    this.time += dt;
    const shakes: SnowLedge[] = [];
    this.budget = Math.min(1, this.budget + dt * Math.max(.7, Math.min(1.65, this.width / 1000)));
    if (this.budget >= 1 && this.flakes.length < SNOW_LIMITS.flakes) {
      this.budget -= 1;
      this.flakes.push({ x: this.random() * this.width, y: -8, radius: .9 + this.random() * 1.7, speed: 22 + this.random() * 18, phase: this.random() * Math.PI * 2, alpha: .35 + this.random() * .45 });
    }
    this.flakes = this.flakes.filter(flake => {
      const previous = flake.y;
      flake.y += flake.speed * dt;
      flake.x += Math.sin(this.time * .38 + flake.phase) * 7 * dt;
      for (const ledge of ledges) {
        if (flake.x <= ledge.x || flake.x >= ledge.x + ledge.width) continue;
        const index = (flake.x - ledge.x) / ledge.width * (ledge.heights.length - 1);
        const edge = snowEdgeY(ledge, index / (ledge.heights.length - 1)) - ledge.heights[Math.round(index)];
        if (previous + flake.radius > edge || flake.y + flake.radius < edge) continue;
        if (depositSnow(ledge, flake.x, this.time)) {
          shakes.push(ledge);
          for (let i = 0; i < 14 && this.dust.length < SNOW_LIMITS.dust; i++)
            this.dust.push({ x: ledge.x + this.random() * ledge.width, y: snowEdgeY(ledge, .5), vx: (this.random() - .5) * 95, vy: -12 - this.random() * 38, life: .65 + this.random() * .55 });
        }
        return false;
      }
      return flake.y < this.height + 12 && flake.x > -30 && flake.x < this.width + 30;
    });
    this.dust = this.dust.filter(particle => {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += dt * 90;
      return particle.life > 0;
    });
    return shakes;
  }
}
