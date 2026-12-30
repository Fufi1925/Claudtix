/** Discord returns a hash, the bot a complete address. */
export function guildIconUrl(guild: { id: string; icon: string | null }): string | null {
  if (!guild.icon) return null;
  return /^https?:\/\//i.test(guild.icon)
    ? guild.icon
    : `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`;
}
