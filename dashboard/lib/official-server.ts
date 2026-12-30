/** Offizieller CloudTIX Support-Server. Muss mit bot/utils/official_server.py übereinstimmen. */
export const OFFICIAL_SUPPORT_GUILD_ID = "1530378233579704370";

export const isOfficialSupportGuild = (guildId: string | null | undefined) =>
  guildId === OFFICIAL_SUPPORT_GUILD_ID;
