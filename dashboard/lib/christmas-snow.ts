/** Bounded layered snowfall. Snow on moving objects turns into falling grains,
 * rather than disappearing or hovering at an old DOM rectangle. CSS px / seconds. */
export const SNOW_LIMITS = { flakes: 90, dust: 84, ledges: 36, cardDepth: 7, navbarDepth: 11, cloudyDepth: 5, cloudyLoad: 6, shakeCooldown: 20 } as const;
export type SnowLedge = {
  x: number; y: number; width: number; bend: number; cloudy: boolean; navbar?: boolean;
  contour?: number[]; heights: number[]; load: number; lastShake: number; shedBudget: number;
};
export type SnowFlake = { x: number; y: number; radius: number; speed: number; phase: number; alpha: number; depth?: number };
export type SnowDust = { x: number; y: number; vx: number; vy: number; life: number; radius: number };
export function createSnowLedge(x: number, y: number, width: number, cloudy = false, bend = 0): SnowLedge {
  return { x, y, width, bend, cloudy, heights: Array(cloudy ? 33 : Math.max(4, Math.min(96, Math.ceil(width / 10) + 1))).fill(0), load: 0, lastShake: -Infinity, shedBudget: 0 };
}
export function snowEdgeY(ledge: SnowLedge, fraction: number) {
  if (ledge.contour?.length) {
    const index = Math.max(0, Math.min(1, fraction)) * (ledge.contour.length - 1), left = Math.floor(index);
    return ledge.y + ledge.contour[left] * (1 - (index - left)) + ledge.contour[Math.min(left + 1, ledge.contour.length - 1)] * (index - left);
  }
  return ledge.y + ledge.bend * (2 * fraction - 1) ** 2;
}
export function seedNavbarSnow(ledge: SnowLedge) {
  ledge.navbar = true;
  for (let i = 0; i < ledge.heights.length; i++) {
    const u = i / (ledge.heights.length - 1), fade = Math.min(1, u * 13, (1 - u) * 13);
    ledge.heights[i] = fade * (2.6 + 2.4 * Math.sin(u * Math.PI * 7 + .8) ** 2 + 2.8 * Math.sin(u * Math.PI * 13 + 2) ** 4);
  }
}
export function depositSnow(ledge: SnowLedge, x: number, time: number, weight = 1, release?: (ledge: SnowLedge) => void): boolean {
  const fraction = Math.max(0, Math.min(1, (x - ledge.x) / ledge.width)), center = fraction * (ledge.heights.length - 1);
  const limit = ledge.cloudy ? SNOW_LIMITS.cloudyDepth : ledge.navbar ? SNOW_LIMITS.navbarDepth : SNOW_LIMITS.cardDepth;
  for (let i = Math.max(0, Math.floor(center - 3)); i <= Math.min(ledge.heights.length - 1, center + 3); i++) {
    const edgeFade = Math.min(1, i / 1.8, (ledge.heights.length - 1 - i) / 1.8);
    ledge.heights[i] = Math.min(limit, ledge.heights[i] + .4 * weight * Math.exp(-Math.pow((i - center) / 1.7, 2)) * edgeFade);
  }
  if (ledge.cloudy) ledge.load += weight;
  if (!ledge.cloudy || ledge.load < SNOW_LIMITS.cloudyLoad || time - ledge.lastShake < SNOW_LIMITS.shakeCooldown) return false;
  release?.(ledge);
  ledge.heights.fill(0); ledge.load = 0; ledge.lastShake = time;
  return true;
}
export class ChristmasSnow {
  flakes: SnowFlake[] = [];
  dust: SnowDust[] = [];
  time = 0;
  private budget = 0;
  constructor(public width: number, public height: number, private random = Math.random) {}

  /** Remove actual accumulated mass and emit downward-moving grains. */
  releaseSnow(ledge: SnowLedge, fraction = 1, velocity = { x: 0, y: 0 }, shake = false) {
    const before = ledge.heights.reduce((sum, value) => sum + value, 0);
    if (before < .08) return;
    const removed: Array<{ x: number; y: number; amount: number }> = [];
    for (let i = 0; i < ledge.heights.length; i++) {
      const u = i / (ledge.heights.length - 1);
      const trailing = velocity.x > 0 ? 1 - u : u;
      const amount = ledge.heights[i] * Math.min(1, fraction * (fraction === 1 ? 1 : .5 + trailing));
      if (amount > .001) removed.push({ x: ledge.x + u * ledge.width, y: snowEdgeY(ledge, u) - ledge.heights[i], amount });
      ledge.heights[i] -= amount;
    }
    const total = removed.reduce((sum, point) => sum + point.amount, 0);
    ledge.load *= Math.max(0, 1 - total / before);
    ledge.shedBudget += total;
    const count = fraction === 1 ? Math.min(24, Math.max(6, Math.ceil(total * .8))) : Math.min(3, Math.floor(ledge.shedBudget / .22));
    if (!count || !removed.length) return;
    ledge.shedBudget = fraction === 1 ? 0 : Math.max(0, ledge.shedBudget - count * .22);
    for (let i = 0; i < count && this.dust.length < SNOW_LIMITS.dust; i++) {
      const point = removed[Math.floor(this.random() * removed.length)];
      this.dust.push({ x: point.x, y: point.y, vx: velocity.x * .18 + (this.random() - .5) * (shake ? 90 : 18), vy: Math.max(-12, velocity.y * .15) + (shake ? -10 + this.random() * 20 : 9 + this.random() * 12), life: 7, radius: .8 + this.random() * 1.8 });
    }
  }

  /** Called with measured movement, without treating scrolling as a Cloudy flight. */
  moveCloud(ledge: SnowLedge, dx: number, dy: number, angle: number, seconds: number) {
    if (!ledge.cloudy || seconds <= 0 || seconds > .1) return;
    const velocity = { x: Math.max(-900, Math.min(900, dx / seconds)), y: Math.max(-900, Math.min(900, dy / seconds)) };
    if (Math.abs(angle) > 32 || Math.hypot(dx, dy) > 100) this.releaseSnow(ledge, 1, velocity);
    else if (Math.hypot(velocity.x, velocity.y) > 35) this.releaseSnow(ledge, 1 - Math.exp(-Math.hypot(velocity.x, velocity.y) * .004 * seconds), velocity);
  }

  private collision(x: number, previousY: number, y: number, radius: number, ledges: SnowLedge[], depth: number, loose = false) {
    return ledges.find(ledge => {
      if (loose && ledge.cloudy || ledge.navbar && depth > .3 || x <= ledge.x || x >= ledge.x + ledge.width) return false;
      const u = (x - ledge.x) / ledge.width, index = Math.round(u * (ledge.heights.length - 1));
      const edge = snowEdgeY(ledge, u) - ledge.heights[index];
      return previousY + radius <= edge && y + radius >= edge;
    });
  }
  step(seconds: number, ledges: SnowLedge[], fallSpeed = 1): SnowLedge[] {
    const dt = Math.max(0, Math.min(.08, seconds)); this.time += dt;
    const shakes: SnowLedge[] = [];
    this.budget = Math.min(1, this.budget + dt * Math.max(1.3, Math.min(3.5, this.width / 430)));
    if (this.budget >= 1 && this.flakes.length < SNOW_LIMITS.flakes) {
      this.budget -= 1;
      this.flakes.push({ x: this.random() * this.width, y: -9, radius: .75 + this.random() * 1.8, speed: 30 + this.random() * 25, phase: this.random() * Math.PI * 2, alpha: .28 + this.random() * .4, depth: this.random() });
    }
    this.flakes = this.flakes.filter(flake => {
      const previous = flake.y; flake.y += flake.speed * fallSpeed * dt; flake.x += Math.sin(this.time * .38 + flake.phase) * 8 * dt;
      const ledge = this.collision(flake.x, previous, flake.y, flake.radius, ledges, flake.depth ?? .7);
      if (ledge) {
        if (depositSnow(ledge, flake.x, this.time, 1, surface => this.releaseSnow(surface, 1, { x: 0, y: 0 }, true))) shakes.push(ledge);
        return false;
      }
      return flake.y < this.height + 12 && flake.x > -30 && flake.x < this.width + 30;
    });
    this.dust = this.dust.filter(particle => {
      const previous = particle.y;
      particle.life -= dt; particle.x += particle.vx * dt; particle.y += particle.vy * dt; particle.vy += dt * 150;
      const landing = this.collision(particle.x, previous, particle.y, particle.radius, ledges, .8, true);
      if (landing) { depositSnow(landing, particle.x, this.time, .25); return false; }
      return particle.life > 0 && particle.y < this.height + 16;
    });
    return shakes;
  }
}
