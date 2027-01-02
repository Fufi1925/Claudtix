/**
 * Ready-made announcements for the compose tab.
 *
 * These are changelog posts for the bot's own community server. They
 * only show up there: `guildId` is checked against each entry's
 * `guilds` list, so every other server sees the compose tab exactly as
 * it was, with no templates section at all. A server owner who is not
 * us has no use for "the bot got a database" and should not have to
 * scroll past it.
 *
 * To add the next one, put a new object at the top of ANNOUNCEMENTS.
 * Newest first — the list is rendered in order.
 */

/** The bot's own community server. */
export const BOT_GUILD_ID = "1530378233579704370";

export interface AnnouncementBlock {
  type: "text" | "divider" | "image" | "buttons";
  text?: string;
  url?: string;
  invisible?: boolean;
  buttons?: { label: string; url: string; emoji?: string }[];
}

export interface Announcement {
  /** Stable id, used as the React key. */
  id: string;
  /** What the button in the dashboard says. */
  label: string;
  /** One line under the button, so you know which one you are picking. */
  summary: string;
  /** Which servers may see it. */
  guilds: string[];
  /** Also available on the configured second support server. */
  channelLog?: boolean;
  /** Date shown on the button, as it should read to a human. */
  date: string;
  /** The accent colour down the left edge of the message. */
  accent: string;
  blocks: AnnouncementBlock[];
}

export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: "settings-and-bot-design-rebuilt",
    label: "Channel Log · Settings and bot design rebuilt",
    summary: "Every setting now works, and the bot can wear Discord’s own fonts.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "02.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} Settings and bot design, rebuilt" },
      { type: "text", text: "{{emoji:mono_bot_settings}} **Settings that do what they say**\nMessage colour, short messages, the moderation log, punishments after several warnings, the DJ role and the queue limit now really act in Discord. Slash commands follow the same rules as text commands. Switches without an effect are gone." },
      { type: "text", text: "{{emoji:mono_message_edit}} **See it before you save it**\nThe settings page plays a short talk in Discord that follows every change. Each setting has its own way back to the default." },
      { type: "text", text: "{{emoji:mono_role_check}} **Discord’s own fonts for your bot**\nTwelve fonts and seven effects, directly from Discord and only on your server. A style counts as applied once Discord confirms it. Names made of special characters stay until you choose a real font. Bot design needs server Premium and the server owner." },
      { type: "text", text: "{{emoji:mono_yes}} **A short start**\nBoth pages begin with three optional steps. Servers that are already set up go straight to the overview. A connected AI can change both as well." },
    ],
  },
  {
    id: "antinuke-automod-rebuilt",
    label: "Channel Log · Anti-Nuke, AutoMod and banners",
    summary: "Both protections rebuilt: guided setup, fewer false alarms, and the banner can be turned off everywhere.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "02.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:mono_shield_check}} Anti-Nuke and AutoMod, rebuilt" },
      { type: "text", text: "{{emoji:mono_anti_nuke}} **Anti-Nuke stops first, then repairs**\nDuring a long attack it no longer pauses. The person is stopped, then channels, roles and permissions come back. One attack is one report. Choose a level, or set a limit for each of the 14 areas." },
      { type: "text", text: "{{emoji:mono_role_lock}} **Safe from its own administrators**\nEverybody with access can make the protection stronger. Only the server owner and trusted people can weaken it, in the dashboard, by command and through connected AIs." },
      { type: "text", text: "{{emoji:mono_automod}} **AutoMod with your own word rules**\nEdited messages are checked too, repeated messages are recognised across channels, and your own invites stay allowed. Several violations in a row lead to one action and one log entry." },
      { type: "text", text: "{{emoji:mono_image}} **One banner setting for every module**\nEvery server can turn the CloudTIX banner off. Servers with Premium can use their own picture. Existing settings were kept." },
    ],
  },
  {
    id: "server-setup-rebuilt",
    label: "Channel Log · Server setup rebuilt",
    summary: "A new language question and a guided setup with six short steps.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "02.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} Setting up a server, rebuilt" },
      { type: "text", text: "{{emoji:mono_message_edit}} **One question first**\nThe first time somebody opens a server without a language, Cloudy holds up two flags: German or English. The choice applies to the dashboard and to everything the bot writes itself. It is asked once per server, and only to people who may change it." },
      { type: "text", text: "{{emoji:mono_yes}} **Six short steps**\nLanguage, welcome channel, starter role, protection, log and a ticket button. Only the language is required. Skip whatever you do not need." },
      { type: "text", text: "{{emoji:mono_role_check}} **Stop and continue**\nYour progress is stored for the server. Come back later and carry on at the same step. Modules that are already set up count as done." },
      { type: "text", text: "{{emoji:mono_bot_settings}} **Language and prefix in one place**\nBoth stay on the **Setup** page. A connected AI can read and change them as well." },
    ],
  },
  {
    id: "server-stats-rebuilt",
    label: "Channel Log · Server statistics rebuilt",
    summary: "A short setup, 3 free custom statistics and 13 with Premium.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "02.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:mono_statistics}} Server statistics, rebuilt" },
      { type: "text", text: "{{emoji:mono_yes}} **Ready in two steps**\nChoose your numbers and a place. CloudTIX creates the locked voice channels, also in a category of their own." },
      { type: "text", text: "{{emoji:mono_role_check}} **Your own statistics**\nCount members with a role, people in voice, new members of the last 24 hours, emojis or stickers. Every server gets 3 for free and 13 with Premium. If Premium ends, nothing is deleted. Extra statistics pause until there is room again." },
      { type: "text", text: "{{emoji:mono_message_edit}} **Your order, your format**\nSort your statistics and the Discord channels follow. Advanced settings cover the interval, number format, placeholders, existing channels and what happens when somebody deletes a channel." },
      { type: "text", text: "{{emoji:mono_shield_check}} **Clear about delays**\nDiscord allows two new names per channel in ten minutes. The page tells you when the next number appears and what to fix when a channel is blocked." },
      { type: "text", text: "{{emoji:mono_bot}} **Works with connected AIs**\nThe CloudTIX connection can read and change every setting. The same limits apply. Existing statistics were taken over." },
    ],
  },
  {
    id: "auto-and-reaction-roles-rebuilt",
    label: "Channel Log · Auto roles and reaction roles",
    summary: "Two modules rebuilt: guided setup, buttons and menus, a preview you can try.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "02.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:mono_role_check}} Auto roles and reaction roles, rebuilt" },
      { type: "text", text: "{{emoji:mono_bell}} **Auto roles in two questions**\nChoose up to three roles for new members and three for new bots, and switch each group on its own. The page names roles the bot cannot give. Longer lists from before keep working and can be shortened." },
      { type: "text", text: "{{emoji:mono_bot_settings}} **More control when you want it**\nGive roles after a delay or once someone accepted the rules, skip young accounts and single users, and log what happened. Waiting members are not lost when the bot restarts." },
      { type: "text", text: "{{emoji:mono_message_edit}} **Panels with buttons, menus or reactions**\nBuild a panel in three steps and try it in the preview before you send it. Edit it later without a new message. Pick an existing message from a list instead of copying its ID." },
      { type: "text", text: "{{emoji:mono_info}} **Clear rules for every panel**\nAllow one role or several, set a maximum, require or exclude roles, and decide whether members can give a role back. Existing reaction roles and menus were taken over. Connected AIs can manage both modules." },
    ],
  },
  {
    id: "vanity-and-notifications-rebuilt",
    label: "Channel Log · Vanity roles and notifications",
    summary: "Quiet vanity roles, YouTube, Twitch and TikTok in one place. Voice channel roles are gone.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "02.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:mono_bell}} Vanity roles and notifications, rebuilt" },
      { type: "text", text: "{{emoji:mono_role_check}} **Vanity roles stay calm**\nGoing offline no longer removes a role. Restarts and reconnects send no extra logs, and roles your team gave by hand are never touched. The new page shows right away which status counts." },
      { type: "text", text: "{{emoji:mono_stream}} **More than YouTube**\nFollow up to 10 creators. YouTube covers videos, Shorts, live streams, announcements and premieres. Twitch covers start, end, title changes, videos and clips. TikTok covers videos once the creator agrees. The page shows openly what is not available." },
      { type: "text", text: "{{emoji:mono_message_edit}} **Your wording**\nSet texts, colours, pictures, buttons, filters and channels per event with a live preview. Messages are sent once, also after a restart. Existing YouTube channels were taken over." },
      { type: "text", text: "{{emoji:mono_bot_settings}} **Works with connected AIs**\nThe CloudTIX connection can read and change both modules. Changes follow your approval settings." },
      { type: "text", text: "{{emoji:mono_info}} **Removed: voice channel roles**\nThe module that gave a role while someone sat in a voice channel is gone. Join to Create and all other voice features stay as they are." },
    ],
  },
  {
    id: "design-owner-larger-images",
    label: "Channel Log · Design uploads",
    summary: "The CloudTIX owner can select larger images for the server bot profile.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:mono_bot}} Larger design uploads" },
      { type: "text", text: "The CloudTIX owner can now select a PNG, JPEG, GIF or WebP of up to 50 MB for the bot's server logo or banner. Other accounts keep the 8 MB limit. Discord may still reject an image when applying the profile." },
    ],
  },
  {
    id: "custom-bot-rebuilt",
    label: "Channel Log · Custom bots rebuilt",
    summary: "Your own bot runs the server. A new setup checks everything before it switches.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:mono_bot}} Your server, your bot" },
      { type: "text", text: "{{emoji:mono_yes}} **One bot per task**\nWith a custom bot, your bot runs commands, modules, panels and dashboard actions under its own name. CloudTIX stays for music and for the role members get after verification. Nothing runs twice." },
      { type: "text", text: "{{emoji:mono_shield_check}} **A setup that checks first**\nPaste the token once, confirm your bot and let CloudTIX check intents, permissions and role order. Missing points are named one by one. The switch happens only when your bot is fully loaded." },
      { type: "text", text: "{{emoji:mono_message_edit}} **Panels move along**\nPanels and open tickets are sent again by the new bot, and their buttons keep working. If something fails, CloudTIX takes over again." },
      { type: "text", text: "{{emoji:mono_info}} **In control**\nChange the token, check the connection or turn the bot off on the **Custom Bot** page. The CloudTIX team enables servers individually." },
    ],
  },
  {
    id: "booster-invite-log-rebuilt",
    label: "Channel Log · Boosts and invite log",
    summary: "Two rebuilt pages, real boost messages and your own banner.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} Booster and Invite Log, rebuilt" },
      { type: "text", text: "{{emoji:member}} **Every boost gets a thank you**\nCloudTIX now announces each server boost once, hands out your reward roles and can take them back when a boost ends. The page shows current boosters and the latest activity." },
      { type: "text", text: "{{emoji:check}} **Know who invited whom**\nThe invite log recognises single-use invites and the server URL, counts people who leave or return correctly, and never guesses. Statistics and the latest joins are on the page." },
      { type: "text", text: "{{emoji:settings}} **Your message, your banner**\nEdit the text with a live Discord preview. Choose the CloudTIX banner, upload your own picture or send no banner. **Advanced settings** holds title, colour, pictures, mentions and more." },
      { type: "text", text: "{{emoji:cloud}} **Works with connected AIs**\nThe CloudTIX connection can read statistics and change both modules. Changes follow your approval settings." },
    ],
  },
  {
    id: "honeypot-rebuilt",
    label: "Channel Log · Honeypot rebuilt",
    summary: "A new honeypot page, more actions and public statistics. Night Mode is gone.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:mono_anti_bot}} Honeypot, rebuilt from the ground up" },
      { type: "text", text: "{{emoji:mono_yes}} **Ready in one click.** The dashboard creates the channel, sends the warning and tells you what is missing.\n{{emoji:mono_blocked}} **Five actions.** Observe only, timeout, kick, softban or ban.\n{{emoji:mono_shield_check}} **Safer for your people.** Your team is exempt by default, and you can add roles and single members. Channels people talk in need a confirmation.\n{{emoji:mono_message_edit}} **Your own warning.** Write a title and text with a live preview. The new default speaks German or English." },
      { type: "text", text: "{{emoji:mono_statistics}} **See what happened.** Every incident of the last 30 days with its result, and [public statistics](https://cloudtix.vercel.app/honeypot/stats) for all servers together.\n{{emoji:mono_bot}} **Connected AIs** can set up, check and change the honeypot too." },
      { type: "text", text: "{{emoji:mono_remove}} **Night Mode was removed.** Channels it had closed are opened again, and roles get their administrator permission back." },
    ],
  },
  {
    id: "bot-activity-disabled",
    label: "Channel Log · Bot activity removed",
    summary: "CloudTIX no longer displays a rotating activity in its Discord profile.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} A cleaner CloudTIX profile" },
      { type: "text", text: "CloudTIX no longer displays rotating playing, listening or watching activities in its Discord profile. Its online status stays visible." },
    ],
  },
  {
    id: "bio-emojis",
    label: "Channel Log · Four new emojis",
    summary: "Rocket, shield, globe and link in colour.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:mono_rocket}} Four new emojis" },
      { type: "text", text: "{{emoji:mono_rocket}} Rocket\n{{emoji:mono_shield_check}} Shield with check\n{{emoji:mono_globe}} Globe\n{{emoji:mono_link_blue}} Blue link" },
      { type: "text", text: "Pick them in the dashboard's emoji menu under **Objects**. They also appear in the CloudTIX bio." },
    ],
  },
  {
    id: "jail-rebuilt",
    label: "Channel Log · Jail rebuilt",
    summary: "A new jail page, and every role comes back on release.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:moderator}} Jail, rebuilt from the ground up" },
      { type: "text", text: "{{emoji:check}} **Roles really come back**\nCloudTIX saves every role first and keeps the copy until Discord confirms that the member has them again. This also works when the time runs out or someone removes the jail role in Discord." },
      { type: "text", text: "{{emoji:moderator}} **No way around it**\nLeaving and rejoining does not end the jail. New channels are locked right away, and boosters no longer see channels opened by their booster role." },
      { type: "text", text: "{{emoji:cloud}} **New page under the sky**\nOpen **Jail** in the dashboard to set everything up with one click, jail members with a time and reason, release them, and look back at past entries. **Readiness** shows what is still missing." },
      { type: "text", text: "{{emoji:settings}} **Commands**\n`jail @member 2h reason`, `unjail @member` and `jailhistory @member`. Combine times such as `1d12h`. Your chosen moderator role can use them too." },
    ],
  },
  {
    id: "bot-bio-refresh",
    label: "Channel Log · New bot bio",
    summary: "CloudTIX has a tidier profile bio with new emojis.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} A fresh bio for CloudTIX" },
      { type: "text", text: "Open the CloudTIX profile in Discord to see it. It now uses the same emojis as the bot's messages." },
      { type: "text", text: "The bio now shows how long CloudTIX has been around, and our partner has a section of its own below the website link." },
    ],
  },
  {
    id: "emergency-module-removed",
    label: "Channel Log · Emergency removed",
    summary: "The Emergency module and its commands are gone.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:security}} Emergency module removed" },
      { type: "text", text: "The **Emergency** page has left the dashboard. The commands `emergency`, `emergencysituation` and `emergencyrestore` no longer exist, and they are gone from the help menu and the guides." },
      { type: "text", text: "Anti-Nuke, AutoMod, Jail and Night Mode stay as they are. You can still lock all text channels at once under **Server Tools**." },
    ],
  },
  {
    id: "cloudy-known-outfits",
    label: "Channel Log · Saved outfit names",
    summary: "Cloudy recognises outfits already in your wardrobe.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} Find a familiar outfit" },
      { type: "text", text: "Try a look or enter a code at https://cloudtix.vercel.app/dashboard/cloudy. If the outfit is already yours, its name appears below Cloudy. Change a piece to save a new look, or rename it under **My outfits**." },
      { type: "text", text: "The code field stays light in light mode. In dark mode, the cloud beneath Cloudy picks up the silver light of the sky." },
    ],
  },
  {
    id: "cloudy-photo-portals",
    label: "Channel Log · Cloudy’s sky",
    summary: "Cloudy’s wardrobe has a new night sky and three cloud windows.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} A window into the clouds" },
      { type: "text", text: "Open https://cloudtix.vercel.app/dashboard/cloudy to see three different views of the sky. In dark mode, silver edges catch the light on clouds photographed by NOAA." },
    ],
  },
  {
    id: "cloudy-wardrobe-slides",
    label: "Channel Log · Cloudy’s outfit transitions",
    summary: "Preview a random look and browse your saved outfits.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} Try a new look for Cloudy" },
      { type: "text", text: "Choose **Random look** in https://cloudtix.vercel.app/dashboard/cloudy. The actions slide into view. Discard the preview to slide them back, or save the outfit for later." },
      { type: "text", text: "Open **My outfits** and select a look. Its details slide in from the right. **Back** brings the list back from the left. Pause motion for instant changes." },
    ],
  },
  {
    id: "cloudy-wardrobe-skies",
    label: "Channel Log · Cloudy’s new skies",
    summary: "See two real cloudscapes and step through the new wardrobe portals.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} A new sky for Cloudy" },
      { type: "text", text: "Open https://cloudtix.vercel.app/dashboard/cloudy and switch between light and dark mode. See daytime clouds near Albury or the evening sky south of Atlanta. Tap the info button beside your look for photo credits." },
      { type: "text", text: "{{emoji:cloud}} Cloudy now floats on a cloud. Choose **Head**, **Body** or **Extras** to part the clouds and move into the fitting room. On your phone you can swipe between portals." },
      { type: "text", text: "Choose **Reduced** in Cloudy’s animation settings to keep facial expressions and skip camera movement. Choose **Off** to keep everything still." },
      { type: "text", text: "{{emoji:check}} Review your look in the new bar below Cloudy. Choose **Wear it** to apply a change or **Save outfit** to keep a copy." },
    ],
  },
  {
    id: "2027-01-dashboard-sky",
    label: "Channel Log · Dashboard under the sky",
    summary: "New server pages with a night sky, a shorter sidebar, and quicker settings.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "01.01.2027",
    accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} Your dashboard, now under the sky\nEvery server page has a new look: night clouds in dark mode, a blue sky in light mode, and calm cards on top." },
      { type: "divider" },
      { type: "text", text: "{{emoji:check}} **Shorter sidebar**\nFour areas show the pages you use most, including whether a module is on. Everything else is one click away under **More**. Press `/` to search." },
      { type: "text", text: "{{emoji:moderator}} **AutoMod and settings**\nSet the limit and the action right on each rule. Server settings now use two columns, so you scroll less." },
      { type: "text", text: "{{emoji:ticket}} **Tickets**\nOpen one section at a time and see your panel the way members see it in Discord while you edit." },
      { type: "text", text: "{{emoji:profile}} **Overview**\nSee open tickets, member growth, activity by type, and your busiest weekday at a glance." },
    ],
  },
  {
    id: "languages-reviewed",
    label: "Channel Log · Clearer English and German",
    summary: "Reviewed wording for the bot, dashboard and slash commands.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "01.01.2027", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:new}} Clearer English and German" },
      { type: "text", text: "{{emoji:check}} Messages, logs, tickets and moderation notices now use natural wording. Logs read like “Member left the server” and “The role was removed from the member”." },
      { type: "text", text: "{{emoji:cloud}} Type **/** in Discord: commands and their options now have descriptions in the language of your Discord app, English or German." },
      { type: "text", text: "{{emoji:settings}} Pick the server language in the dashboard settings. It applies to everything CloudTIX writes on your server. Texts you wrote yourself stay as they are." },
    ],
  },
  {
    id: "motion-everywhere",
    label: "Channel Log · Animations everywhere",
    summary: "Animations now run on phones, tablets and computers alike.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "01.01.2027",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:new}} Animations on every device" },
      { type: "text", text: "{{emoji:check}} Every CloudTIX page now shows its full animations on phones, tablets and computers, even if your device asks for reduced motion. Prefer a calmer Cloudy? Open **Cloudy → Settings → Animations**." },
    ],
  },
  {
    id: "team-pages-2027",
    label: "Channel Log · Team and applications",
    summary: "Meet the team on its new page and apply one question at a time.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "01.01.2027",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:staff}} Two new pages for our team" },
      { type: "text", text: "{{emoji:profile}} **Team.** Pick a name to see what that person does and how to reach them. **And you?** lists every role that’s open right now." },
      { type: "text", text: "{{emoji:cloud}} **Join the team.** Each role has its own sky and shows all of its questions before you start. You answer them one at a time while Cloudy flies along with your progress. Your draft stays in your browser, and Back or a reload returns you to the same question." },
      { type: "text", text: "{{emoji:check}} Check everything before you submit, then follow your application on the same page. Withdrawing now asks you to confirm first." },
      { type: "buttons", buttons: [{ label: "Meet the team", url: "https://cloudtix.vercel.app/team" }, { label: "Join the team", url: "https://cloudtix.vercel.app/team/apply" }] },
    ],
  },
  {
    id: "cloudy-wardrobe-gallery",
    label: "Channel Log · Cloudy’s wardrobe",
    summary: "Try on a look, save it to your gallery and share an outfit code.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "31.12.2026", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} Cloudy’s new wardrobe" },
      { type: "text", text: "Open https://cloudtix.vercel.app/dashboard/cloudy and step through a cloud door. Tap a hat, outfit, colour or extra to see it on Cloudy. On your phone you can swipe between sections. Use the pause button to stop the camera and clouds." },
      { type: "text", text: "{{emoji:check}} Choose **Wear it** to change Cloudy’s look or **Save outfit** to keep a named copy. In **My outfits**, tap the heart to mark a favourite or open a look to edit or delete it." },
      { type: "text", text: "{{emoji:cloud}} Use **Share** to copy an outfit code. A friend can try it on under **My outfits → Enter code**. The code only contains the items you picked." },
    ],
  },
  {
    id:"homepage-glass-cloudy",label:"Channel Log · Meet Cloudy",
    summary:"Try Cloudy’s hats in the new sky and compare the previous homepage design.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"31.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:cloud}} Meet Cloudy"},
      {type:"text",text:"{{emoji:check}} Cloudy greets you above the clouds at https://cloudtix.vercel.app/homepage-glas. Use the arrows to try on a hat and the theme switch to see the sky by day or night."},
      {type:"text",text:"{{emoji:cloud}} You can still open the previous design at https://cloudtix.vercel.app/newhomepage.back"},
    ],
  },
  {
    id:"homepage-glass-clouds",label:"Channel Log · Night clouds and reading colours",
    summary:"A clearer night sky above the footer and quieter colours in both themes.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"31.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:cloud}} Night clouds on the homepage"},
      {type:"text",text:"{{emoji:check}} Open https://cloudtix.vercel.app/homepage-glas and select the moon to see the clouds above the footer. The middle sections now use neutral backgrounds and softer blue accents in both themes."},
    ],
  },
  {
    id:"homepage-glass-day-night",label:"Channel Log · Day and night on the homepage",
    summary:"Switch skies and explore the revised reading layout on mobile and desktop.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"31.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Day and night on CloudTIX"},
      {type:"text",text:"{{emoji:cloud}} Open https://cloudtix.vercel.app/homepage-glas and use the sun or moon to switch the sky, text and navigation. The lower sky fades into the website footer."},
      {type:"text",text:"{{emoji:check}} Follow the support steps, expand the command selection and look for Cloudy near the questions and the end of the page."},
    ],
  },
  {
    id:"homepage-glass-guides",label:"Channel Log · Homepage guides and commands",
    summary:"Explore support options, search commands and use the full website footer.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"31.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Explore CloudTIX on the homepage"},
      {type:"text",text:"{{emoji:cloud}} Open https://cloudtix.vercel.app/homepage-glas and try Cloudy’s hats. Choose Tickets or Waiting room for setup instructions, then explore moderation and team tools."},
      {type:"text",text:"{{emoji:check}} Search a selection of commands from the bot and copy them for Discord. The full footer brings back the status indicator, product links and support contacts."},
    ],
  },
  {
    id:"homepage-glass-preview",label:"Channel Log · Interactive homepage",
    summary:"Try the dashboard switches and handle a sample ticket.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"31.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Try the interactive homepage"},
      {type:"text",text:"{{emoji:cloud}} Open https://cloudtix.vercel.app/homepage-glas on desktop or mobile. Switch between day and night, tap Cloudy and try the dashboard switches."},
      {type:"text",text:"{{emoji:check}} Choose **Try a ticket** to claim a request, send a sample reply and close it. The demo leaves your Discord server untouched."},
    ],
  },
  {
    id:"homepage-sky-preview",label:"Channel Log · Homepage preview",
    summary:"Try the new homepage design in light and dark mode.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} A new homepage to try"},
      {type:"text",text:"{{emoji:cloud}} **Take a look.** Open https://cloudtix.vercel.app/neue-homepage and follow one day on a server, from the first ticket to a quiet night. The current homepage stays as it is."},
      {type:"text",text:"{{emoji:star}} **Light or dark.** The sun and moon switch at the top changes the whole sky. Your choice also applies to the dashboard."},
      {type:"text",text:"{{emoji:check}} **Say hi.** Tap any Cloudy on the page and he reacts."},
    ],
  },
  {
    id:"dashboard-language-theme",label:"Channel Log · Language and appearance",
    summary:"Change your dashboard language and appearance from the header or mobile menu.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Dashboard preferences"},
      {type:"text",text:"{{emoji:cloud}} **On desktop** find search, light and dark mode, and language together on the right. The header now follows your theme."},
      {type:"text",text:"{{emoji:check}} **On mobile** open the sidebar or your profile. Tap a flag under Language or choose Light or Dark under Appearance."},
    ],
  },
  {
    id:"dashboard-clean-icons",label:"Channel Log · Dashboard icons",
    summary:"A simpler dashboard header on phones and desktops.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Dashboard controls"},
      {type:"text",text:"{{emoji:cloud}} Your bell and avatar now appear without button frames. Open your profile for account details and preferences."},
      {type:"text",text:"{{emoji:check}} Use the menu to toggle the sidebar on desktop. Search sits in the middle on larger screens."},
    ],
  },
  {
    id:"dashboard-top-navigation",label:"Channel Log · Dashboard navigation",
    summary:"Find search, alerts, coins and your account in the same order across dashboards.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} One dashboard navigation bar"},
      {type:"text",text:"{{emoji:cloud}} **On your phone** tap the magnifying glass to search from your server list or a server dashboard. The bell, coins and your profile follow in the same order as in the admin dashboard."},
      {type:"text",text:"{{emoji:check}} **On desktop** use the wider search field between the page title and your account controls."},
    ],
  },
  {
    id:"cloudy-wardrobe-3d",label:"Channel Log · Cloudy's wardrobe",
    summary:"Dress Cloudy in a walk-in 3D wardrobe.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Cloudy has a walk-in wardrobe"},
      {type:"text",text:"{{emoji:cloud}} **Step inside.** Open **Cloudy's wardrobe** next to your servers. Cloudy floats in the middle of a 3D room and arrows lead to head, body and extras."},
      {type:"text",text:"{{emoji:star}} **Try things on.** 20 hats, 17 outfits, 8 colors and 4 extras, and every combination works. A click only tries an item on."},
      {type:"text",text:"{{emoji:check}} **Keep it.** Press **Wear it** and Cloudy keeps the look across the dashboard. **Random look** surprises you."},
    ],
  },
  {
    id:"server-list-sky",label:"Channel Log · New server list",
    summary:"The dashboard start page follows the time of day and shows more of your servers.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Your server list looks alive now"},
      {type:"text",text:"{{emoji:image}} **Real skies.** The banner greets you by name and shows a photograph for morning, day, evening or night. Cloudy has his own seat there and sleeps at night."},
      {type:"text",text:"{{emoji:star}} **Your favourite server up front.** Press the star on a server to see it first, with its member history from the last days and shortcuts to tickets and AutoMod."},
      {type:"text",text:"{{emoji:gift}} **Collect coins right there.** Your daily coins and your streak are on the page, no extra window needed."},
      {type:"text",text:"{{emoji:settings}} **Colorful cards.** Every server card takes its colors from the server banner or icon."},
    ],
  },
  {
    id:"moderation-dm-banners",label:"Channel Log · New moderation DM banners",
    summary:"Moderation messages arrive with new animated banners.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} New banners for moderation messages"},
      {type:"text",text:"{{emoji:image}} **Nine new animations.** Direct messages about bans, kicks, mutes, warnings and honeypot protection now show moving icon tiles and a short line that says what happened."},
      {type:"text",text:"{{emoji:security}} **One color per action.** Red for bans and honeypot, orange for kicks and warnings, blue for mutes and green when something was lifted or removed."},
      {type:"text",text:"{{emoji:settings}} **English and German.** The banner follows the language set for your direct messages."},
    ],
  },
  {
    id:"beta-ticket-ai-mention",label:"Channel Log · Ask CloudTIX in tickets",
    summary:"Team members can mention CloudTIX in a ticket and get an answer.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Stuck in a ticket? Ask CloudTIX"},
      {type:"text",text:"{{emoji:ticket}} **Mention and ask.** Write **@CloudTIX** and your question in a ticket on our support server, for example how to connect the bot to the dashboard. The beta ticket AI replies to that message."},
      {type:"text",text:"{{emoji:support}} **Works in claimed tickets.** Reply to a message with only **@CloudTIX** and it answers the quoted question."},
      {type:"text",text:"{{emoji:security}} **Quiet by default.** Anyone who did not open the ticket only gets an answer after mentioning CloudTIX."},
    ],
  },
  {
    id:"beta-ticket-ai",label:"Channel Log · Beta ticket AI",
    summary:"Our support server gets a new AI that knows CloudTIX and Discord.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Meet the beta ticket AI"},
      {type:"text",text:"{{emoji:ticket}} **Answers right away.** Open a ticket here, describe your problem and the AI replies with steps from the current CloudTIX documentation, in your language."},
      {type:"text",text:"{{emoji:image}} **Send a screenshot.** It reads error messages and settings in your pictures and can answer with real dashboard screenshots."},
      {type:"text",text:"{{emoji:support}} **People stay in charge.** Press **Call the team** at any time. The team gets a short summary, so you never have to explain everything twice."},
      {type:"text",text:"{{emoji:security}} **Private by design.** Technical details about your servers are only visible to our support team. The AI does not store your messages. The AI on your own server is unchanged."},
    ],
  },
  {
    id:"new-look-everywhere",label:"Channel Log · New look for every message",
    summary:"All bot messages, panels and DMs use the new emojis and Components V2.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"30.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} A new look, everywhere"},
      {type:"text",text:"{{emoji:star}} **New emojis in every message.** Commands, panels, answers, buttons and DMs now use one matching CloudTIX set with 362 designs, 62 of them brand new."},
      {type:"text",text:"{{emoji:check}} **One clean card style.** Every message uses Components V2 in calm CloudTIX grey. Direct messages come without a colour stripe."},
      {type:"text",text:"{{emoji:settings}} **Your panels update themselves.** Existing ticket, verification and other panels change step by step after the update. Buttons and open tickets keep working, there is nothing to resend."},
      {type:"text",text:"{{emoji:security}} Texts, emojis and colours you wrote yourself in **Custom message**, custom commands and sticky messages stay exactly as they are."},
    ],
  },
  {
    id:"server-stats-category",label:"Channel Log · Server stats in your own category",
    summary:"Choose an existing Discord category for your server stat channels.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"29.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:statistics}} Server stats go where you want"},
      {type:"text",text:"{{emoji:new}} **Pick your category.** Open **Server Stats** in the dashboard, choose an existing Discord category and save. New counters are created right there."},
      {type:"text",text:"{{emoji:check}} **Existing counters move too.** Their channel, text and emoji stay the same. You can still move them by hand in Discord at any time."},
      {type:"text",text:"{{emoji:settings}} **Your AI can do it too.** Ask your connected AI to turn counters on or off, change their text or put them into a category."},
      {type:"text",text:"{{emoji:security}} **Private stays private.** New counters inside a private category are only visible to members who can see that category."},
    ],
  },
  {
    id:"ai-designs-tickets",label:"Channel Log · AI builds full designs and better tickets",
    summary:"Connected AIs create complete Components V2 messages and keep tickets in one panel.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"29.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Your AI builds complete messages"},
      {type:"text",text:"{{emoji:check}} **Components V2 everywhere.** Your connected AI now designs posts, ticket panels, welcome, goodbye and sticky messages with text, galleries, sections, dividers, images and buttons."},
      {type:"text",text:"{{emoji:ticket}} **One panel, many topics.** New topics become ticket types in your existing panel and share one Discord category. Before, every topic got its own panel and category."},
      {type:"text",text:"{{emoji:settings}} **Clean up with one sentence.** Ask your AI to merge your ticket panels. Open tickets, team roles and forms stay as they are."},
      {type:"text",text:"Want the old look back? Open the module in the dashboard and select **Use classic design**."},
      {type:"buttons",buttons:[{label:"Connect your AI",url:"https://cloudtix.vercel.app/konto#ki-verbinden"}]},
    ],
  },
  {
    id:"faster-sign-in",label:"Channel Log · Faster sign-in and pages",
    summary:"Sign-in, dashboard and public pages open without long waits.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"29.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Faster sign-in and pages"},
      {type:"text",text:"{{emoji:check}} **Continue with Discord** now opens Discord right away. The login page prepares everything while you read."},
      {type:"text",text:"{{emoji:check}} The dashboard, your account and the team page appear at once. Your servers and numbers follow as soon as the bot answers."},
      {type:"text",text:"{{emoji:settings}} Your data stays protected. Every setting and every change still passes the full account and server check."},
      {type:"buttons",buttons:[{label:"Open dashboard",url:"https://cloudtix.vercel.app/dashboard/guilds"}]},
    ],
  },
  {
    id:"boost-withdrawal",label:"Channel Log · Withdraw from Boost Premium",
    summary:"A clear way to withdraw from Boost Premium, with an instant acknowledgement.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Withdraw from Boost Premium online"},
      {type:"text",text:"{{emoji:check}} **Withdraw from contract** is now in the footer of every page and next to your redemption. Check your contract and name, then select **Confirm withdrawal**."},
      {type:"text",text:"{{emoji:settings}} You get an acknowledgement with your declaration, the date and the time. Save it right away. We also send it as a Discord message."},
      {type:"text",text:"Withdrawing ends the Premium from that redemption. Your boost at Discord continues until you end it there."},
      {type:"buttons",buttons:[{label:"Open withdrawal page",url:"https://cloudtix.vercel.app/dashboard/premium/widerruf"}]},
    ],
  },
  {
    id:"legal-rebuild",label:"Channel Log · New legal pages",
    summary:"Rewritten legal pages with search, a cookie list and Cloudy.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Legal pages you can actually read"},
      {type:"text",text:"{{emoji:check}} We rewrote the legal notice, privacy policy and Terms of Service. The privacy policy now says more clearly what CloudTIX stores, for how long and which services receive data."},
      {type:"text",text:"{{emoji:settings}} The new **cookie policy** lists every cookie and browser storage entry with its purpose and lifetime."},
      {type:"text",text:"{{emoji:search}} One search covers all documents. You can copy a link to any section, print each page and see which version applies. Phones have their own contents menu."},
      {type:"text",text:"{{emoji:star}} Cloudy greets you on every page. If your device is set to reduce motion, he stays still."},
      {type:"buttons",buttons:[{label:"Open legal overview",url:"https://cloudtix.vercel.app/legal"}]},
    ],
  },
  {
    id:"status-discord-panel",label:"Channel Log · Live status in Discord",
    summary:"A live status panel and notices when something is disrupted.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Live status in Discord"},
      {type:"text",text:"{{emoji:statistics}} Our status channel shows whether the bot server, website, API and Discord bot are running, with availability and response time."},
      {type:"text",text:"{{emoji:bell}} If something is disrupted for about two minutes, a notice says what is affected. A second one follows once it is over. Short restarts stay silent."},
      {type:"text",text:"{{emoji:security}} It runs on a separate host and keeps working if the bot goes down."},
      {type:"buttons",buttons:[{label:"Open the status page",url:"https://cloudtix.vercel.app/status"}]},
    ],
  },
  {
    id:"status-history-independent",label:"Channel Log · Status history is back",
    summary:"The status page records every service again, from a separate host.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:statistics}} Status history is back"},
      {type:"text",text:"{{emoji:check}} The bot server, website, API and Discord bot are now checked every minute. The status page shows each day and lists past disruptions."},
      {type:"text",text:"{{emoji:security}} The checks run on a separate host. They keep running if the website or the bot goes down."},
      {type:"text",text:"Recording starts on December 28, 2026. Earlier days have no measurements and stay marked that way."},
      {type:"buttons",buttons:[{label:"Open the status page",url:"https://cloudtix.vercel.app/status"}]},
    ],
  },
  {
    id:"link-preview-tiles",label:"Channel Log · New link previews",
    summary:"Animated previews when you share a CloudTIX page in Discord.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} A new look for shared links"},
      {type:"text",text:"{{emoji:star}} Share a CloudTIX page in Discord and the card now shows an animated preview. Each step has its own icon and color."},
      {type:"text",text:"{{emoji:check}} There are 21 designs, including the homepage, commands, docs, status, Premium, ideas, team and dashboard. Feature pages use the homepage design."},
      {type:"text",text:"{{emoji:statistics}} Every card has new text, new emojis and its own buttons. You only see numbers where they fit the page, such as open roles on the application page or the response time on the status page."},
      {type:"buttons",buttons:[{label:"Open the website",url:"https://cloudtix.vercel.app"}]},
    ],
  },
  {
    id:"status-page-rebuild",label:"Channel Log · A new status page",
    summary:"The status page is rebuilt, with its own layout for phones.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} A new status page"},
      {type:"text",text:"{{emoji:check}} The first line now says whether everything is running and names the affected service if it is not."},
      {type:"text",text:"{{emoji:settings}} On a computer you see every day of the last 7, 30 or 90 days next to each service. On your phone, tap a service to open its calendar. Drag the sheet down to close it."},
      {type:"text",text:"{{emoji:statistics}} Click a service to see its response time, the last check, what is tested and what an outage would mean for you. The Discord bot also shows its delay to Discord and its server count."},
      {type:"text",text:"{{emoji:search}} **Past disruptions** lists what was measured, with the day and the duration. If no measurements exist, the page says so."},
      {type:"buttons",buttons:[{label:"Open the status page",url:"https://cloudtix.vercel.app/status"}]},
    ],
  },
  {
    id:"cloudy-six-seven",label:"Channel Log · Cloudy does the 6-7",
    summary:"A hidden Cloudy extra for your keyboard, with its own sound.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} Cloudy knows 6-7"},
      {type:"text",text:"{{emoji:star}} On a computer, press **6** and then **7** within five seconds. Cloudy holds out both hands and does the 6-7 to a short sound."},
      {type:"text",text:"{{emoji:check}} Nothing happens while you type in a text field."},
      {type:"buttons",buttons:[{label:"Try it on the website",url:"https://cloudtix.vercel.app"}]},
    ],
  },
  {
    id:"mcp-picker-emoji-parity",label:"Channel Log · Dashboard emojis in MCP",
    summary:"Use the same verified emojis in your dashboard and connected assistant.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:settings}} Dashboard emojis in MCP"},
      {type:"text",text:"{{emoji:check}} Your connected assistant can now search the dashboard picker by name or category and use the 300 additional emoji designs in Components V2 text and link buttons."},
      {type:"text",text:"Existing neutral emoji keys still work. New designs become available automatically once Discord confirms their IDs."},
    ],
  },
  {
    id:"emoji-pack-search",label:"Channel Log · 300 new emojis and a better search",
    summary:"A new emoji pack, clear sections and a search that puts the best match first.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"28.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:new}} 300 new emojis"},
      {type:"text",text:"{{emoji:star}} The new pack covers members, moderation, tickets, roles, channels, voice, music and more. Most icons stay grey. Color marks what matters, such as warnings, bans or boosts."},
      {type:"text",text:"{{emoji:settings}} The emoji picker is sorted into sections. Use the bar on the left to jump straight to the one you need."},
      {type:"text",text:"{{emoji:search}} The search covers every section in English and German. Type **important** and the matching emoji is at the top. Click it or press Enter to add it to your text."},
      {type:"text",text:"{{emoji:check}} Emojis in your saved messages and panels stay as they are."},
      {type:"buttons",buttons:[{label:"Open the dashboard",url:"https://cloudtix.vercel.app/dashboard"}]},
    ],
  },
  {
    id:"ticket-reminders-categories",label:"Channel Log · Smarter ticket reminders",
    summary:"Reminders for the side that has to answer, and ticket categories through the AI connection.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:ticket}} Smarter ticket reminders"},
      {type:"text",text:"{{emoji:bell}} Automatic reminders now go to the side that has to answer. If a member is waiting, the team is reminded. If the team is waiting, the member is reminded."},
      {type:"text",text:"{{emoji:staff}} In a claimed ticket, only the responsible team member is mentioned."},
      {type:"text",text:"{{emoji:ai}} Connected AI assistants can now edit ticket categories, opening questions, images and reminder times. Categories with open tickets cannot be deleted this way."},
      {type:"buttons",buttons:[{label:"Read the guides",url:"https://cloudtix.vercel.app/docs"}]},
    ],
  },
  {
    id:"cloudy-random-look",label:"Channel Log · Random looks for Cloudy",
    summary:"Slimmer Cloudy, random looks, new extras and a sneeze you can hear.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:cloud}} Random looks for Cloudy"},
      {type:"text",text:"{{emoji:star}} Cloudy is slim again and keeps the new 3D look. The new default is sky blue with a little sprout."},
      {type:"text",text:"{{emoji:gift}} Choose **Random look** in the wardrobe and Cloudy gets a complete new outfit. Turn on **New look on every visit** for a surprise each time."},
      {type:"text",text:"{{emoji:check}} New extras: a moustache and a balloon. The sneeze trick now has a small sound."},
      {type:"text",text:"{{emoji:settings}} The winter design with its corner switch and snowfall is gone."},
      {type:"buttons",buttons:[{label:"Dress Cloudy",url:"https://cloudtix.vercel.app/konto"}]},
    ],
  },
  {
    id:"cloudy-redesign",label:"Channel Log · A brand-new Cloudy",
    summary:"New 3D look, new animations, wardrobe and chat for Cloudy.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:cloud}} A brand-new Cloudy"},
      {type:"text",text:"{{emoji:star}} Cloudy has been redrawn with soft 3D shading, little hands and a new way of flying. Cloudy leans into turns, stretches with speed and lands with a small bounce."},
      {type:"text",text:"{{emoji:party}} Open Cloudy and choose **Tricks** to see a backflip, loop flight, pirouette, bounce, dance, rainbow, stretch, sneeze or wave."},
      {type:"text",text:"{{emoji:gift}} The wardrobe now has eight cloud colours plus five new hats and five new outfits. Every hat and outfit was redrawn, so all of them can be combined."},
      {type:"text",text:"{{emoji:chat}} The chat is new too: suggestions for the page you are on, answers you can stop and copy, and a sheet you can resize on your phone. Answers come from an AI and can contain mistakes."},
      {type:"buttons",buttons:[{label:"Meet Cloudy",url:"https://cloudtix.vercel.app/konto"}]},
    ],
  },
  {
    id:"clearer-names",label:"Channel Log · Clearer names and texts",
    summary:"Clearer names and texts across the bot and the dashboard.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:settings}} Clearer names and texts"},
      {type:"text",text:"{{emoji:check}} The bot, the dashboard and all messages now use the name CloudTIX. Leftovers from older project names are gone."},
      {type:"text",text:"{{emoji:check}} Setup hints for custom bots and AI features now name the right place to look, so you can fix a missing setting faster."},
      {type:"text",text:"{{emoji:check}} Your settings, panels and saved messages stay exactly as they are."},
      {type:"buttons",buttons:[{label:"Read the guides",url:"https://cloudtix.vercel.app/docs"}]},
    ],
  },
  {
    id:"premium-access-command-options",label:"Channel Log · Premium access and command options",
    summary:"Stricter access checks for Premium and more reliable custom slash commands.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:settings}} Premium access and command options"},
      {type:"text",text:"{{emoji:check}} Your Premium status is only available to your own account. Managing Premium accounts, keys and codes requires the Premium permission without a server restriction."},
      {type:"text",text:"{{emoji:check}} Dashboard requests with an ambiguous address are rejected before any data is read or changed."},
      {type:"text",text:"{{emoji:check}} Custom slash commands accept option names such as `class`. A command that cannot be loaded no longer affects other commands or servers."},
    ],
  },
  {
    id:"faster-ai-connect",label:"Channel Log · Faster assistant setup",
    summary:"Enter your pairing code right after choosing a server.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:settings}} Faster assistant setup"},
      {type:"text",text:"{{emoji:check}} Choose a server under Account → Connect AI and enter your code right away. The connection check runs in the background."},
      {type:"text",text:"{{emoji:check}} Access checks run side by side, and the bot shares security rules between requests for up to three seconds."},
    ],
  },
  {
    id:"ai-support-server-owners",label:"Channel Log · Assistant access on the support server",
    summary:"CloudTIX owners can connect their assistant to the support server.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:settings}} Assistant access on the support server"},
      {type:"text",text:"{{emoji:check}} CloudTIX owners can select this server under Account → Connect AI. Nobody else can pair an assistant with it."},
      {type:"text",text:"{{emoji:check}} Owner access is checked again with every request."},
    ],
  },
  {
    id:"verification-artwork-access",label:"Channel Log · Verification artwork and channel access",
    summary:"Choose a custom verification banner and manage channel permissions by chat.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:settings}} Your verification panel"},
      {type:"text",text:"{{emoji:check}} Upload an image or animated GIF, paste an HTTPS link or restore the CloudTIX banner."},
      {type:"text",text:"{{emoji:check}} Ask your connected assistant to restrict writing for the default role in a channel or restore inherited permissions."},
    ],
  },
  {
    id:"ai-server-plans",label:"Channel Log · Server plans and role automation",
    summary:"Set up channels, manage role rules and restore saved settings.",
    guilds:[BOT_GUILD_ID],channelLog:true,date:"27.12.2026",accent:"#BDBDBD",
    blocks:[
      {type:"text",text:"# {{emoji:settings}} Server plans and role automation"},
      {type:"text",text:"{{emoji:check}} Ask your connected assistant to set up categories, channels, roles and modules together. Review permissions, schedule temporary roles and use activity rules."},
      {type:"text",text:"{{emoji:check}} Compare saved settings with your server, repair differences and review supported undo actions in your account."},
    ],
  },
  {
    id: "compact-security-dms",
    label: "Channel Log · Compact moderation and security DMs",
    summary: "The original moderation banners are back, with fewer text blocks in each DM.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "30.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Shorter moderation and security DMs" },
      { type: "text", text: "The original moderation banners are back. Find the server and action together at the top, followed by the reason, moderator and any time limit." },
      { type: "text", text: "{{emoji:check}} Honeypot notices group account recovery steps together. Nuke and admin role alerts are text-only again." },
    ],
  },
  {
    id: "moderation-security-dm-update",
    label: "Channel Log · Moderation and security DMs",
    summary: "Review moderation decisions and security alerts in German or English.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "30.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Moderation and security DMs" },
      { type: "text", text: "New animated banners and shorter messages explain bans, kicks, timeouts and warnings in German and English. Honeypot notices tell you when you can safely rejoin." },
      { type: "text", text: "{{emoji:check}} Server owners can see which account was banned during a nuke attack and whether CloudTIX removed a self-assigned admin role." },
    ],
  },
  {
    id: "mcp-logs-support",
    label: "Channel Log · MCP logging and support queue",
    summary: "Configure log destinations and your support queue through MCP.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "30.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Logging and support queue in MCP" },
      { type: "text", text: "Ask your connected assistant to route each log type to its own text channel. Choose the voice waiting room, notification channel and ping role for support." },
      { type: "text", text: "{{emoji:check}} Adjust announcement volume, import separate open and closed announcements from direct HTTPS links with Premium, or restore the defaults." },
    ],
  },
  {
    id: "cloudy-assistant",
    label: "Channel Log · Cloudy assistant",
    summary: "Cloudy leads you through the dashboard and handles settings for you.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "30.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Cloudy can do it for you" },
      { type: "text", text: "Tell Cloudy what you need in your own words, in German or English: “Take me to tickets”, “Turn it on”, “Go back” or “Switch to the Statistics tab”. He flies to the real menu entry, opens the page and reports what was saved." },
      { type: "text", text: "{{emoji:security}} Cloudy never has more rights than you. He asks before switching something off and before changes to protection, roles or members, and names the server." },
      { type: "text", text: "{{emoji:check}} Click, type or press Escape to take over at any time. In Cloudy’s settings choose **On his own**, **Always ask** or **Chat only**, and set animations to normal, reduced or off." },
    ],
  },
  {
    id: "support-sidebar-preview",
    label: "Channel Log · Support server navigation",
    summary: "Try the grouped sidebar on the official CloudTIX support server.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "30.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Support server sidebar preview" },
      { type: "text", text: "On the official CloudTIX support server, expand a category on desktop, browse two columns on tablets or tap All sections on your phone. Open a section to see its modules." },
      { type: "text", text: "{{emoji:check}} Search and favourites are still available. Transitions respect reduced motion. Other servers keep their existing navigation." },
    ],
  },
  {
    id: "cloudy-dashboard-chat",
    label: "Channel Log · Cloudy chat",
    summary: "Chat with Cloudy and ask about the current dashboard page.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "30.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Cloudy chat" },
      { type: "text", text: "Open Cloudy to send messages, revisit your conversation or clear your history. Ask “What can I do here?” on a dashboard page." },
      { type: "text", text: "{{emoji:check}} Cloudy now explains Claudex, absences, roleplay tools, partnerships, connected assistants and how to place Server Stats in an existing category." },
    ],
  },
  {
    id: "dashboard-direct-entry",
    label: "Channel Log · Dashboard and account",
    summary: "Open the server list directly and use account sections while other data loads.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "29.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:server}} Open your dashboard" },
      { type: "text", text: "The homepage prepares the server list for signed-in users. Signed-out visitors go straight to sign-in and return to the server list afterwards." },
      { type: "text", text: "{{emoji:settings}} Account navigation, profile and Premium load independently. Account and dashboard share Discord server requests. If the server list is unavailable, you can retry it." },
    ],
  },
  {
    id: "session-recovery-timeout",
    label: "Channel Log · Sign-in recovery",
    summary: "Retry a stalled sign-in or reconnect with Discord.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "29.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:security}} Sign-in recovery" },
      { type: "text", text: "If the connection drops during sign-in, CloudTIX checks for up to 18 seconds and stops repeated redirects. Choose **Try again** to keep your session or **Sign in with Discord** to reconnect." },
      { type: "text", text: "{{emoji:check}} Expired sessions and denied access now have separate messages." },
    ],
  },
  {
    id: "connector-giveaways",
    label: "Channel Log · Connector giveaways",
    summary: "Manage giveaways and review server changes across sessions.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "29.12.2026", accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:giveaway}} Giveaways in the connector" },
      { type: "text", text: "Preview a giveaway before posting. Publish with a join button, live count and automatic draw. List, inspect, edit, end, reroll or cancel it. Reuse the same request ID to prevent duplicate posts." },
      { type: "text", text: "{{emoji:settings}} Plans check channels and roles. Music settings remain readable after a channel disappears. Button and menu emoji IDs keep every digit." },
      { type: "text", text: "{{emoji:check}} Clients with private cookies can resume a session. Reconnect to see your server history and undo supported changes." },
    ],
  },
  {
    id: "2026-12-admin-rebuild",
    label: "Channel Log · Admin area",
    summary: "The team’s admin area, rebuilt from the ground up.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "28.12.2026",
    accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} The admin area, rebuilt" },
      { type: "text", text: "**For the CloudTIX team.** Every tab has a new layout, sorted into eight groups. Press Ctrl K anywhere to find a tab, a server or a Discord ID." },
      { type: "text", text: "{{emoji:security}} **Actions that can’t be undone** now ask first and name who or what they affect. Unsaved changes stay in place when you switch tabs." },
      { type: "text", text: "{{emoji:check}} **On a phone**, lists open their details as a sheet, and tables turn into readable blocks." },
    ],
  },
  {
    id: "2026-12-account-page",
    label: "Channel Log · Your account",
    summary: "A new account page for phone and desktop.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "27.12.2026",
    accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:profile}} Your account page, rebuilt" },
      { type: "text", text: "**On your phone**, the page opens with one list. Tap a section to open it, then go back to the same spot. **On desktop**, the list stays beside the section you’re reading." },
      { type: "text", text: "{{emoji:settings}} **Settings save as you change them.** If a change can’t be saved, your previous choice comes back and you’ll see why." },
      { type: "text", text: "{{emoji:statistics}} **Overview** now combines your level, activity and servers. Tap a day in the chart to see its messages and XP, or open the values as a table." },
      { type: "text", text: "{{emoji:security}} **Security and privacy** show recent sign-ins, stored data and your data copy. Deleting your account now takes one dialog, with 10 seconds to undo the request." },
    ],
  },
  {
    id: "2026-12-ai-roles",
    label: "Channel Log · Role management",
    summary: "Manage Discord roles with a connected assistant.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "27.12.2026", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Manage roles by chat" },
      { type: "text", text: "{{emoji:check}} Create, edit, assign or delete roles on the connected server. Set up an Unverified role for new members and remove it after verification." },
    ],
  },
  {
    id: "2026-12-ai-publish",
    label: "Channel Log · Publish dashboard panels",
    summary: "Publish verification and ticket panels by chat.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "27.12.2026", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Send your verification panel by chat" },
      { type: "text", text: "{{emoji:check}} Ask your assistant to publish the real verification button, a ticket panel or Counting rules. Name another channel to post a copy while keeping your main channel." },
    ],
  },
  {
    id: "2026-12-ai-server-workflow",
    label: "Channel Log · Support and events",
    summary: "Set up support, reuse a message and plan events by chat.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "27.12.2026", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Support and events by chat" },
      { type: "text", text: "{{emoji:check}} Create support panels, clone ticket forms with Premium, repair missing categories and draft events. Save server preferences, read recent bot examples and review interrupted dashboard steps." },
    ],
  },
  {
    id: "2026-12-ai-workflows",
    label: "Channel Log · AI workflows",
    summary: "Review settings, compare tickets and undo supported changes.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "27.12.2026", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Review your server by chat" },
      { type: "text", text: "{{emoji:check}} Explore channels and roles, compare ticket panels and diagnose common issues. Run up to eight dashboard steps. Check your session history to review results and undo supported changes." },
    ],
  },
  {
    id: "2026-12-ai-management",
    label: "Channel Log · Discord management",
    summary: "Manage channels and copy ticket panel settings by chat.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "26.12.2026", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Discord management by chat" },
      { type: "text", text: "{{emoji:check}} Review channel permissions, change individual overrides and manage channels by name. Dedicated tools also help with moderation and copying ticket panel text between channels." },
    ],
  },
  {
    id: "2026-12-ai-accents",
    label: "Channel Log · AI colors and emojis",
    summary: "Use CloudTIX bot emojis in colored cards.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "26.12.2026", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Customize announcements by chat" },
      { type: "text", text: "{{emoji:check}} Pick an accent color and use CloudTIX emojis in your Components V2 text and link buttons." },
    ],
  },
  {
    id: "2026-12-ai-components-v2",
    label: "Channel Log · AI Components V2",
    summary: "Send Components V2 messages through a connected assistant.",
    guilds: [BOT_GUILD_ID], channelLog: true, date: "26.12.2026", accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Components V2 for connected assistants" },
      { type: "text", text: "{{emoji:check}} Ask your assistant to send a message with text, images, dividers and link buttons. Review the content and destination using your connection settings." },
    ],
  },
  {
    id: "2026-12-ai-post",
    label: "Channel Log · AI announcements",
    summary: "Send messages with a custom image.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Post announcements by chat" },
      { type: "text", text: "{{emoji:check}} Choose a channel by name and ask your connected assistant to write a message. Add a public HTTPS image link or send text alone. Your approval settings still apply." },
    ],
  },
  {
    id: "2026-12-ai-dashboard",
    label: "Channel Log · Dashboard controls",
    summary: "Change individual settings with your connected assistant.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Manage dashboard settings by chat" },
      { type: "text", text: "Ask your connected assistant to configure Counting in a channel by name, check the next number or post a rules card without clearing the channel. Review the individual fields in your account before approving." },
      { type: "text", text: "{{emoji:check}} Check how many tickets are open, resend an existing panel or edit your welcome text while keeping the card design." },
    ],
  },
  {
    id: "2026-12-ai-sessions",
    label: "Channel Log · Assistant sessions",
    summary: "Review actions, see voice participants and check public support updates.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} More control over your assistant" },
      { type: "text", text: "New sessions start in **Always ask**. Review recent actions in your account, see voice participants, or choose a saved track by title. Member results include roles and join dates." },
      { type: "text", text: "{{emoji:check}} Ask Cloudy about public announcements, giveaways and the current bot connection. Private support channels are excluded." },
    ],
  },
  {
    id: "2026-12-ai-names",
    label: "Channel Log · Discord by name",
    summary: "Use names to ask your connected assistant about your server.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Ask about your server by name" },
      { type: "text", text: "Check member counts, look up styled role names and see who last posted in a readable text channel. The server owner and members of an Owner role are shown separately." },
      { type: "text", text: "{{emoji:check}} Your connected assistant can also ping one member, manage timeouts and voice mutes, or open and claim eligible tickets. Your access mode and Discord permissions still apply." },
    ],
  },
  {
    id: "2026-12-ai-access",
    label: "Channel Log · Assistant permissions",
    summary: "Choose how your assistant handles server changes.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Choose your assistant’s access" },
      { type: "text", text: "Open **Account → Connect AI → Settings**. Ask reviews every change. Automatic lets routine controls run directly. Full access can publish messages and ban members without another prompt, so only pair your own assistant." },
      { type: "text", text: "{{emoji:check}} Create channels, post a welcome banner or start a saved playlist. Discord permissions and role hierarchy still apply." },
    ],
  },
  {id:"2026-12-connect-ai",label:"Channel Log · Connect AI",summary:"Review configuration proposals from an MCP assistant.",guilds:[BOT_GUILD_ID],channelLog:true,date:"26.12.2026",accent:"#BDBDBD",blocks:[
    {type:"text",text:"# {{emoji:settings}} Connect your AI assistant"},
    {type:"text",text:"Open **Account → Connect AI**, add the MCP address to a compatible assistant and pair it with one server using a five-minute code. Never share credentials in chat."},
    {type:"text",text:"{{emoji:check}} Counting, leveling, music and tasks can be switched instantly. Review everything else before saving. Use **Test & refresh** to load proposals and disconnect at any time. Pairing ends after one hour or when the bot restarts."}
  ]},
  {
    id: "2026-12-leave-no-color",
    label: "Channel Log · Farewell messages",
    summary: "Fixed sending departure cards without an accent color.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:check}} Farewell cards without an accent" },
      { type: "text", text: "Choose No Color in the departure editor and send a preview to your channel. Leaving the accent off now works for both previews and automatic messages when a member leaves." },
      { type: "text", text: "{{emoji:settings}} Your existing images, text and placeholders stay in place. Black and custom accent colors still work as before. No need to rebuild your card." },
    ],
  },
  {
    id: "2026-12-player-tiles",
    label: "Channel Log · Player reset",
    summary: "Classic music tiles and a confirmed reset in the editor.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:headphone}} Classic player icons are back" },
      { type: "text", text: "The music panel and its dashboard preview share the same dark gray tiles, light symbols and red Like heart. Hold any button to move it." },
      { type: "text", text: "{{emoji:settings}} Choose Reset to Standard at the bottom of Customize panel. Confirm to save the ten original controls and turn off the progress bar and AI profiles. Your playlists, likes and saved tracks stay intact." },
    ],
  },
  {
    id: "2026-12-music-links",
    label: "Channel Log · YouTube Music",
    summary: "Monochrome controls and linked track names.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#BDBDBD",
    blocks: [
      { type: "text", text: "# {{emoji:headphone}} Find a song again" },
      { type: "text", text: "Open History, Suggestions, Likes or Saved tracks and tap a song name. Tracks with a known YouTube ID open directly in YouTube Music. Other titles open a search for the artist and song." },
      { type: "text", text: "{{emoji:check}} The player now uses gray controls and a red Like heart. Your existing layout and saved tracks stay in place." },
    ],
  },
  {
    id: "2026-12-music-cards",
    label: "Channel Log · Music cards",
    summary: "Track artwork, artist links and custom icons in Discord.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:headphone}} Explore the song playing right now" },
      { type: "text", text: "Tap Artist or Track on your Discord music panel to see the cover, album and artist details supplied by the music service. Open the song directly or use a clearly labeled search when a link is missing." },
      { type: "text", text: "{{emoji:check}} Playback controls, ratings, queues and cooldowns now respond with Components V2 cards and action-specific icons. Your likes and saved tracks stay private." },
    ],
  },
  {
    id: "2026-12-music-drag",
    label: "Channel Log · Music controls",
    summary: "Hold anywhere on a button to move it in the music editor.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Move music controls with a long press" },
      { type: "text", text: "Hold any part of a button in Customize panel. Once it lifts, drag it to its new spot. Hold it near the screen edge to scroll, or drop it outside both lists to cancel." },
      { type: "text", text: "{{emoji:check}} The progress and AI switches now show their state separately. Turning off AI removes its suggestion and autoplay controls from your draft. Save the panel to apply your changes." },
    ],
  },
  {
    id: "2026-12-music-studio",
    label: "Channel Log · Music",
    summary: "Customize your Discord player and try personal recommendations.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "26.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Design your music panel for free" },
      { type: "text", text: "Open Music → Customize panel. Drag or tap to arrange up to 25 controls, add a progress bar and save the layout for your server. Your existing panel stays in place until you change it." },
      { type: "text", text: "{{emoji:check}} Like or save tracks privately in Discord. If your server enables AI music profiles, opt in to share song and artist names with Groq for suggestions. AI autoplay waits until your queue ends." },
    ],
  },
  {
    id: "2026-12-account-navigation",
    label: "Channel Log · Account",
    summary: "A new account overview and direct links to your settings.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "23.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Your CloudTIX account" },
      { type: "text", text: "Open your account to see your Discord profile, server stats and shortcuts. Choose a section from the sidebar on desktop or tap the section name on mobile to switch views." },
      { type: "text", text: "{{emoji:security}} Bookmark Security or Privacy to go straight there next time. Switch between sections without losing unfinished edits during your visit." },
    ],
  },
  {
    id: "2026-12-verify-cards",
    label: "Channel Log · Verification",
    summary: "New security checks, result pages and Discord receipts.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "23.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:security}} A clearer verification flow" },
      { type: "text", text: "Open the verification link in Discord to see the checks your server requires. Math questions and image codes now highlight the field to correct and show your remaining attempts." },
      { type: "text", text: "{{emoji:check}} Your result lists the roles you received or explains what stopped verification. Private Discord messages and staff logs now use dedicated Components V2 cards." },
    ],
  },
  {
    id: "2026-12-infynix",
    label: "Channel Log · Infynix",
    summary: "Our official backend hosting partner.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [{ type: "text", text: "## {{emoji:settings}} Our hosting partner\n[Infynix](https://infynix.de/) hosts the CloudTIX backend. You can now find our official partner in the website footer and on the Team page." }],
  },
  {
    id: "2026-12-voice-room-controls",
    label: "Channel Log · New room controls",
    summary: "A new Voice to Create panel and private replies.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [{ type: "text", text: "## {{emoji:settings}} Voice to Create\nFind all 12 controls in four rows with new custom icons. Menus, confirmations, errors and private invitations now use Components V2. Deleting a room requires confirmation." }],
  },
  {
    id: "2026-12-voice-to-create",
    label: "Channel Log · Voice to Create",
    summary: "Room creation and new Discord controls.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [{ type: "text", text: "## {{emoji:settings}} Voice to Create\nJoin the lobby to open a room. Open rooms now support unlimited members, and the new panel groups settings, access and ownership. Save your changes and publish the panel in one step." }],
  },
  {
    id: "2026-12-server-motion",
    label: "Channel Log · Server transitions and alerts",
    summary: "Desktop motion, server navigation and new notifications.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [{ type: "text", text: "## {{emoji:settings}} Dashboard updates\nServer cards now show when a server is opening. Desktop animations stay on, and phones use a shorter transition that respects Reduce Motion. Alerts now appear at the top center with clearer actions and larger close buttons." }],
  },
  {
    id: "2026-12-premium-cards",
    label: "Channel Log · Premium and server banners",
    summary: "Redesigned Premium settings and Discord artwork on server cards.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Manage your Premium servers" },
      { type: "text", text: "See which slots are available, assigned or on cooldown. Search by server name or ID and get confirmation when your assignment succeeds. Open Server Premium to check access, manage banners and choose what happens when Premium expires." },
      { type: "text", text: "Your server cards now show Discord icons and banners when available." },
    ],
  },
  {
    id: "2026-12-server-home",
    label: "Channel Log · Your servers",
    summary: "A new dashboard home, server filters and simpler personal navigation.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Find your server faster" },
      { type: "text", text: "Open Your servers to search by name or ID. Choose Connected to manage existing servers or Available to add CloudTIX. Your servers, shifts and Premium are grouped together in the sidebar." },
    ],
  },
  {
    id: "2026-12-welcome-guide",
    label: "Channel Log · New welcome guide",
    summary: "A new introduction for members and server managers.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Getting started with CloudTIX" },
      { type: "text", text: "When CloudTIX joins a server, one public message now guides members to commands and managers to setup. Five buttons open the command list, dashboard, documentation, support server and service status." },
    ],
  },
  {
    id: "2026-12-welcome-motion",
    label: "Channel Log · Smoother welcome banners",
    summary: "Both server welcome animations now run at 30 frames per second.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Smoother welcome banners" },
      { type: "text", text: "When CloudTIX joins a server, the orbit animation and the ticket chart now play at 30 FPS. Both loops keep their original pace." },
    ],
  },
  {
    id: "2026-12-stats-welcome",
    label: "Channel Log · Ping, stats and welcome",
    summary: "Clearer latency readings, refreshable stats and a channel-only introduction.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "22.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Check your connection at a glance" },
      { type: "text", text: "Use `>ping` to compare gateway, Discord message delivery and database response times. Open `>stats` to explore server counts, system usage and commands. Refresh any page without running the command again." },
      { type: "text", text: "When you add CloudTIX, you’ll see a new animated welcome in a public channel. We’ve removed the extra direct message." },
    ],
  },
  {
    id: "2026-12-support-sync",
    label: "Channel Log · Support commands",
    summary: "More reliable slash commands after a restart.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:discord}} Support commands after a restart" },
      { type: "text", text: "CloudTIX now registers all ten support commands before syncing them with Discord. This keeps existing commands in place while the bot starts up." },
      { type: "text", text: "If a command is missing, type `/` in the support server and select CloudTIX. Let the team know which command you expected to see." },
    ],
  },
  {
    id: "2026-12-help-gray",
    label: "Channel Log · Help and command errors",
    summary: "Classic help sections, grayscale icons and clearer error messages.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} The classic help menu is back" },
      { type: "text", text: "Open `>help` to browse Main Features and Extra Features with new grayscale icons. The command list now shows parameters for slash-only commands. Common errors explain what to check and link to our documentation and support server." },
    ],
  },
  {
    id: "2026-12-help-shortcuts",
    label: "Channel Log · Quick command guide",
    summary: "Common commands on the help home page and distinct category icons.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Your most useful commands at a glance" },
      { type: "text", text: "Open `>help` to find essential commands, ticket tools, moderation and server setup. Examples use your server’s prefix. Each category in the dropdown now has its own CloudTIX emoji." },
    ],
  },
  {
    id: "2026-12-help-menu-repair",
    label: "Channel Log · Help menu and panel colours",
    summary: "One Moderation category, working group help and neutral panel accents.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Find commands with `>help`" },
      { type: "text", text: "Open **Moderation** to see all its commands in one place. Try `>help automod` for a list of subcommands. New Components V2 panels now use light grey accents and neutral buttons in place of red." },
    ],
  },
  {
    id: "2026-12-server-welcome",
    label: "Channel Log · Welcome to CloudTIX",
    summary: "New servers get an English introduction with dashboard and support links.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Welcome to CloudTIX!" },
      { type: "text", text: "When you add CloudTIX, look for a short introduction in a public text channel. Open your server dashboard, find support, or type `>help` to explore commands. Two new animated banners accompany the message where uploads are allowed." },
    ],
  },
  {
    id: "2026-12-status-requests",
    label: "Channel Log · Status requests",
    summary: "Fewer database writes during repeated health checks.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:statistics}} Lighter status checks" },
      { type: "text", text: "When several status checks arrive in quick succession, CloudTIX can now count up to four requests in one database update. Each request still goes through the firewall and counts toward the rate limit." },
      { type: "text", text: "This reduces database traffic when several people check the status page at the same time." },
    ],
  },
  {
    id: "2026-12-status-checks",
    label: "Channel Log · Service status",
    summary: "Separate checks for the API and Discord.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:cloud}} Is the API slow or is Discord taking longer?" },
      { type: "text", text: "CloudTIX now checks the API separately from the bot’s connection to Discord. This helps the team pinpoint delays. If the status monitor has a connection error, the status page checks the backend directly for one minute and marks missing history as unknown." },
      { type: "text", text: "An unknown interval means we couldn’t verify the connection. It doesn’t automatically mean the bot was offline." },
    ],
  },
  {
    id: "2026-12-gateway-history",
    label: "Channel Log · Connection history",
    summary: "How the team investigates brief bot outages.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#C7C7CC",
    blocks: [
      { type: "text", text: "# {{emoji:audit}} Tracking brief disconnects" },
      { type: "text", text: "CloudTIX now keeps a short local history of disconnects, reconnects and error types. This helps the team investigate outages after the bot comes back online. The log excludes message contents and detailed error text." },
      { type: "text", text: "If you notice a disconnect, include the time and your time zone in your report so we can match it to the log." },
    ],
  },
  {
    id: "2026-12-ticket-latency",
    label: "Channel Log · Bot responsiveness",
    summary: "Ticket checks and dashboard loading",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "21.12.2026",
    accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} Smoother ticket checks" },
      { type: "text", text: "CloudTIX can keep processing Discord events while ticket checks run. Simultaneous requests for the same server list now share one Premium lookup." },
    ],
  },
  {
    id: "2026-12-sidebar",
    label: "Channel Log · Dashboard navigation",
    summary: "Find server settings in smaller groups and pin your favourite tools.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "20.12.2026",
    accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:settings}} A faster way around CloudTIX" },
      { type: "text", text: "Server settings now fit into 15 groups with up to six tools each. Open **Stats & logs** for invites or **Roblox & RP** for Discord Check. **User Pull** is one click away under **Security**." },
      { type: "text", text: "{{emoji:check}} Use search to jump to a tool or pin it for next time. Larger touch targets and shorter transitions make navigation easier on mobile." },
    ],
  },
  {
    id: "2026-12-user-dashboard",
    label: "Channel Log · User dashboard",
    summary: "The redesigned dashboard and support waiting room, with four before-and-after screenshots.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "20.12.2026",
    accent: "#8e8e93",
    blocks: [
      {
        type: "text",
        text: "# {{emoji:cloud}} Meet the redesigned CloudTIX dashboard\nThe dashboard has a fresh graphite look, clearer labels, and subtle transitions. Settings are easier to scan on desktop and mobile, and you can navigate the new menus with your keyboard.",
      },
      {
        type: "text",
        text: "{{emoji:headphone}} **Support waiting room.** Set opening hours, preview hold music, manage appointments, and see who’s waiting in one place.\n{{emoji:ticket}} **Easier editing.** Use the new channel and role pickers, set separate reminders for members and staff, and review changes before applying them.",
      },
      { type: "divider" },
      { type: "text", text: "### Server overview · Before and after" },
      { type: "image", url: "https://cloudtix.vercel.app/images/dashboard-update-2026-12/overview-before.jpg" },
      { type: "image", url: "https://cloudtix.vercel.app/images/dashboard-update-2026-12/overview-after.jpg" },
      { type: "text", text: "### Support waiting room · Before and after" },
      { type: "image", url: "https://cloudtix.vercel.app/images/dashboard-update-2026-12/waiting-room-before.jpg" },
      { type: "image", url: "https://cloudtix.vercel.app/images/dashboard-update-2026-12/waiting-room-after.jpg" },
    ],
  },
  {
    id: "discord-control",
    label: "Channel Log · Discord Check",
    summary: "Review Roblox profiles from a Discord channel.",
    guilds: [BOT_GUILD_ID],
    channelLog: true,
    date: "18.12.2026",
    accent: "#8e8e93",
    blocks: [
      { type: "text", text: "# {{emoji:discord}} Discord Check" },
      { type: "divider" },
      { type: "text", text: "{{emoji:profile}} **Confirm your profile**\nPost your Roblox @username in the configured channel. You can confirm the profile privately through a direct message or the channel’s instruction card." },
      { type: "text", text: "{{emoji:moderator}} **Team review**\nAfter you confirm, the review card shows your Roblox avatar and profile link. The selected roles are notified and can approve or decline the request." },
      { type: "text", text: "{{emoji:check}} **Approved requests**\nThe bot removes the review card and reacts to your original message. Server managers can choose the channel, roles, message copy, and reaction in the dashboard. The instruction card stays near the bottom of the channel." },
    ],
  },
  {
    id: "2026-08-speedrun-vorlagen",
    label: "Changelog: Speedrun-Vorlagen",
    summary: "Drei neue Vorlagen, und die Schalter passen jetzt dazu",
    guilds: [BOT_GUILD_ID],
    date: "04.08.2026",
    accent: "#22d3ee",
    blocks: [
      {
        type: "text",
        text:
          "# <:zrocket:1530375359806312488> Changelog \u00b7 Speedrun\n" +
          "### Drei neue Vorlagen",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "> <:zmusic:1530375363090448404> **Musik & DJ** \u2014 H\u00f6rsessions, eigene Tracks, " +
          "zwei B\u00fchnen und Sprachr\u00e4ume nach Genre.\n" +
          "> <:codebase:1530375110815645706> **Entwickler & Open Source** \u2014 Hilfe-Foren nach " +
          "Stack, Code-Review, Pair-Programming-R\u00e4ume.\n" +
          "> <:zseed:1530375235981803573> **Kleiner Server** \u2014 nur das N\u00f6tigste. 17 Kan\u00e4le " +
          "statt neunzig, f\u00fcr Freundeskreise.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Die Schalter passen jetzt zur Vorlage\n\n" +
          "Unter \u201eErweitert\u201c standen bisher **alle dreizehn Schritte auf " +
          "an** \u2014 egal, was die Vorlage \u00fcberhaupt baut. Bei zw\u00f6lf von " +
          "dreizehn waren dadurch Sachen angehakt, die nie entstehen: " +
          "`rp` legt keinen Rollen-Kanal an, `business` kein " +
          "Ticket-Panel, einen Z\u00e4hl-Kanal hat nur `community`.\n\n" +
          "Man merkte es erst hinterher im Bericht: \u201e\u00dcbersprungen\u201c.",
      },
      {
        type: "text",
        text:
          "Jetzt meldet jede Vorlage, was sie hergibt. Was nicht geht, " +
          "ist ausgegraut und sagt warum \u2014 vor dem Start, nicht danach.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Der Speedrun ist weiterhin Beta und braucht einen Code.",
      },
    ],
  },
  {
    id: "2026-08-speedrun-beta-code",
    label: "Changelog: Speedrun-Zugang",
    summary: "Beta-Code pro Server, Verwaltung im Admin-Panel",
    guilds: [BOT_GUILD_ID],
    date: "03.08.2026",
    accent: "#67e8f9",
    blocks: [
      {
        type: "text",
        text:
          "# <:lock:1530375181887995924> Changelog \u00b7 Speedrun\n" +
          "### Geschlossene Beta",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Der Speedrun setzt einen ganzen Server auf \u2014 Dutzende Rollen " +
          "und Kan\u00e4le, dazu Verify, Logs, Anti-Nuke und Tickets. Das ist " +
          "nichts, was man versehentlich ausl\u00f6sen sollte.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was neu ist\n\n" +
          "> <:zSafe:1530375518434889879> **Ein Code schaltet den Reiter frei** \u2014 und zwar f\u00fcr " +
          "**diesen Server**, nicht f\u00fcr dein Konto.\n" +
          "> <:U_admin:1530375175432966204> **Verwaltung im Admin-Panel**: welche Server " +
          "freigeschaltet sind, wer es war und wann.\n" +
          "> <:zban:1530375511237197856> **Entziehen oder sperren.** Entziehen hei\u00dft: Code " +
          "neu eingeben. Sperren hei\u00dft: kein Code hilft mehr.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Beides bricht einen laufenden Speedrun sofort ab. Wer jemandem " +
          "den Zugang nimmt, will nicht, dass der angefangene Umbau " +
          "trotzdem noch zehn Minuten weiterl\u00e4uft.",
      },
    ],
  },
  {
    id: "2026-08-speedrun-tab-zu",
    label: "Changelog: Speedrun l\u00e4uft ohne Tab",
    summary: "Tab schlie\u00dfen ist jetzt erlaubt \u2014 der Bot macht allein weiter",
    guilds: [BOT_GUILD_ID],
    date: "02.08.2026",
    accent: "#ef4444",
    blocks: [
      {
        type: "text",
        text:
          "# <:warning:1530375219733201036> Changelog \u00b7 Speedrun\n" +
          "### Der wichtigste Fehler seit Langem",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Die zweite H\u00e4lfte des Speedruns hing **am offenen " +
          "Browser-Tab**. Nur das Dashboard hat sie angesto\u00dfen: es fragte " +
          "den Fortschritt ab, sah \u201eBau fertig\u201c und meldete das dem Bot.\n\n" +
          "Tab zu w\u00e4hrend des Baus \u2014 Handy sperrt, Netz weg, Fenster " +
          "geschlossen \u2014 und **niemand** hat das je gemeldet.",
      },
      {
        type: "text",
        text:
          "Das Ergebnis: Rollen und Kan\u00e4le standen, aber Verify, " +
          "Tickets, Logs, Anti-Nuke, Level und die Begr\u00fc\u00dfung fehlten. " +
          "Ohne jede Meldung. Ein Bau dauert \u00fcber eine Minute \u2014 einen " +
          "Tab so lange offen zu halten ist keine Bedingung, die man " +
          "jemandem stellen kann.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was jetzt gilt\n\n" +
          "> <:ztick:1530375424922750977> **Der Bot wartet selbst** auf das Ende des Baus und " +
          "richtet danach ein.\n" +
          "> <:ztick:1530375424922750977> **Du darfst die Seite schlie\u00dfen.** Beim n\u00e4chsten " +
          "\u00d6ffnen siehst du, wie weit er ist.\n" +
          "> <:ztick:1530375424922750977> **Abbrechen bricht wirklich ab.** Vorher sprang der " +
          "Reiter danach zur\u00fcck auf \u201eFertig\u201c, w\u00e4hrend die H\u00e4lfte fehlte.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Dazu: ein Fortschrittsbalken \u00fcber **beide** H\u00e4lften (er stand " +
          "vorher die ganze Einrichtung \u00fcber auf 100 %), Laufzeit, ein " +
          "durchsuchbares Log mit \u201eNur Probleme\u201c-Filter und Fehler " +
          "**vor** den Erfolgen statt darunter.",
      },
    ],
  },
  {
    id: "2026-08-tickets-rechte",
    label: "Changelog: Ticket-Rechte",
    summary: "Jeder konnte fremde Tickets schlie\u00dfen \u2014 behoben",
    guilds: [BOT_GUILD_ID],
    date: "02.08.2026",
    accent: "#f59e0b",
    blocks: [
      {
        type: "text",
        text:
          "# <:zticket:1530375273802104833> Changelog \u00b7 Tickets\n" +
          "### Eine Rechtel\u00fccke und ein leerer Kanal",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "**Jeder konnte fremde Tickets schlie\u00dfen.** Die Pr\u00fcfung, wer " +
          "einen Knopf dr\u00fccken darf, ging beim Umbau der Panels " +
          "verloren \u2014 sie war noch da, wurde aber nie ausgef\u00fchrt.",
      },
      {
        type: "text",
        text:
          "Dazu kam: **ein Ticket zu \u00f6ffnen erzeugte einen leeren Kanal.** " +
          "Im Dashboard sah alles richtig aus, in Discord kam nichts an. " +
          "Ursache war ein totes Bild und eine Nachrichtenform, die " +
          "Discord in dieser Kombination ablehnt.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "> <:ztick:1530375424922750977> Nur noch Ersteller und Team schlie\u00dfen ein Ticket.\n" +
          "> <:ztick:1530375424922750977> Beim \u00d6ffnen kommt wieder eine Begr\u00fc\u00dfung mit Kn\u00f6pfen.\n" +
          "> <:ztick:1530375424922750977> Tickets tauchen jetzt auch in der \u00dcbersicht auf.",
      },
    ],
  },
  {
    id: "2026-08-premium-keys",
    label: "Changelog: Premium",
    summary: "Persönliche Lizenz-Keys statt einem Master-Key für alle",
    guilds: [BOT_GUILD_ID],
    date: "01.08.2026",
    accent: "#faa61a",
    blocks: [
      {
        type: "text",
        text:
          "# 💎 Changelog · Premium\n" +
          "### Jeder bekommt seinen eigenen Key",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Beim Template-Bot gab es bisher **einen einzigen Key** für " +
          "alle. Wer ihn kannte, war drin — und zurücknehmen ließ er " +
          "sich nur, indem man ihn für jeden gleichzeitig ändert.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was neu ist\n\n" +
          "> 🔑 **Persönliche Keys.** 16 Zeichen, fest an dein " +
          "Discord-Konto gebunden.\n" +
          "> 🖥️ **Neuer Reiter „Premium“** in der Seitenleiste — für " +
          "alle, nicht nur fürs Team.\n" +
          "> ⏳ **Laufzeit wählbar**, die Zeit läuft ab dem Einlösen.\n" +
          "> 🎖️ **Premium-Rolle** wird automatisch vergeben — und wieder " +
          "entzogen, sobald die Lizenz endet.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Am Konto, nicht am Server\n\n" +
          "Nach dem Einlösen erscheint der Einladungslink für den " +
          "Template-Bot. Du kannst ihn auf **jeden** Server holen — er " +
          "erkennt dich dort sofort, ganz ohne den Key erneut " +
          "einzugeben. Das gilt auch, wenn der Bot noch nirgends drauf " +
          "ist.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Die `/key`-Befehle gibt es nicht mehr — Keys werden im " +
          "Admin-Dashboard erstellt und verwaltet.",
      },
    ],
  },
  {
    id: "2026-07-slash-aufraeumen",
    label: "Changelog: Slash-Menü",
    summary: "11 Befehle aus dem / -Menü, /report repariert",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#5865f2",
    blocks: [
      {
        type: "text",
        text:
          "# 🧭 Changelog · Slash-Menü\n" +
          "### Weniger Krempel, wenn ihr `/` tippt",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Das `/`-Menü hatte **142 Einträge**. Discord erlaubt aber " +
          "nur 100 — ein Teil kam also ohnehin nie an. Elf Befehle sind " +
          "jetzt **nur noch mit Präfix** erreichbar.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Nicht mehr im / -Menü\n\n" +
          "> `hinglish` · `urban` · `steal` · `disconnect`\n" +
          "> `2048` · `lights-out` · `number-slider`\n" +
          "> `list early` · `list activedeveloper`\n" +
          "> `list createdat` · `list joinedat`\n\n" +
          "**Gelöscht wurde nichts** — `!urban`, `!2048` und der Rest " +
          "funktionieren weiter wie bisher.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Zwei davon waren als / -Befehl kaputt\n\n" +
          "> 🎵 **`/disconnect`** war der einzige Musik-Befehl im Menü. " +
          "Man konnte die Musik beenden, aber nicht starten — `/play` " +
          "gab es nie.\n" +
          "> 😀 **`/steal`** benutzt man, indem man auf eine Nachricht " +
          "antwortet. Bei `/` gibt es keine Antwort-Nachricht, also tat " +
          "die Hälfte des Befehls stillschweigend nichts.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## `/report` funktioniert wieder\n\n" +
          "Der Befehl schickte an einen fest eingebauten Kanal, in dem " +
          "der Bot **gar nicht mehr ist**. Ergebnis: Absturz, kein " +
          "Bug-Report kam an, und der Melder sah **keinerlei** " +
          "Rückmeldung.\n\n" +
          "> ✅ Der Kanal ist jetzt einstellbar (Admin → Einstellungen " +
          "→ Bug Report Channel).\n" +
          "> ✅ Ist keiner gesetzt, sagt der Bot das ehrlich, statt " +
          "still zu scheitern.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Behalten wurden unter anderem `/nuke`, `/unbanall`, " +
          "`/list bots`, `/list emojis`, `/list roles` und alle Spiele " +
          "zu zweit.",
      },
    ],
  },
  {
    id: "2026-07-counting-neustart",
    label: "Changelog: Counting-Neustart",
    summary: "Fehler = Kanal komplett leer und Regeln wieder oben",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#ed4245",
    blocks: [
      {
        type: "text",
        text:
          "# 🧹 Changelog · Counting\n" +
          "### Nach einem Fehler beginnt wirklich alles von vorn",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Bisher blieb nach einem Fehler der ganze Verlauf stehen: " +
          "Ihr wart bei **833**, jemand schrieb die falsche Zahl, der " +
          "Zähler sprang auf 0 — und im Kanal standen weiter 800 alte " +
          "Zahlen, mit den Regeln ganz oben, wo sie niemand mehr sah.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was jetzt passiert\n\n" +
          "> 🧹 Fällt der Zähler auf **0**, wird der Kanal " +
          "**komplett geleert** — egal wie viele Nachrichten drin " +
          "sind.\n" +
          "> 📋 Danach stehen die **Regeln wieder ganz oben**, als " +
          "einzige Nachricht im Kanal.\n" +
          "> 📉 Auf der Karte steht, **wer** die Kette gerissen hat " +
          "und **wie weit** ihr gekommen wart — die Info geht also " +
          "nicht mit den Nachrichten verloren.\n" +
          "> 🏆 Der **Rekord bleibt** erhalten.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Kleingedrucktes\n\n" +
          "> ⏳ Nachrichten, die älter als 14 Tage sind, muss Discord " +
          "einzeln löschen. Das dauert länger, sie werden aber " +
          "trotzdem entfernt.\n" +
          "> 🔐 Fehlt dem Bot das Recht **„Nachrichten verwalten“**, " +
          "kann er nicht aufräumen — dann meldet er den Fehler wie " +
          "bisher, statt kommentarlos nichts zu tun.\n" +
          "> 🎛️ Wer das nicht will, stellt unter „Bei einem Fehler“ " +
          "auf **Weiterzählen** — dann wird nie geleert.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Kleine Richtigstellung zur letzten Meldung: Nachrichten " +
          "über 14 Tage werden **doch** gelöscht, nur langsamer. Das " +
          "hatten wir falsch angekündigt.",
      },
    ],
  },
  {
    id: "2026-07-counting-live",
    label: "Changelog: Counting",
    summary: "Regel-Nachricht zählt live mit, Neustart räumt den Kanal auf",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#3ba55d",
    blocks: [
      {
        type: "text",
        text:
          "# 🔢 Changelog · Counting\n" +
          "### Die Regeln zeigen jetzt den echten Stand",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Bisher war die Regel-Nachricht eine Momentaufnahme: Sobald " +
          "jemand weitergezählt hatte, stimmten „Als Nächstes“ und der " +
          "Rekord darin nicht mehr.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was neu ist\n\n" +
          "> 🔄 **Die Regel-Nachricht hält sich selbst aktuell.** " +
          "„Als Nächstes“ und der Rekord werden mitgeschrieben — die " +
          "Nachricht wird bearbeitet, nicht ständig neu gepostet.\n" +
          "> 🧹 **Ein Knopf startet das Spiel neu.** „Kanal leeren & " +
          "Regeln posten“ räumt den Zähl-Kanal frei, postet die Regeln " +
          "und stellt den Zähler auf 0.\n" +
          "> 🏆 **Der Rekord bleibt** dabei erhalten — nur die laufende " +
          "Runde beginnt von vorn.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Gut zu wissen\n\n" +
          "> ⏱️ Die Nachricht wird höchstens alle paar Sekunden " +
          "aktualisiert. Bei schnellem Zählen bleibt sie so trotzdem " +
          "lesbar, ohne dass Discord uns ausbremst.\n" +
          "> 🗑️ Wird die Regel-Nachricht gelöscht, merkt der Bot das " +
          "und hört auf, sie zu suchen.\n" +
          "> 📅 Nachrichten, die **älter als 14 Tage** sind, kann " +
          "Discord nicht auf einmal löschen — die bleiben stehen. Der " +
          "Bot sagt es dazu.\n" +
          "> 🔐 Dafür braucht der Bot im Kanal das Recht " +
          "**„Nachrichten verwalten“**.",
      },
      { type: "divider" },
      {
        type: "text",
        text: "-# Zu finden im Dashboard unter Counting → Zähler verwalten.",
      },
    ],
  },
  {
    id: "2026-07-fehler-sichtbar",
    label: "Changelog: Fehlermeldungen",
    summary: "Abstürze verschwanden spurlos, Befehle in DMs stürzten ab",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#faa61a",
    blocks: [
      {
        type: "text",
        text:
          "# 🛟 Changelog · Fehlermeldungen\n" +
          "### Wenn ein Befehl einfach nichts tat",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Ging in einem Befehl etwas schief, das nicht vorhergesehen " +
          "war, passierte **gar nichts**: keine Antwort für euch, keine " +
          "Zeile im Log für uns. Der Befehl sah aus, als hättet ihr ihn " +
          "nie abgeschickt.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was kaputt war\n\n" +
          "> 🕳️ **Unbekannte Fehler fielen ins Nichts.** Zwölf bekannte " +
          "Fälle wurden behandelt, danach hörte die Behandlung einfach " +
          "auf — ohne Meldung, ohne Protokoll.\n" +
          "> 💥 **Befehle in Privatnachrichten stürzten ab.** Die " +
          "Prüfung der Ignorier-Liste ist serverbezogen; in einer DM " +
          "gibt es keinen Server. Die Fehlerbehandlung lief dabei " +
          "selbst auf einen Fehler.\n" +
          "> 🙈 **„Dir fehlt eine Berechtigung“ wurde verschluckt**, " +
          "wenn man auf der Ignorier-Liste stand — man bekam die " +
          "falsche Begründung zu sehen.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was jetzt gilt\n\n" +
          "> ✅ Unerwartete Fehler bekommen eine **klare Antwort**: es " +
          "liegt an uns, nicht an euch.\n" +
          "> ✅ Der vollständige **Fehlerbericht landet im Protokoll** — " +
          "wir sehen Probleme jetzt sofort statt erst nach einer " +
          "Meldung.\n" +
          "> ✅ Befehle in **Privatnachrichten** antworten wieder " +
          "richtig.\n" +
          "> ✅ Berechtigungs-Hinweise werden **nicht mehr überdeckt**.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Unbekannte Befehle bleiben still — es spamt also nichts, " +
          "wenn man sich vertippt.",
      },
    ],
  },
  {
    id: "2026-07-emojis-kaputt",
    label: "Changelog: Emojis",
    summary: "Vier tote Emojis und ein Sync, der sie nicht heilen konnte",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#ed4245",
    blocks: [
      {
        type: "text",
        text:
          "# 🧩 Changelog · Emojis\n" +
          "### Warum an manchen Stellen `<:error:139…>` stand",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "In einigen Antworten tauchte statt eines Emojis der nackte " +
          "Quelltext auf, etwa `<:error:1397218903389044776>`. Das " +
          "passiert, wenn Discord den Emoji hinter der ID nicht kennt — " +
          "dann wird der Platzhalter einfach als Text ausgegeben.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was kaputt war\n\n" +
          "> ❌ **Vier Emojis gab es nicht mehr** — `error`, das " +
          "Partner-Abzeichen, Bug-Hunter II und Hypesquad-Events. Die " +
          "Vorlagen zeigten auf gelöschte Bilder.\n" +
          "> 🔁 **Der automatische Abgleich lief ins Leere.** Er wollte " +
          "sie bei jedem Start neu hochladen, kam an die Bilder nicht " +
          "heran und meldete stur `4 failures` — bei jedem Neustart, " +
          "endlos.\n" +
          "> 👑 **Die Krone war als unbewegt eingetragen**, obwohl sie " +
          "animiert ist. Ein falsches `a:` reicht schon, damit Discord " +
          "den Text stehen lässt.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was jetzt gilt\n\n" +
          "> ✅ Die vier fehlenden Emojis wurden **neu hochgeladen**, " +
          "`error` zeigt auf ein vorhandenes rotes Kreuz.\n" +
          "> ✅ Der Abgleich übernimmt das **animiert-Kennzeichen von " +
          "Discord** statt aus der eigenen Vorlage — der Krone-Fehler " +
          "kann sich so selbst reparieren.\n" +
          "> ✅ Beim Herunterladen werden jetzt **mehrere Bildformate** " +
          "probiert statt nur einem.\n" +
          "> ✅ Gegen die echte Discord-Schnittstelle geprüft: " +
          "**142 von 142 passen, keine Fehlschläge.**",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Ein Test wacht ab sofort darüber, dass keine ID, kein " +
          "Name und kein animiert-Kennzeichen mehr auseinanderlaufen.",
      },
    ],
  },
  {
    id: "2026-07-logs",
    label: "Changelog: Logs",
    summary: "Reaktionen wurden nie geloggt, Rollen im falschen Reiter",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#ed4245",
    blocks: [
      {
        type: "text",
        text:
          "# 📋 Changelog · Logs\n" +
          "### Zwei Fehler behoben, drei Ereignisse ergänzt",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Der Reiter heißt jetzt **Logs** statt „Protokollierung“ — " +
          "kürzer und das, was ohnehin alle sagen. Unter dem alten " +
          "Namen ist er weiterhin auffindbar.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was kaputt war\n\n" +
          "> 😀 **Reaktionen** wurden nur erfasst, solange die Nachricht " +
          "noch im Zwischenspeicher des Bots lag — auf einem lebhaften " +
          "Server sind das ein paar Minuten. Bei allem, was älter war, " +
          "kam schlicht nichts an. Jetzt wird jede Reaktion erfasst, " +
          "egal wie alt die Nachricht ist.\n" +
          "> 🎭 **Rollenvergabe** landete unter „Moderation“. Wer die " +
          "Kategorie **Rollen** eingeschaltet und dann eine Rolle " +
          "vergeben hat, sah nichts — nicht zu unterscheiden von einem " +
          "kaputten Bot. Steht jetzt unter Rollen, samt der Person, die " +
          "sie vergeben hat.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Neu erfasst\n\n" +
          "> 🧹 **Massenlöschungen** — beim Aufräumen von hundert " +
          "Nachrichten blieb bisher **keinerlei** Spur zurück. Jetzt ein " +
          "Eintrag mit Anzahl, verantwortlicher Person und einer " +
          "Leseprobe.\n" +
          "> 🧵 **Threads**, die erstellt oder gelöscht werden.\n" +
          "> 🔗 **Einladungen** — über eine Einladung kommt ein Raid " +
          "herein, das gehört ins Log.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Im Reiter gibt es jetzt dauerhaft „Alles hierhin " +
          "protokollieren“ und „Alle Arten ausschalten“ — statt neun " +
          "einzelner Schalter.",
      },
    ],
  },
  {
    id: "2026-07-status-service",
    label: "Changelog: Störungsmeldungen",
    summary: "Ausfallmeldung, Uptime, Wartungsmodus, Statusseite",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#3ba55d",
    blocks: [
      {
        type: "text",
        text:
          "# 🚨 Changelog · Störungen\n" +
          "### Ihr erfahrt es jetzt, statt es zu merken",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Bisher änderte sich bei einer Störung nur still das " +
          "Status-Panel — wer nicht zufällig hinsah, erfuhr nichts. " +
          "Jetzt gibt es eine **Meldung mit Ping**, sobald der Bot " +
          "ausfällt, und eine **Entwarnung**, die sagt, wie lange es " +
          "gedauert hat.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was dazugekommen ist\n\n" +
          "> 📈 **Uptime-Verlauf** — das Panel zeigt die " +
          "Erreichbarkeit der letzten sieben Tage und wann die letzte " +
          "Störung war.\n" +
          "> 📊 **`/verlauf`** — Graphen für Erreichbarkeit, " +
          "Antwortzeit und Fehler. Lücken sind als Lücken gezeichnet: " +
          "„nicht gemessen“ und „alles in Ordnung“ sind zwei " +
          "verschiedene Aussagen.\n" +
          "> 🔧 **Wartungsmodus** — geplante Arbeiten werden als " +
          "Wartung angekündigt statt als Ausfall, und lösen keinen " +
          "Alarm aus.\n" +
          "> 🌐 **Statusseite** — `/status` auf der Website, ohne " +
          "Discord und ohne Anmeldung erreichbar. Genau dann, wenn " +
          "Discord selbst das Problem ist.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Und ein Fehler, der das Gegenteil bewirkte\n\n" +
          "Nach zu vielen Anfragen sperrt Discord kurzzeitig aus. Der " +
          "Status-Bot startete daraufhin sofort neu, fragte erneut an, " +
          "wurde erneut gesperrt — im Sekundentakt. Der Wächter hat die " +
          "Störung dadurch **verlängert**. Er wartet die Sperre jetzt " +
          "ab, statt dagegen anzurennen.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Es wird nur bei echten Ausfällen gemeldet. Ein Neustart " +
          "nach einem Update ist kein Alarm — sonst gewöhnt man sich " +
          "das Wegsehen an.",
      },
    ],
  },
  {
    id: "2026-07-dashboard-button",
    label: "Changelog: Dashboard-Knopf",
    summary: "Direktlink in Willkommens-DM, Hilfe und Alarmen",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#5865f2",
    blocks: [
      {
        type: "text",
        text:
          "# 🔗 Changelog · Dashboard\n" +
          "### Der Weg zu den Einstellungen ist jetzt einen Klick lang",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "In der **Willkommens-DM** und im **Hilfe-Menü** gibt es " +
          "jetzt einen Knopf, der direkt zu **eurem** Server im " +
          "Dashboard führt — nicht auf die Startseite.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Dabei aufgefallen\n\n" +
          "> 🕳️ Die Willkommens-DM hatte einen Website-Knopf mit einer " +
          "**Adresse ohne Hostnamen**. Discord zeigt so einen Knopf " +
          "brav an, er führt nur nirgendwohin.\n" +
          "> 🛡️ Beim **Anti-Nuke-Alarm** fehlte der Knopf zu den " +
          "Einstellungen vollständig — ausgerechnet bei der Meldung, " +
          "bei der man am schnellsten hinmuss. Er wurde nur " +
          "eingeblendet, wenn eine bestimmte Einstellung gesetzt war, " +
          "und die war es nie. Gemeldet hat das niemand, weil ein " +
          "fehlender Knopf wie Absicht aussieht.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Die Regel überall: keine Adresse, kein Knopf. Ein toter " +
          "Link ist schlimmer als gar keiner.",
      },
    ],
  },
  {
    id: "2026-07-legal",
    label: "Changelog: Datenschutz",
    summary: "Datenschutz, AGB und Impressum neu geschrieben",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#faa61a",
    blocks: [
      {
        type: "text",
        text:
          "# ⚖️ Changelog · Rechtliches\n" +
          "### Da stand, was gut klang — nicht, was stimmt",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Die Datenschutzerklärung versprach **AES-256-Verschlüsselung** " +
          "und „weltweit verteilte Server“. Beides war nicht wahr: eure " +
          "Einstellungen liegen in ganz normalen Datenbankdateien auf " +
          "**einem** Server. Ein Versprechen, das man nicht hält, ist " +
          "schlimmer als eine ehrliche Beschreibung.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was jetzt dasteht\n\n" +
          "> 📄 **Datenschutz** — was tatsächlich gespeichert wird, wo " +
          "es liegt, wie lange, und wie ihr es löschen lasst.\n" +
          "> 📜 **Lizenz** — der Quellcode ist nicht frei verwendbar; " +
          "Lizenz, README und Impressum behaupteten das " +
          "widersprüchlich.\n" +
          "> 🏷️ **Impressum** — die Angaben wurden vorher nur beim Bauen " +
          "eingelesen, Änderungen kamen nie an. Fehlt eine Pflichtangabe, " +
          "sagt die Seite das deutlich, statt eine Lücke zu verstecken.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Nichts von alledem ändert, was der Bot tut — nur, was " +
          "über ihn behauptet wird.",
      },
    ],
  },
  {
    id: "2026-07-team-page",
    label: "Changelog: Team-Seite",
    summary: "Team-Seite mit Profilbildern",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#5865f2",
    blocks: [
      {
        type: "text",
        text:
          "# 👥 Changelog · Team\n" +
          "### Wer hinter dem Bot steckt",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Die Team-Seite zeigt jetzt beide Entwickler mit ihrem " +
          "echten Discord-Profilbild und -Namen.\n\n" +
          "> **Fufi** — Entwicklung und Betrieb von Bot und Dashboard\n" +
          "> **Vexo** — Entwickler des Template-Bots, von ihm stammt " +
          "die ursprüngliche Idee zum Projekt",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Fragen oder Fehler? Am schnellsten hier im Support-Server.",
      },
    ],
  },
  {
    id: "2026-07-backups",
    label: "Changelog: Backups",
    summary: "Tägliche Sicherung, und zwei fehlende Datenbanken",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#faa61a",
    blocks: [
      {
        type: "text",
        text:
          "# 💾 Changelog · Backups\n" +
          "### Zwei Datenbanken fehlten in der automatischen Sicherung",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Die automatische Sicherung hat **Reaktions-Rollen** und " +
          "**Join to Create** übersprungen — beide liegen außerhalb des " +
          "Datenbank-Ordners. Beim Zurückspielen wären sie weg gewesen. " +
          "Behoben: es wird jetzt überall dasselbe gesichert.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Außerdem\n\n" +
          "> 📅 **Einmal am Tag** statt alle sechs Stunden.\n" +
          "> 🧹 **Nur die neueste** wird behalten — kein Zumüllen mehr.\n" +
          "> ✅ **Erst prüfen, dann löschen** — die alte Sicherung " +
          "verschwindet erst, wenn die neue gelesen und für gut " +
          "befunden wurde. Geht etwas schief, bleibt die alte da.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Sicherungen liegen unter Admin → Backups und lassen sich " +
          "dort herunterladen.",
      },
    ],
  },
  {
    id: "2026-07-status-emojis",
    label: "Changelog: Status-Emojis",
    summary: "Eigene Emojis im Status-Panel",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#3ba55d",
    blocks: [
      {
        type: "text",
        text:
          "# ✨ Changelog · Status-Panel\n" +
          "### Jetzt mit unseren eigenen Emojis",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Das Status-Panel benutzt ab sofort die eigenen Emojis statt " +
          "der Standard-Kreise — für Online, Störung, Startvorgang, " +
          "Laufzeit und die Knöpfe.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Falls Discord sie mal nicht liefert, fällt das Panel " +
          "automatisch auf die normalen Symbole zurück — es bleibt " +
          "immer lesbar.",
      },
    ],
  },
  {
    id: "2026-07-j2c-fix",
    label: "Changelog: Join to Create",
    summary: "Zwei Fehler behoben, warum Einstellungen nicht wirkten",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#faa61a",
    blocks: [
      {
        type: "text",
        text:
          "# 🔧 Changelog · Join to Create\n" +
          "### Zwei Fehler behoben, die das Einstellen wirkungslos machten",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Wer Join to Create im Dashboard eingestellt hat, bei dem ist " +
          "unter Umständen **nichts passiert**. Zwei Ursachen, beide " +
          "gefunden und behoben.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was kaputt war\n\n" +
          "> 🗄️ **Ältere Server** — auf Servern, die den Bot schon länger " +
          "nutzen, brach das Laden mit einem Datenbankfehler ab. Der Bot " +
          "hat die Einstellung nie zu sehen bekommen, obwohl das " +
          "Dashboard sie als gespeichert anzeigte.\n" +
          "> 🔌 **Ausschalten wirkte nicht** — nach dem Abschalten hat der " +
          "Bot bis zum nächsten Neustart weiter Kanäle angelegt.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Falls es bei euch nicht ging: einmal neu einstellen, " +
          "jetzt greift es sofort.",
      },
    ],
  },
  {
    id: "2026-07-status-panel",
    label: "Changelog: Status-Panel",
    summary: "Statusanzeige neu gebaut, ein Abschnitt pro Bot",
    guilds: [BOT_GUILD_ID],
    date: "30.07.2026",
    accent: "#3ba55d",
    blocks: [
      {
        type: "text",
        text:
          "# 📊 Changelog · Status-Panel\n" +
          "### Neu gebaut, übersichtlicher, ein Abschnitt pro Bot",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Die Statusanzeige im Status-Kanal war eine lange Liste mit " +
          "allen Links unten dran. Jetzt hat **jeder Bot seinen eigenen " +
          "Abschnitt** — mit Profilbild, Zustand, Messwerten und seinen " +
          "eigenen Knöpfen darunter.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was sich geändert hat\n\n" +
          "> 🖼️ **Profilbilder** — beide Bots stehen mit ihrem echten " +
          "Discord-Bild im Panel.\n" +
          "> 🎯 **Knöpfe gehören zum Bot** — vorher hingen alle Links " +
          "unten in einer Reihe.\n" +
          "> ⏱️ **Live-Zeitstempel** — zählt sich selbst hoch und zeigt " +
          "**eure** Zeitzone statt UTC.\n" +
          "> 🧹 **Support-Knopf raus** — das Panel steht im " +
          "Support-Server, der Link zeigte auf diesen Raum hier.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Mit `/status` erzwingt ihr jederzeit eine sofortige Prüfung.",
      },
    ],
  },
  {
    id: "2026-07-database",
    label: "Changelog: Datenbank",
    summary: "Einstellungen überleben jetzt Updates",
    guilds: [BOT_GUILD_ID],
    date: "29.07.2026",
    accent: "#5865f2",
    blocks: [
      {
        type: "text",
        text:
          "# 📦 Changelog · Juli 2026\n" +
          "### Eure Einstellungen bleiben jetzt erhalten",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "Bisher lief der Bot ohne feste Datenbank. Bei jedem Update wurde " +
          "der Server neu aufgesetzt — und alles, was ihr eingestellt " +
          "hattet, war weg. Automod, Verifizierung, Tickets, Level-System: " +
          "jedes Mal von vorn.\n\n" +
          "**Das ist ab sofort vorbei.** Der Bot hat jetzt eine echte " +
          "Datenbank, die Updates übersteht.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Was das für euch heißt\n\n" +
          "> Ihr stellt euren Server **einmal** ein — und das war's.\n\n" +
          "Wir haben alle **30 Module** einzeln geprüft: Automod, Anti-Nuke, " +
          "Verifizierung, Tickets, Begrüßung, Level-System, Giveaways, " +
          "Reaktions-Rollen, Join to Create, Counting, Jail, Nachtmodus und " +
          "alle weiteren. Jedes einzelne behält seine Einstellungen.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "## Außerdem neu\n\n" +
          "**YouTube-Benachrichtigungen** — Kanalnamen eintragen, Rolle und " +
          "Kanal wählen, fertig. Der Bot meldet neue Videos, Shorts und " +
          "Livestreams. Bis zu drei Kanäle pro Server.\n\n" +
          "**Dashboard auf dem Handy** — war vorher winzig und kaum " +
          "bedienbar. Ist jetzt vernünftig nutzbar.\n\n" +
          "**Tabs neu sortiert** — statt 32 Reitern in einer Reihe gibt es " +
          "jetzt Gruppen und eine Suche.",
      },
      { type: "divider" },
      {
        type: "text",
        text:
          "-# Fragen oder etwas kaputt? Meldet euch hier im Server. " +
          "Wir bauen weiter.",
      },
    ],
  },
];

/** The announcements this server is allowed to see. */
export function announcementsFor(guildId: string, extraChannelLogGuild = false): Announcement[] {
  return ANNOUNCEMENTS.filter((entry) =>
    entry.guilds.includes(String(guildId)) || (extraChannelLogGuild && entry.channelLog)
  );
}
