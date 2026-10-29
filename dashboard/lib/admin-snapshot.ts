/** Independent resources: an unavailable optional tool must not hide totals. */
export async function readAdminSnapshot<S, O, C, G>(sources: {
  stats: () => Promise<S>; overview: () => Promise<O>;
  config: () => Promise<C>; guilds: () => Promise<G>;
}, ready: { stats?: (value: S) => void; overview?: (value: O) => void;
  config?: (value: C) => void; guilds?: (value: G) => void } = {}) {
  async function settle<T>(load: () => Promise<T>, publish?: (value: T) => void): Promise<PromiseSettledResult<T>> {
    try {
      const value = await load();
      publish?.(value);
      return { status: "fulfilled", value };
    } catch (reason) { return { status: "rejected", reason }; }
  }
  const [stats, overview, config, guilds] = await Promise.all([
    settle(sources.stats, ready.stats), settle(sources.overview, ready.overview),
    settle(sources.config, ready.config), settle(sources.guilds, ready.guilds),
  ]);
  return { stats, overview, config, guilds };
}
