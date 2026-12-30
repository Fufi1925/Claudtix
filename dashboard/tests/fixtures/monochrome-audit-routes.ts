export const auditRoutes = {
  "beta-ticket-ki": {
    load: () => import("@/app/dashboard/guild/[guildId]/beta-ticket-ki/page"),
    async: true,
  },
  "absences/special": {
    load: () => import("@/app/dashboard/guild/[guildId]/absences/special/page"),
    async: true,
  },
  "case-menu": {
    load: () => import("@/app/dashboard/guild/[guildId]/case-menu/page"),
    async: true,
  },
  "nicknames": {
    load: () => import("@/app/dashboard/guild/[guildId]/nicknames/page"),
    async: true,
  },
  "rp-assistant": {
    load: () => import("@/app/dashboard/guild/[guildId]/rp-assistant/page"),
    async: false,
  },
  "partnerships": {
    load: () => import("@/app/dashboard/guild/[guildId]/partnerships/page"),
    async: false,
  },
  "absences": {
    load: () => import("@/app/dashboard/guild/[guildId]/absences/page"),
    async: false,
  },
  "activity-check": {
    load: () => import("@/app/dashboard/guild/[guildId]/activity-check/page"),
    async: false,
  },
  "admin-dashboard": {
    load: () => import("@/app/dashboard/guild/[guildId]/admin-dashboard/page"),
    async: false,
  },
  ai: {
    load: () => import("@/app/dashboard/guild/[guildId]/ai/page"),
    async: false,
  },
  "ai-chat": {
    load: () => import("@/app/dashboard/guild/[guildId]/ai-chat/page"),
    async: false,
  },
  anonchat: {
    load: () => import("@/app/dashboard/guild/[guildId]/anonchat/page"),
    async: false,
  },
  antinuke: {
    load: () => import("@/app/dashboard/guild/[guildId]/antinuke/page"),
    async: false,
  },
  appeals: {
    load: () => import("@/app/dashboard/guild/[guildId]/appeals/page"),
    async: false,
  },
  applications: {
    load: () => import("@/app/dashboard/guild/[guildId]/applications/page"),
    async: false,
  },
  automod: {
    load: () => import("@/app/dashboard/guild/[guildId]/automod/page"),
    async: false,
  },
  autoreact: {
    load: () => import("@/app/dashboard/guild/[guildId]/autoreact/page"),
    async: false,
  },
  autoresponder: {
    load: () => import("@/app/dashboard/guild/[guildId]/autoresponder/page"),
    async: false,
  },
  autorole: {
    load: () => import("@/app/dashboard/guild/[guildId]/autorole/page"),
    async: true,
  },
  backup: {
    load: () => import("@/app/dashboard/guild/[guildId]/backup/page"),
    async: false,
  },
  booster: {
    load: () => import("@/app/dashboard/guild/[guildId]/booster/page"),
    async: false,
  },
  botlogs: {
    load: () => import("@/app/dashboard/guild/[guildId]/botlogs/page"),
    async: false,
  },
  compose: {
    load: () => import("@/app/dashboard/guild/[guildId]/compose/page"),
    async: false,
  },
  counting: {
    load: () => import("@/app/dashboard/guild/[guildId]/counting/page"),
    async: false,
  },
  "custom-bot": {
    load: () => import("@/app/dashboard/guild/[guildId]/custom-bot/page"),
    async: false,
  },
  "custom-commands": {
    load: () => import("@/app/dashboard/guild/[guildId]/custom-commands/page"),
    async: true,
  },
  customroles: {
    load: () => import("@/app/dashboard/guild/[guildId]/customroles/page"),
    async: false,
  },
  "dashboard-access": {
    load: () => import("@/app/dashboard/guild/[guildId]/dashboard-access/page"),
    async: false,
  },
  "discord-control": {
    load: () => import("@/app/dashboard/guild/[guildId]/discord-control/page"),
    async: true,
  },
  design: {
    load: () => import("@/app/dashboard/guild/[guildId]/design/page"),
    async: false,
  },
  emergency: {
    load: () => import("@/app/dashboard/guild/[guildId]/emergency/page"),
    async: false,
  },
  giveaways: {
    load: () => import("@/app/dashboard/guild/[guildId]/giveaways/page"),
    async: false,
  },
  help: {
    load: () => import("@/app/dashboard/guild/[guildId]/help/page"),
    async: false,
  },
  honeypot: {
    load: () => import("@/app/dashboard/guild/[guildId]/honeypot/page"),
    async: false,
  },
  invcrole: {
    load: () => import("@/app/dashboard/guild/[guildId]/invcrole/page"),
    async: false,
  },
  invites: {
    load: () => import("@/app/dashboard/guild/[guildId]/invites/page"),
    async: false,
  },
  j2c: {
    load: () => import("@/app/dashboard/guild/[guildId]/j2c/page"),
    async: false,
  },
  jail: {
    load: () => import("@/app/dashboard/guild/[guildId]/jail/page"),
    async: false,
  },
  joindm: {
    load: () => import("@/app/dashboard/guild/[guildId]/joindm/page"),
    async: false,
  },
  leave: {
    load: () => import("@/app/dashboard/guild/[guildId]/leave/page"),
    async: false,
  },
  "leveling/leaderboard": {
    load: () =>
      import("@/app/dashboard/guild/[guildId]/leveling/leaderboard/page"),
    async: false,
  },
  leveling: {
    load: () => import("@/app/dashboard/guild/[guildId]/leveling/page"),
    async: false,
  },
  logging: {
    load: () => import("@/app/dashboard/guild/[guildId]/logging/page"),
    async: false,
  },
  music: {
    load: () => import("@/app/dashboard/guild/[guildId]/music/page"),
    async: false,
  },
  nickname: {
    load: () => import("@/app/dashboard/guild/[guildId]/nickname/page"),
    async: false,
  },
  nightmode: {
    load: () => import("@/app/dashboard/guild/[guildId]/nightmode/page"),
    async: false,
  },
  noprefix: {
    load: () => import("@/app/dashboard/guild/[guildId]/noprefix/page"),
    async: false,
  },
  notify: {
    load: () => import("@/app/dashboard/guild/[guildId]/notify/page"),
    async: false,
  },
  "owner-operations": {
    load: () => import("@/app/dashboard/guild/[guildId]/owner-operations/page"),
    async: false,
  },
  "": {
    load: () => import("@/app/dashboard/guild/[guildId]/page"),
    async: false,
  },
  premium: {
    load: () => import("@/app/dashboard/guild/[guildId]/premium/page"),
    async: false,
  },
  reactionroles: {
    load: () => import("@/app/dashboard/guild/[guildId]/reactionroles/page"),
    async: false,
  },
  review: {
    load: () => import("@/app/dashboard/guild/[guildId]/review/page"),
    async: false,
  },
  "server-stats": {
    load: () => import("@/app/dashboard/guild/[guildId]/server-stats/page"),
    async: false,
  },
  settings: {
    load: () => import("@/app/dashboard/guild/[guildId]/settings/page"),
    async: true,
  },
  setup: {
    load: () => import("@/app/dashboard/guild/[guildId]/setup/page"),
    async: false,
  },
  shifts: {
    load: () => import("@/app/dashboard/guild/[guildId]/shifts/page"),
    async: false,
  },
  speedrun: {
    load: () => import("@/app/dashboard/guild/[guildId]/speedrun/page"),
    async: false,
  },
  sticky: {
    load: () => import("@/app/dashboard/guild/[guildId]/sticky/page"),
    async: false,
  },
  supportqueue: {
    load: () => import("@/app/dashboard/guild/[guildId]/supportqueue/page"),
    async: false,
  },
  teamlist: {
    load: () => import("@/app/dashboard/guild/[guildId]/teamlist/page"),
    async: false,
  },
  teamupdate: {
    load: () => import("@/app/dashboard/guild/[guildId]/teamupdate/page"),
    async: false,
  },
  "template-upload": {
    load: () => import("@/app/dashboard/guild/[guildId]/template-upload/page"),
    async: false,
  },
  templates: {
    load: () => import("@/app/dashboard/guild/[guildId]/templates/page"),
    async: false,
  },
  tickets: {
    load: () => import("@/app/dashboard/guild/[guildId]/tickets/page"),
    async: false,
  },
  todo: {
    load: () => import("@/app/dashboard/guild/[guildId]/todo/page"),
    async: false,
  },
  tracking: {
    load: () => import("@/app/dashboard/guild/[guildId]/tracking/page"),
    async: false,
  },
  transfer: {
    load: () => import("@/app/dashboard/guild/[guildId]/transfer/page"),
    async: true,
  },
  vanityroles: {
    load: () => import("@/app/dashboard/guild/[guildId]/vanityroles/page"),
    async: false,
  },
  verification: {
    load: () => import("@/app/dashboard/guild/[guildId]/verification/page"),
    async: false,
  },
  "verification/pull": {
    load: () =>
      import("@/app/dashboard/guild/[guildId]/verification/pull/page"),
    async: false,
  },
  "voice-stats": {
    load: () => import("@/app/dashboard/guild/[guildId]/voice-stats/page"),
    async: true,
  },
  welcome: {
    load: () => import("@/app/dashboard/guild/[guildId]/welcome/page"),
    async: true,
  },
};
