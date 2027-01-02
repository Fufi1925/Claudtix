/** Actual user shell/components, isolated Next app and synthetic APIs. No images. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const { fakeApi: jailApi, checkJail } = require('./check_jail.cjs');
const { fakeApi: eventsApi, checkEvents } = require('./check_community_events.cjs');
const { fakeApi: socialApi, checkSocial } = require('./check_roles_and_notifications.cjs');
const { fakeApi: statsApi, checkStats } = require('./check_server_stats.cjs');
const { fakeApi: roleModulesApi, checkRoleModules } = require('./check_role_modules.cjs');
const { fakeApi: honeypotApi, checkHoneypot } = require('./check_honeypot.cjs');
const { fakeApi: customBotApi, checkCustomBot } = require('./check_custom_bot.cjs');
const { fakeApi: botLookApi, checkBotLook } = require('./check_bot_look.cjs');
const { fakeApi: setupApi, host: setupHost, checkSetup } = require('./check_guild_setup.cjs');
const dashboard = path.resolve(__dirname, '../dashboard');
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudtix-user-dashboard-'));
const gid = '111111111111111111', uid = '222222222222222222';
fs.mkdirSync(path.join(fixture, 'app/[[...route]]'), { recursive: true });
for (const name of ['node_modules', 'public']) fs.symlinkSync(path.join(dashboard, name), path.join(fixture, name), 'dir');
fs.writeFileSync(path.join(fixture, 'package.json'), JSON.stringify({ private: true, name: 'user-dashboard-functional-check' }));
fs.writeFileSync(path.join(fixture, 'next.config.js'), `module.exports={devIndicators:false,experimental:{externalDir:true},webpack(c){c.resolve.alias={'@/lib/api':${JSON.stringify(path.join(fixture, 'fake-api.ts'))},...c.resolve.alias,'@':${JSON.stringify(dashboard)}};return c;}}`);
fs.writeFileSync(path.join(fixture, 'tsconfig.json'), JSON.stringify({ compilerOptions: { jsx: 'preserve', module: 'esnext', moduleResolution: 'bundler', esModuleInterop: true, resolveJsonModule: true, target: 'ES2017', paths: { '@/*': [dashboard + '/*'] } } }));
fs.writeFileSync(path.join(fixture, 'tailwind.config.ts'), fs.readFileSync(path.join(dashboard, 'tailwind.config.ts'), 'utf8').replace(/"\.\/(pages|components|app)\//g, (_, dir) => `"${dashboard}/${dir}/`));
fs.writeFileSync(path.join(fixture, 'postcss.config.js'), `module.exports={plugins:{tailwindcss:{config:${JSON.stringify(path.join(fixture, 'tailwind.config.ts'))}},[${JSON.stringify(path.join(dashboard, 'postcss/desktop-motion.cjs'))}]:{},[${JSON.stringify(path.join(dashboard, 'postcss/light-theme.cjs'))}]:{}}}`);
const cloudyStyles = [...fs.readFileSync(path.join(dashboard, 'app/layout.tsx'), 'utf8').matchAll(/import "(@\/components\/cloudy\/[^"]+\.css)"/g)].map(match => `import '${match[1]}';`).join('');
fs.writeFileSync(path.join(fixture, 'app/layout.tsx'), `import '@/app/globals.css';${cloudyStyles}import '@/app/theme-palette.css';import '@/components/ui/interaction-motion.css';import {Providers} from './providers';export default function Layout({children}){return <html data-theme="dark"><body><div id="cloudtix-cloudy-root" data-no-translate/><Providers>{children}</Providers></body></html>}`);
fs.writeFileSync(path.join(fixture, 'app/providers.tsx'), `'use client';import {SessionProvider} from 'next-auth/react';import {Toaster} from 'sonner';import {CoinsProvider} from '@/components/coins/coins-provider';import {LanguageProvider} from '@/lib/i18n/LanguageContext';import {SetupHost} from './setup-host';export function Providers({children}){return <SessionProvider session={{user:{id:'${uid}',name:'Alex Beispiel'},expires:'2099-01-01'}} refetchOnWindowFocus={false} refetchInterval={0}><LanguageProvider initialLanguage="de"><CoinsProvider><SetupHost>{children}</SetupHost><Toaster/></CoinsProvider></LanguageProvider></SessionProvider>}`);
fs.writeFileSync(path.join(fixture, 'app/setup-host.tsx'), setupHost);
fs.writeFileSync(path.join(fixture, 'fake-api.ts'), `
export const guild={id:'${gid}',name:'CloudTIX Testgemeinschaft',icon:null,owner_id:'${uid}',member_count:428,channel_count:24,role_count:16};
let value=true;
let moduleEnabled=true;
let antiEnabled=true, antiAreaEnabled=true;
let antiThreshold={advanced:false,limit:2,window_seconds:30};
const anti=()=>({status:antiEnabled,actions:[{key:'chdl',threshold:{...antiThreshold},label:'Kanäle schützen',description:'Löschen von Kanälen überwachen',loaded:true,enabled:antiAreaEnabled,modules:['AntiChannelDelete']}],whitelist:[],trusted_bots:[],warnings:[]});
let backupResult=null;
const backups=()=>({premium:true,grenze:10,backups:[{kennung:'BK-TEST',erstellt_at:1800000000,kanaele:3,rollen:2,nachrichten:0,groesse:2048,quelle:'hand'}],restore_capabilities:{fill:typeof window==='undefined'||window.testFillSupported!==false},auto:{},limits:{premium:10,gratis:1},lauf:{aktiv:false,ergebnis:backupResult}});
const behavior=()=>({groups:['Commands'],settings:[{key:'test_setting',label:'Befehle aktiv',group:'Commands',description:'Befehle dieses Servers verwenden',effect:'',kind:'bool',default:true,value,choices:[],min:0,max:1}]});
let absenceSettings={enabled:true,channel_id:'333333333333333333',ask_reason:true,ask_duration:true,log_in_chat:false,show_banner:true,panel_title:'',panel_text:'',sync_shifts:false,absent_role_id:null};
const absence=()=>({settings:absenceSettings,chat_log_customizable:false,chat_log_effective:false,banner_customizable:false,banner_effective:true,channels:[{id:'333333333333333333',name:'abmeldungen'}],guild_name:guild.name,language:'de',entries:[],entries_total:0,active:[],stats:{total:0,users:0,active:0,started_7d:0,returned:0,expired:0},users:[],audit:[],audit_total:0,delivery:[],chat_delivery:[],panel:null,members:{},server_time:1800000000});
let ownership={guild_id: guild.id,guild_name:guild.name,owner:{id:guild.owner_id,name:"Bisheriger Inhaber"},discord_owner:{id:guild.owner_id,name:"Discord Inhaber"},version:0};
const transferGroups=[{id:'settings.db/settings',label:'Befehle',rows:1,fields:[{key:'prefix',label:'Präfix'},{key:'channel_id',label:'Kanal'}]},{id:'settings.db/levels',label:'XP',personal:true,rows:1,fields:[{key:'xp',label:'XP'}]}];
let transferFiles=[],revokedCodes=[];
const getTransfer=(source)=>{if(source.file_text)source={file:JSON.parse(source.file_text)};if(revokedCodes.includes(source.code)||revokedCodes.includes(source.file?.code)){const error=new Error('Gelöscht');error.status=410;throw error;}return {groups:transferGroups,file:transferFiles[0]}};
const transferApi={getTransferCatalog:async(_gid,users)=>{if(window.testDelayExport) await new Promise(resolve=>{window.testFinishExport=resolve;});return {groups:transferGroups.filter(group=>users||!group.personal)};},getTransferLibrary:()=>({files:transferFiles}),createTransfer:(_gid,data)=>{const item={id:'a'.repeat(32),code:data.with_code?'CT-SYNTHETIC-CODE':null,label:data.label,created_at:1800000000,bytes:1024};transferFiles=[item];return item;},getTransferFile:(_gid,id)=>({format:'cloudtix-config-v2',id,code:transferFiles[0]?.code,config:{synthetic:true}}),deleteTransfer:(_gid,id)=>{revokedCodes.push(transferFiles.find(file=>file.id===id)?.code);transferFiles=transferFiles.filter(file=>file.id!==id);return {};},resolveTransfer:(_gid,source)=>getTransfer(source),planTransfer:(_gid,data)=>{getTransfer(data.source);return {references:[{id:'555555555555555555',kind:'channels',name:'Support alt',type:0,contexts:['Tickets.channel_id'],target_id:data.auto_ai?'666666666666666666':null,method:data.auto_ai?'ai':'manual'}],targets:{channels:[{id:'666666666666666666',name:'Support neu',type:0}],roles:[]},ai_state:data.auto_ai?'used':'not_requested',notice:''}},applyTransfer:(_gid,data)=>{getTransfer(data.source);return {rows_written:1,databases_written:1,errors:[]}}};
const queue={
  enabled:true, module_enabled:true, room_name:"Support", channel_id:"501",
  voice_channels:[{id:"501",name:"Support",can_join:true,can_speak:true},{id:"502",name:"Wartebereich",can_join:true,can_speak:true}],
  notify_channel_id:"500", text_channels:[{id:"500",name:"allgemein",can_send:true}],
  categories:[{id:"800",name:"Support"}], roles:Array.from({length:10},(_,i)=>({id:String(600+i),name:"Team "+i})),
  schedule_enabled:true, opening_hours:{"0":[{start:"08:00",end:"18:00"}]}, timezone:"Europe/Berlin",
  opening:{is_open:true},runtime:{state:"idle",dependencies_ready:true},waiting:[],audio:{},premium:true,banner_customizable:true
};
const notifySettings={
  user_dm_enabled:false,staff_dm_enabled:false,user_delay:300,staff_delay:300,
  user_cooldown:3600,staff_cooldown:3600,quiet_enabled:false,quiet_start:22,quiet_end:8
};
const editorApi={
  getTicketNotify:()=>({settings:structuredClone(notifySettings),pending:{user:1,staff:0}}),
  saveTicketNotify:async(_id,change)=>{
    if(window.pauseReminder)await new Promise(resolve=>{window.resumeReminder=resolve});
    if(window.failReminder)throw Error('Synthetic reminder failure');
    return {settings:structuredClone(Object.assign(notifySettings,change))};
  },
  getCustomCommands:()=>({commands:[],premium:false,limit:3}),
  getInvites:()=>{
    if(window.failInvites)throw Error('Synthetic invite refresh failure');
    return {data:Array.from({length:20},(_,i)=>({user_id:String(1000+i)+'123456789012345',total:120024-i,left:100,fake:25,rejoin:3}))};
  },
  getAutoReact:()=>({triggers:[{trigger:'Legacy',emojis:'✋'}]}),
  updateAutoReact:()=>({status:'success'}),
  planDashboardAi:()=>{
    if(window.failPlanning)throw Error('Anfrage vorübergehend nicht möglich.');
    return {plan_id:'synthetic-plan',reply:'Prüfe die Änderung.',expires_in:300,
      operations:window.testProposal || [{type:'set_module',module:'antinuke',enabled:true}]};
  },
  applyDashboardAi:()=>({applied:window.testProposal || [{type:'set_module',module:'antinuke',enabled:true}],count:window.testProposal?.length || 1}),
  executeDashboardAiCall:()=>({}),
  discordControl:()=>({
    channels:[{id:'333333333333333333',name:'kontrollen'}],
    roles:[{id:'444444444444444444',name:'Prüfteam'}],
    settings:{enabled:false,channel_id:null,team_role_ids:[],sticky_title:'',sticky_text:'',
      review_title:'',review_text:'',reaction_emoji_id:null},emojis:[],warning:''
  }),
  saveDiscordControl:(_,settings)=>{
    if (window.failReviewSave) throw Error('Speichern vorübergehend nicht möglich.');
    return {...editorApi.discordControl(),settings};
  },
  getRoles:()=>{
    if(window.failRoles)throw Error('Synthetic role lookup failure');
    return Array.from({length:12},(_,i)=>({id:String(i+901),name:'Rolle '+(i+1),position:12-i,color:0}));
  }
};
const queueApi={
  supportQueue:()=>structuredClone(queue),
  supportQueueSave:(_id,settings)=>structuredClone(Object.assign(queue,settings)),
  operationsState:()=>({actor_id:guild.owner_id,can_manage:true,manager:true,packages:[],members:{},specialties:[],appointment:[],bookings:[]})
};
let premiumSlots=[];
const rule=(key,label,description,threshold,unit,enabled,punishment,has_window=false)=>({key,label,description,threshold,threshold_label:unit,threshold_min:1,threshold_max:100,enabled,punishment,duration:10,window:10,has_window,defaults:{enabled:true,threshold,punishment,duration:10,window:10}});
const automod={enabled:true,warnings:[],ignored_roles:[],ignored_channels:[],rules:[rule('spam','Spam','Viele Nachrichten in kurzer Zeit',5,'Nachrichten',true,'mute',true),rule('invites','Einladungen','Links zu anderen Servern',1,'Einladung',true,'delete'),rule('mentions','Massen-Erwähnungen','Viele Mitglieder auf einmal gepingt',6,'Erwähnungen',true,'kick'),rule('emoji','Emoji-Flut','Zu viele Emojis in einer Nachricht',12,'Emojis',true,'warn'),rule('links','Links','Links zu fremden Seiten',2,'Links',false,'delete'),rule('caps','Großschreibung','Nachrichten fast nur in Großbuchstaben',18,'Zeichen',false,'mute')]};
const topic=(category_id,name)=>({category_id,name,emoji:'',staff_roles:[],button_style:2,discord_category_id:null,settings:{}});
const ticketPanels={open_tickets:3,premium_configurable:true,server:{},panels:[{panel_id:7,name:'Hilfe',channel_id:'333333333333333333',message_id:null,posted:false,panel_type:'button',embed_title:'Wobei brauchst du Hilfe?',embed_description:'Such dir ein Thema aus, dann öffnet sich dein Ticket.',ticket_questions:[],settings:{},categories:[topic(1,'Allgemeine Frage'),topic(2,'Mitglied melden'),topic(3,'Bewerbung')]}]};
const workspaceApi={
  getGuildHistory:()=>({members:[417,418,418,420,null,421,423,424,425,425,427,428]}),
  getBotStatus:()=>({latency:typeof window!=='undefined'&&window.testBotOffline?-1:42}),
  getAutomod:()=>structuredClone(automod),updateAutomod:(_id,draft)=>{for(const item of automod.rules)Object.assign(item,draft.rules?.[item.key]||{});return structuredClone(automod)},
  getTicketPanels:()=>structuredClone(ticketPanels),updateTicketPanel:(_id,_panel,value)=>{Object.assign(ticketPanels.panels[0],value);return {}},
};
${jailApi}
${eventsApi}
${socialApi}
${statsApi}
${roleModulesApi}
${botLookApi}
${honeypotApi}
${customBotApi}
${setupApi}
const known={
 ...eventsApi,...socialApi,...statsApi,
 ...jailApi,...honeypotApi,...customBotApi,
 ...workspaceApi,
 getMyPremium:()=>({premium:{premium:true,lifetime:true,slots:premiumSlots,server_time:Date.now()/1000,slot_cooldowns:[]}}),
 premiumCodeServers:()=>({servers:[guild]}),
 getBoostPremium:()=>({plans:[],orders:[],enabled:false}),
 getServerPremium:()=>({guild_name:guild.name,active:true,assigned:true,slot_no:1,runtime:true,branding:{effective:true,customizable:true}}),
 assignPremiumSlot:async id=>{
   if(window.rejectAssignment)throw Error('Rejected');
   premiumSlots=[{slot_no:1,guild_id:id,guild_name:guild.name,premium_active:true,assigned_at:Date.now()/1000}];
   return {guild_name:guild.name,slot_no:1};
 },
 ...editorApi,...queueApi,...transferApi,...(typeof window!=='undefined'&&['/autorole','/reactionroles'].some(end=>location.pathname.endsWith(end))?roleModulesApi:{}),setAntiNukeThreshold:(_id,key,value)=>{if(window.testThresholdFail)throw Error('Synthetic threshold failure');if(key!=='chdl')throw Error('Wrong protection area');antiThreshold={...value};return {result:'Schwelle gespeichert.'}},getGuildOwnership:()=>ownership,transferGuildOwnership:(_gid,id,version)=>{if(version!==ownership.version)throw Error("Stale version");ownership={...ownership,owner:{id,name:"Neuer Inhaber"},version:version+1};return {...ownership,dm_sent:false}},searchMembers:()=>({members:[]}),listGuilds:()=>[guild],getAntiNuke:anti,updateAntiNuke:(_id,patch)=>{antiEnabled=patch.status;return anti()},setAntiNukeModule:(_id,_key,next)=>{if(window.testAntiFail)throw new Error('Synthetic save failure');antiAreaEnabled=next;return anti()},backupList:backups,backupRestore:(_guild,id,options)=>{backupResult={kennung:id,bericht:{erstellt:{rollen:1,kategorien:1,kanaele:1},aufgefrischt:{rollen:1,kanaele:2},fehler:[]}};return {status:'gestartet'}},getGuildDetails:()=>guild,getAdminConfig:()=>({maintenance_mode:false,global_notification:null}),getOwnAccess:()=>({user_id:'${uid}',is_owner:false,is_configured_owner:typeof window!=='undefined'&&localStorage.getItem('testConfiguredOwner')==='yes',roles:[]}),getBotSettings:()=>({settings:[]}),getDashboardAiAccess:()=>({allowed:typeof window!=='undefined'&&window.location.pathname.endsWith('/ai'),key_configured:true}),getGuildModuleStates:()=>({modules:{automod:true,antinuke:true,verification:true,logging:true,honeypot:false,leveling:true,tickets:true,welcome:false,music:true,absences:true}}),getGuildModuleState:()=>({enabled:moduleEnabled}),setGuildModuleState:(_id,_key,next)=>{moduleEnabled=next;return {enabled:next}},getGuildBehaviour:behavior,updateGuildBehaviour:(_id,patch)=>{value=patch.test_setting;return behavior()},updatePrefix:()=>({}),getModuleStatus:()=>({prefix:'?',active_count:8,total_count:32,completion:25,modules:[{key:'tickets',configured:true,enabled:true,label:'Tickets',entries:12,path:'tickets'}],guild:{...guild,category_count:5,bot_joined_at:1795000000,bot_count:3,boost_level:0,boost_count:0,verification_level:'medium',created_at:1700000000}}),getGuildActivity:(_id,days)=>{const mode=typeof window==='undefined'?'normal':window.testActivityMode;if(mode==='error')throw new Error('Synthetic activity unavailable');const daily=Array.from({length:days},(_,i)=>mode==='empty'?0:mode==='gap'&&i===2?null:4+i%8);const total=daily.reduce((sum,v)=>sum+(v||0),0),messages=Math.round(total*.72);return {days:Array.from({length:days},(_,i)=>new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10)),daily,total,types:total?[{label:'Nachrichten',count:messages},{label:'Befehle',count:total-messages}]:[],commands:total?[{command:'help',uses:17}]:[],complete:true}},getGuildSupportCases:()=>({pending_count:0}),getAbsences:absence,updateAbsences:(_id,patch)=>{absenceSettings={...absenceSettings,...patch};return absence()},getComposeEmojis:()=>({emojis:[]})};
Object.assign(known,setupOverrides());
if(typeof window!=='undefined'&&['/settings','/design'].some(end=>location.pathname.endsWith(end)))Object.assign(known,botLookApi);
export const api=new Proxy(known,{get(target,key){if(key==='then')return undefined;return async(...args)=>{if(typeof window!=='undefined'){(window as any).testCalls??=[];(window as any).testCalls.push({method:key,args})}return key in target?target[key](...args):{};};}});
`);
fs.writeFileSync(path.join(fixture, 'app/[[...route]]/page.tsx'), `'use client';
import {usePathname} from 'next/navigation';import {useMemo,useState} from 'react';
import {FleetDialog} from '@/components/dashboard/fleet-dialog';
function SharedDialog(){
 const [open,setOpen]=useState(false);
 return <><button onClick={()=>setOpen(true)}>Prüfdialog öffnen</button>{open &&
   <FleetDialog onClose={()=>setOpen(false)} labelledBy="overlay-check">
     <h2 id="overlay-check">Dialogtest</h2>
     <button onClick={()=>setOpen(false)}>Schließen</button>
   </FleetDialog>}</>;
}
import {DiscordControlPanel} from '@/components/dashboard/discord-control-panel';
import {TicketNotifyPanel} from '@/components/dashboard/ticket-notify-panel';
import {CustomCommandsPanel} from '@/components/dashboard/custom-commands-panel';
import InvitePage from '@/app/dashboard/guild/[guildId]/invites/page';
import DashboardAiPage from '@/app/dashboard/guild/[guildId]/ai/page';
import AutoReactPage from '@/app/dashboard/guild/[guildId]/autoreact/page';
import {AutoroleWorkspace} from '@/components/dashboard/autorole/autorole-workspace';import {RolePanelsWorkspace} from '@/components/dashboard/role-panels/role-panels-workspace';import {MultiRolePicker} from '@/components/dashboard/pickers';
function PickerSample({guildId}){const [value,setValue]=useState([]);return <MultiRolePicker guildId={guildId} placeholder="Mitgliederrollen auswählen" maxSelected={10} value={value} onChange={setValue}/>;}
import {SupportQueuePanel} from '@/components/dashboard/support-queue-panel';
import {OwnershipTransferPanel} from '@/components/dashboard/ownership-transfer-panel';
import Layout from '@/app/dashboard/layout';import Overview from '@/app/dashboard/guild/[guildId]/page';
import {GuildModuleStatus} from '@/components/dashboard/guild-module-status';import {GuildTabFrame} from '@/components/dashboard/guild-tab-frame';import {GuildStatusNotice} from '@/components/dashboard/guild-status-notice';import {AutomodPanel} from '@/components/dashboard/automod-panel';import {TicketHub} from '@/components/dashboard/ticket-hub';
import {PremiumPanel} from '@/components/dashboard/premium-panel';
import {ServerPremiumPanel} from '@/components/dashboard/server-premium-panel';
import {ServerHomeHeader} from '@/components/dashboard/server-home';import {GuildGrid} from '@/components/dashboard/guild-grid';import {SettingsWorkspace} from '@/components/dashboard/settings/settings-workspace';import {DesignWorkspace} from '@/components/dashboard/design/design-workspace';
import {SetupWorkspace} from '@/components/dashboard/setup/setup-workspace';import {StatsWorkspace} from '@/components/dashboard/server-stats/stats-workspace';import {VanityWorkspace} from '@/components/dashboard/vanity/vanity-workspace';import {SocialWorkspace} from '@/components/dashboard/social/social-workspace';import {BoosterWorkspace} from '@/components/dashboard/booster-workspace';import {InviteLogWorkspace} from '@/components/dashboard/invite-log-workspace';import {CustomBotWorkspace} from '@/components/dashboard/custom-bot/custom-bot-workspace';import {JailWorkspace} from '@/components/dashboard/jail-workspace';import {CloudyProvider} from '@/components/cloudy/cloudy-provider';import {HoneypotWorkspace} from '@/components/dashboard/honeypot/honeypot-workspace';import {AntiNukePanel} from '@/components/dashboard/antinuke-panel';import {BackupPanel} from '@/components/dashboard/backup-panel';import {AbsencesPanel} from '@/components/dashboard/absences-panel';import {DashboardTabFrame} from '@/components/dashboard/dashboard-page-header';
const guild={id:'${gid}',name:'CloudTIX Testgemeinschaft',icon:null,owner_id:'${uid}',member_count:428,channel_count:24,role_count:16};
const paramsOf={};
export default function Page(){const route=usePathname();const id=route.split('/')[3]||'${gid}';const params=paramsOf[id]??=Promise.resolve({guildId:id});
if(route==='/dashboard/transfer')return <Layout><OwnershipTransferPanel/></Layout>;
if(route==='/public-check')return <div id="public-sample"><h1>Öffentliche Seite</h1><button>Öffentliche Aktion</button></div>;
if(route==='/dashboard/admin')return <Layout><DashboardTabFrame title="Administration" description="Unveränderte Testseite"><button>Admin-Aktion</button><SharedDialog/></DashboardTabFrame></Layout>;
if(route==='/dashboard/premium')return <Layout><DashboardTabFrame title="Premium" description="Test"><PremiumPanel/></DashboardTabFrame></Layout>;
if(route.endsWith('/premium'))return <Layout><ServerPremiumPanel guildId={id}/></Layout>;
if(route==='/dashboard/guilds')return <Layout><div className="sh-home"><ServerHomeHeader inviteUrl="https://discord.com"/><GuildGrid connected={[{...guild,id:'666666666666666666',name:'Größte Community',hasBot:true,owner:true,memberCount:900},{...guild,banner:"abcdef0123456789abcdef0123456789",hasBot:true,owner:true,memberCount:428}]} missing={[{id:'444444444444444444',name:'Zweite Community',icon:null,hasBot:false,owner:true,memberCount:76}]} inviteUrl="https://discord.com/oauth2/authorize?client_id=1"/></div></Layout>;
return <Layout><div className="cloudtix-workspace-guild-content ct-guild-arrival space-y-6"><GuildStatusNotice/><GuildModuleStatus guildId={id} initialStates={{verification:true}}><GuildTabFrame guildId={id}>{route.endsWith('/custom-bot')?<CustomBotWorkspace guildId={id}/>:route.endsWith('/setup')?<SetupWorkspace guildId={id}/>:route.endsWith('/booster')?<BoosterWorkspace guildId={id}/>:route.endsWith('/server-stats')?<StatsWorkspace guildId={id}/>:route.endsWith('/vanityroles')?<VanityWorkspace guildId={id}/>:route.endsWith('/notify')?<SocialWorkspace guildId={id}/>:route.endsWith('/tracking')?<InviteLogWorkspace guildId={id}/>:route.endsWith('/honeypot')?<CloudyProvider><HoneypotWorkspace guildId={id}/></CloudyProvider>:route.endsWith('/ai')?<DashboardAiPage params={params}/>:route.endsWith('/discord-control')?<DiscordControlPanel guildId={id}/>:route.endsWith('/invites')?<InvitePage params={params}/>:route.endsWith('/autoreact')?<AutoReactPage params={params}/>:route.endsWith('/design')?<DesignWorkspace guildId={id}/>:route.endsWith('/overlay-check')?<SharedDialog/>:route.endsWith('/autorole')?<AutoroleWorkspace guildId={id}/>:route.endsWith('/reactionroles')?<RolePanelsWorkspace guildId={id}/>:route.endsWith('/multi-picker')?<PickerSample guildId={id}/>:route.endsWith('/ticket-notify')?<TicketNotifyPanel guildId={id}/>:route.endsWith('/custom-commands')?<CustomCommandsPanel guildId={id} prefix=">"/>:route.endsWith('/supportqueue')?<SupportQueuePanel key={id} guildId={id}/>:route.endsWith('/transfer')?<OwnershipTransferPanel guildId={id}/>:route.endsWith('/jail')?<JailWorkspace guildId={id}/>:route.endsWith('/antinuke')?<AntiNukePanel guildId={id}/>:route.endsWith('/backup')?<BackupPanel guildId={id}/>:route.endsWith('/verification/pull')?<p data-module-check>Freigeschaltete Testkonfiguration</p>:route.endsWith('/automod')?<AutomodPanel guildId={id}/>:route.endsWith('/tickets')?<TicketHub guildId={id}/>:route.endsWith('/settings')?<SettingsWorkspace guildId={id}/>:route.endsWith('/absences')?<AbsencesPanel guildId={id}/>:<Overview params={params}/>}</GuildTabFrame></GuildModuleStatus></div></Layout>}
`);
let browser, server, log = '';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const socket = require('node:net').createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
  server = spawn(process.execPath, [path.join(dashboard, 'node_modules/next/dist/bin/next'), 'dev', fixture, '--webpack', '-H', '127.0.0.1', '-p', String(port)], { cwd: fixture, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', value => log += value); server.stderr.on('data', value => log += value);
  const base = 'http://127.0.0.1:' + port;
  let ready = false, broken = 0;
  for (let i = 0; i < 100; i++) { try { const answer = await fetch(base + '/public-check', { signal: AbortSignal.timeout(1500) }); if (answer.ok) { ready = true; break; } if (answer.status === 500 && ++broken > 3) break; } catch {} await pause(500); }
  assert(ready, log.slice(-2500));
  browser = await chromium.launch({ ...(fs.existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium' } : {}), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  let nativeDialogs=0;page.on('dialog',async dialog=>{nativeDialogs++;await dialog.dismiss();});
  const errors = []; page.on('pageerror', error => { errors.push(error.message); console.error(JSON.stringify({browser_error:error.message,stack:error.stack,url:page.url()})); });
  let ownershipSession=false;
  await page.route('**/api/**', route => route.fulfill({ json: ownershipSession && new URL(route.request().url()).pathname === '/api/auth/session' ? {user:{id:uid,name:'Alex Beispiel'},expires:'2099-01-01'} : { emojis: [], user_id: uid, role_ids: [] } }));
  await page.addInitScript(() => { localStorage.setItem('language', 'de'); localStorage.setItem('cloudtix.cloudy.setup-curtain.222222222222222222.111111111111111111', 'seen'); });
  const only = process.env.CHECK_ONLY;
  if (!only || only === 'custom-bot') await checkCustomBot(page, base, gid);
  if (only === 'custom-bot') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"custom-bot":true}'); return; }
  if (!only || only === 'bot-look') await checkBotLook(page, base, gid);
  if (only === 'bot-look') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"bot-look":true}'); return; }
  if (!only || only === 'stats') await checkStats(page, base, gid);
  if (only === 'stats') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"stats":true}'); return; }
  if (!only || only === 'roles') await checkRoleModules(page, base, gid);
  if (only === 'roles') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"roles":true}'); return; }
  if (!only || only === 'setup') await checkSetup(page, base, gid, uid);
  if (only === 'setup') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"setup":true}'); return; }
  if (!only || only === 'social') await checkSocial(page, base, gid);
  if (only === 'social') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"social":true}'); return; }
  if (!['jail', 'honeypot', 'rest'].includes(only)) await checkEvents(page, base, gid);
  if (only === 'events') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"events":true}'); return; }
  if (!['honeypot', 'rest'].includes(only)) await checkJail(page, base, gid);
  if (process.env.CHECK_ONLY === 'jail') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"jail":true}'); return; }
  if (only !== 'rest') await checkHoneypot(page, base, gid);
  if (process.env.CHECK_ONLY === 'honeypot') { assert.deepEqual(errors, []); assert.equal(nativeDialogs, 0); console.log('{"honeypot":true}'); return; }
  await page.goto(base + '/dashboard/guild/' + gid); await page.locator('.cloudtix-workspace-stat').first().waitFor();
  assert.equal(await page.getByRole('link',{name:'Übertragung',exact:true}).count(),0,'ordinary users see no transfer navigation');
  const typography = await page.locator('#dashboard-tab-title').evaluate(e => ({ size: parseFloat(getComputedStyle(e).fontSize), weight: getComputedStyle(e).fontWeight, text: e.textContent }));
  assert(typography.size <= 56, JSON.stringify(typography)); assert.equal(typography.weight, '650'); assert.match(typography.text, /^Willkommen zurück/);
  await page.getByText('Auf CloudTIX Testgemeinschaft warten 3 offene Tickets.',{exact:true}).waitFor();
  assert.equal(await page.locator('.ct-hero [data-cloudy-seat]').count(),1);
  assert.equal(await page.locator('.ct-status-notice').count(),0,'a healthy bot needs no notice');
  // 16 % transparent sidebar, and the sky really loads behind it.
  assert.equal(await page.locator('#cloudtix-workspace-navigation').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(14, 14, 15, 0.84)');
  const sky=await page.locator('.ct-workspace-sky').evaluate(e=>getComputedStyle(e).backgroundImage.match(/images[^"]+webp/)[0]);
  assert.equal((await page.request.get(base+'/'+sky)).status(),200);
  const chart = page.locator('.ct-overview-activity svg[role="img"]'); await chart.waitFor();
  const mainWidth = await page.locator('.ct-overview-activity > section').first().evaluate(e => e.getBoundingClientRect().width);
  const secondaryWidth = await page.locator('.ct-overview-activity > section').last().evaluate(e => e.getBoundingClientRect().width);
  assert(mainWidth > secondaryWidth * 1.5);
  assert(await chart.evaluate(e => e.getBoundingClientRect().height >= 240));
  await page.evaluate(() => document.fonts.load('450 40px "CloudTIX Workspace"'));
  assert(await page.evaluate(() => document.fonts.check('450 40px "CloudTIX Workspace"')));
  assert((await page.locator('#dashboard-tab-title').evaluate(e => getComputedStyle(e).fontFamily)).includes('CloudTIX Workspace'));
  assert.equal(await page.locator('.ct-metric').count(), 4);
  assert.equal(await page.locator('.ct-metric').first().locator('.ct-metric-bars i').count(), 11, 'days without a measurement draw no bar');
  assert.equal(await page.locator('.ct-activity-ring circle').count(), 2);
  assert.equal(await page.locator('.ct-weekdays > div').count(), 7);
  await chart.focus(); await page.keyboard.press('Home');
  await page.waitForFunction(() => document.querySelector('.ct-chart-point-value')?.textContent.includes('4'));
  const firstPoint = await page.locator('.ct-chart-point-value').textContent();
  await page.keyboard.press('ArrowRight');
  assert.notEqual(await page.locator('.ct-chart-point-value').textContent(), firstPoint);
  await page.locator('.ct-activity-trend').getByRole('button', { name:'7 Tage', exact:true }).click();
  await page.waitForFunction(() => document.querySelector('.ct-workspace-chart svg')?.getAttribute('aria-label')?.includes('7 Werte'));
  await page.evaluate(() => { window.testActivityMode='empty'; });
  await page.locator('.ct-activity-trend').getByRole('button', {name:'90 Tage',exact:true}).click();
  await page.getByText('In diesem Zeitraum wurde noch keine Aktivität erfasst.',{exact:true}).first().waitFor();
  assert.equal(await page.locator('.ct-workspace-chart').count(),0);
  await page.evaluate(() => { window.testActivityMode='gap'; });
  await page.locator('.ct-activity-trend').getByRole('button', {name:'30 Tage',exact:true}).click();
  await chart.waitFor(); await chart.focus(); await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await page.getByText('keine Messung',{exact:true}).waitFor();
  assert.equal((await page.locator('.ct-workspace-chart .dashboard-chart-line').getAttribute('d')).match(/M/g).length,2);
  await page.evaluate(() => { window.testActivityMode='error'; });
  await page.locator('.ct-activity-trend').getByRole('button', {name:'7 Tage',exact:true}).click();
  await page.getByText('Aktivität konnte nicht geladen werden.',{exact:true}).first().waitFor();
  await page.evaluate(() => { window.testActivityMode='normal'; });
  await page.locator('.ct-activity-trend').getByRole('button', {name:'30 Tage',exact:true}).click();
  await chart.waitFor();

  await page.getByRole('button', { name: 'Benachrichtigungen', exact: true }).click();
  await page.getByText('Keine neuen Benachrichtigungen', { exact: true }).waitFor(); await page.keyboard.press('Escape');
  const collapse = page.getByRole('button', { name: /(Seitenleiste|Sidebar) einklappen/ });
  await collapse.click(); await page.waitForFunction(() => document.querySelector('.cloudtix-workspace-navigation').getBoundingClientRect().width < 100);
  await page.getByRole('button', { name: /(Seitenleiste|Sidebar) ausklappen/ }).click();
  // The search field sits in the top bar and only offers pages of this server's navigation.
  const sidebar = page.locator('#cloudtix-workspace-navigation');
  await page.keyboard.press('/');
  const navSearch = page.getByRole('textbox', { name: 'Seiten und Server suchen' });
  assert(await navSearch.evaluate(node => node === document.activeElement));
  await navSearch.fill('gefangnis');
  await page.getByRole('button', { name: /Jail/ }).last().waitFor();
  await page.keyboard.press('Escape'); await navSearch.fill(''); await page.keyboard.press('Escape');
  await sidebar.getByRole('link', { name: /^Verifizierung/ }).first().hover();
  await sidebar.getByRole('button', { name: 'Verifizierung anheften', exact: true }).first().click();
  await page.locator('.cloudtix-workspace-favorites').getByRole('link', { name: /Verifizierung/ }).waitFor();
  for (const area of ['Sicherheit', 'Support & Team']) {
    await sidebar.getByRole('button', { name: new RegExp('^' + area + ': \\d+ weitere anzeigen$') }).click();
    await sidebar.getByRole('button', { name: area + ': weniger anzeigen', exact: true }).waitFor();
  }
  await sidebar.getByRole('link', { name: /^Jail/ }).waitFor();
  assert.equal(await sidebar.getByRole('link', { name: 'AutoMod, an', exact: true }).count(), 1);
  assert.equal(await sidebar.getByRole('link', { name: 'Honeypot, aus', exact: true }).count(), 1);
  await page.goto(base + '/dashboard/guild/' + gid + '/verification/pull');
  await page.locator('[data-module-check]').waitFor();
  assert.equal(await page.locator('.cloudtix-workspace-nav-link[aria-current="page"]').count(), 1);
  const moduleToggle = page.locator('.ct-module-status input[type="checkbox"]');
  const confirmation=page.getByRole('alertdialog');
  const moduleWrites=()=>page.evaluate(()=>(window.testCalls||[]).filter(c=>c.method==='setGuildModuleState').length);
  // The server already draws the switch; it answers once the page has started in the browser.
  await page.waitForFunction(() => window.testCalls?.length > 0);
  const writesBefore=await moduleWrites();
  await moduleToggle.click();await confirmation.waitFor();
  assert.equal(await moduleWrites(),writesBefore,'no module write before confirmation');
  assert(await moduleToggle.isChecked());
  assert(await confirmation.getByRole('button',{name:'Abbrechen',exact:true}).evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Escape');assert.equal(await confirmation.count(),0);
  assert(await moduleToggle.isChecked());
  assert(await moduleToggle.evaluate(e=>e===document.activeElement));
  await moduleToggle.click();await confirmation.getByRole('button',{name:'Abbrechen',exact:true}).click();
  assert.equal(await moduleWrites(),writesBefore);
  await moduleToggle.click();await confirmation.waitFor();
  await page.evaluate(url=>history.pushState(null,'',url),base+'/dashboard/guild/'+gid+'/settings');
  await page.getByRole('heading',{name:'Einstellungen',exact:true}).waitFor();
  assert.equal(await confirmation.count(),0,'route changes cancel pending confirmation');
  assert.equal(await moduleWrites(),writesBefore);
  await page.evaluate(url=>history.pushState(null,'',url),base+'/dashboard/guild/'+gid+'/verification/pull');
  await page.locator('[data-module-check]').waitFor();
  await moduleToggle.click();await confirmation.getByRole('button',{name:'Ausschalten',exact:true}).click();
  await page.getByRole('heading', {name:'Modul deaktiviert', exact:true}).waitFor();
  assert.equal(await page.locator('[data-module-check]').count(), 0);
  // Native history navigation updates Next's pathname without replacing the
  // persistent guild layout. A keyed tab frame must not reset module snapshots.
  await page.evaluate(url => history.pushState(null, '', url), base + '/dashboard/guild/' + gid + '/settings');
  await page.getByRole('heading', {name:'Einstellungen',exact:true}).waitFor();
  await page.evaluate(url => history.pushState(null, '', url), base + '/dashboard/guild/' + gid + '/verification/pull');
  await page.waitForTimeout(100);
  assert.equal(await moduleToggle.isChecked(), false, 'navigation must retain the disabled module snapshot');
  assert.equal(await page.locator('[data-module-check]').count(), 0);
  await moduleToggle.check();
  await page.locator('[data-module-check]').waitFor();
  await page.waitForFunction(() => window.testCalls.some(c => c.method === 'setGuildModuleState' && c.args[2] === false) && window.testCalls.some(c => c.method === 'setGuildModuleState' && c.args[2] === true));
  await page.goto(base+'/dashboard/guild/'+gid+'/antinuke');
  const master=page.getByRole('switch',{name:'Anti-Nuke aktivieren',exact:true});
  const area=page.getByRole('switch',{name:'Kanäle schützen',exact:true});
  await master.waitFor();await area.click();await confirmation.waitFor();
  assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method==='setAntiNukeModule').length),0);
  await confirmation.getByRole('button',{name:'Abbrechen',exact:true}).click();
  assert.equal(await area.getAttribute('aria-checked'),'true');
  await area.click();await confirmation.getByRole('button',{name:'Ausschalten',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Kanäle schützen"]').getAttribute('aria-checked')==='false');
  const areaCalls=await page.evaluate(()=>window.testCalls.filter(c=>c.method==='setAntiNukeModule').length);
  await area.click();await page.waitForFunction(()=>document.querySelector('[aria-label="Kanäle schützen"]').getAttribute('aria-checked')==='true');
  assert.equal(await confirmation.count(),0,'enabling needs no confirmation');
  assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method==='setAntiNukeModule').length),areaCalls+1);
  await page.evaluate(()=>{window.testAntiFail=true});
  await area.click();await confirmation.getByRole('button',{name:'Ausschalten',exact:true}).click();
  await page.waitForFunction(()=>window.testCalls.filter(c=>c.method==='setAntiNukeModule').length>=3);
  assert.equal(await area.getAttribute('aria-checked'),'true','failed save must keep enabled state');
  await page.evaluate(()=>{window.testAntiFail=false});
  await master.click();await confirmation.getByRole('heading',{name:'Anti-Nuke ausschalten?',exact:true}).waitFor();
  await confirmation.getByRole('button',{name:'Ausschalten',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Anti-Nuke aktivieren"]').getAttribute('aria-checked')==='false');
  assert.equal(await confirmation.count(),0);
  await master.click();await page.waitForFunction(()=>document.querySelector('[aria-label="Anti-Nuke aktivieren"]').getAttribute('aria-checked')==='true');
  const thresholdDisclosure=page.getByRole('button',{name:'Kanäle schützen: Erweiterte Schwellen',exact:true});
  await thresholdDisclosure.click();
  assert.equal(await thresholdDisclosure.getAttribute('aria-expanded'),'true');
  assert((await thresholdDisclosure.locator('svg').evaluate(e=>getComputedStyle(e).transitionDuration)).includes('0.32s'));
  const customThreshold=page.getByRole('switch',{name:'Kanäle schützen: Erweitert aktivieren',exact:true});
  await customThreshold.click();
  const thresholdWrites=()=>page.evaluate(()=>window.testCalls.filter(c=>c.method==='setAntiNukeThreshold'));
  assert.equal((await thresholdWrites()).length,0,'draft changes must wait for Save');
  const allowedActions=page.getByRole('spinbutton',{name:'Kanäle schützen: Erlaubte Aktionen',exact:true});
  await allowedActions.fill('2');
  await page.getByRole('combobox',{name:'Kanäle schützen: Zeitfenster',exact:true}).click();
  await page.getByRole('option',{name:'2 Min.',exact:true}).click();
  const saveThreshold=page.getByRole('button',{name:'Schwelle speichern',exact:true});
  await saveThreshold.click();
  await page.waitForFunction(()=>window.testCalls.some(c=>c.method==='setAntiNukeThreshold'));
  assert.deepEqual((await thresholdWrites())[0].args,[gid,'chdl',{advanced:true,limit:2,window_seconds:120}]);
  await page.getByText('Ab der 3. passenden Aktion innerhalb von 2 Min. greift die bestehende Schutzaktion.',{exact:true}).waitFor();
  await thresholdDisclosure.click();
  await page.waitForFunction(()=>document.querySelector('#antinuke-threshold-chdl')?.getBoundingClientRect().height===0);
  await thresholdDisclosure.click();await allowedActions.waitFor();assert.equal(await allowedActions.inputValue(),'2');
  await allowedActions.fill('2.5');assert(await saveThreshold.isDisabled());
  await allowedActions.fill('3');
  await page.evaluate(()=>{window.testThresholdFail=true});await saveThreshold.click();
  await page.getByText('Synthetic threshold failure',{exact:true}).waitFor();
  assert((await thresholdDisclosure.textContent()).includes('Mehr als 2 / 2 Min.'));
  await page.evaluate(()=>{window.testThresholdFail=false});await saveThreshold.click();
  await page.getByText('Ab der 4. passenden Aktion innerhalb von 2 Min. greift die bestehende Schutzaktion.',{exact:true}).waitFor();
  await customThreshold.click();await saveThreshold.click();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Kanäle schützen: Erweiterte Schwellen"]')?.textContent.includes('Sofortschutz'));
  await page.goto(base+'/dashboard/guild/'+gid+'/antinuke?lang=en');
  await page.locator('.cloudtix-security-master [role="switch"]').click();
  await confirmation.getByRole('heading',{name:'Disable Anti-Nuke?',exact:true}).waitFor();
  await page.evaluate(()=>{document.documentElement.dataset.theme='light'});
  const modalColor=await confirmation.evaluate(e=>getComputedStyle(e).backgroundColor);
  assert.equal(modalColor,'rgb(255, 255, 255)');
  await confirmation.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  await page.locator('.cloudtix-security-master [role="switch"]').click();await confirmation.waitFor();
  assert(await confirmation.evaluate(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight}));
  await page.keyboard.press('Escape');await page.setViewportSize({width:1440,height:1000});
  await page.goto(base + '/dashboard/guild/' + gid + '/backup');
  await page.getByRole('button',{name:'Wiederherstellen',exact:true}).click();
  const restoreDialog=page.getByRole('dialog');
  assert(await restoreDialog.getByRole('radio',{name:/Auffüllen/}).isChecked());
  assert(await restoreDialog.getByRole('checkbox',{name:'Berechtigungen auffrischen',exact:true}).isChecked());
  await restoreDialog.getByRole('button',{name:'Auffüllen starten',exact:true}).click();
  await page.waitForFunction(()=>window.testCalls.some(c=>c.method==='backupRestore'&&c.args[2].modus==='auffuellen'&&c.args[2].alles_loeschen===false&&c.args[2].rechte_auffrischen===true));
  await page.getByRole('heading',{name:/Ergebnis der Wiederherstellung/}).waitFor();
  await page.evaluate(()=>{window.testFillSupported=false;});
  await page.getByRole('button',{name:'Sicherungen neu laden',exact:true}).click();
  await page.getByRole('button',{name:'Wiederherstellen',exact:true}).click();
  await restoreDialog.getByRole('alert').waitFor();
  assert(await restoreDialog.getByRole('button',{name:'Auffüllen starten',exact:true}).isDisabled());
  await page.keyboard.press('Escape');
  assert.equal(await restoreDialog.count(),0);
  ownershipSession=true;
  await page.goto(base + '/dashboard/premium');
  await page.locator('.px-slots').waitFor();
  await page.setViewportSize({width:360,height:800});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('.px-primary').click();
  const picker=page.locator('dialog.px-dialog');
  await picker.locator('button[aria-pressed]').first().click();
  await page.evaluate(()=>window.rejectAssignment=true);
  await picker.getByRole('button',{name:/Premium zuweisen/}).click();
  await picker.getByRole('alert').waitFor();
  assert.equal(await page.locator('.px-confirm').count(),0);
  await page.evaluate(()=>window.rejectAssignment=false);
  await picker.getByRole('button',{name:/Premium zuweisen/}).click();
  await page.locator('.px-confirm').waitFor();
  await page.locator('[data-recent=true]').waitFor();
  assert.equal(await page.locator('.px-slots li').count(),3);
  await page.locator('.px-slots button').first().click();
  await picker.waitFor();await page.keyboard.press('Escape');
  await page.goto(base + '/dashboard/guild/'+gid+'/premium');
  await page.locator('.px-pass').waitFor();
  assert.equal(await page.locator('.px-feature').count(),6);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1440,height:1000});
  await page.route('https://cdn.discordapp.com/banners/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"/>'}));
  ownershipSession=false;
  await page.goto(base + '/dashboard/guilds'); await page.locator('.ct-server-tile').first().waitFor();
  await page.locator('.sh-cover').waitFor();
  const search = page.getByRole('textbox', { name: 'Server nach Name oder ID suchen' });
  await search.fill('Zweite'); assert.equal(await page.locator('.ct-server-tile').count(), 1);
  await page.getByRole('button', { name: 'Suche löschen', exact: true }).click(); assert.equal(await page.locator('.ct-server-tile').count(), 2);
  await page.getByRole('button',{name:'Verfügbar',exact:true}).click();
  assert.equal(await page.locator('.ct-server-tile').count(),1);
  assert.match(await page.locator('.ct-server-tile').getAttribute('href'),/guild_id=444444444444444444/);
  await search.fill('keine-ergebnisse');
  await page.getByRole('button',{name:'Alle Server anzeigen'}).click();
  assert.equal(await page.locator('.ct-server-tile').count(),2);
  assert(await search.evaluate(node => document.activeElement === node));
  await search.fill('44444444'); await search.press('Escape');
  assert.equal(await page.locator('.ct-server-tile').count(),2);
  await page.goto(base + '/dashboard/guild/' + gid + '/settings');
  await page.locator('.ct-prefs').waitFor();
  const normal = await page.locator('main').evaluate(e => e.getBoundingClientRect().x); assert(normal >= 264);
  // AutoMod: limit and action sit on the rule, and nothing is written before saving.
  await page.goto(base + '/dashboard/guild/' + gid + '/automod');
  await page.getByText('4 von 6 Regeln sind an',{exact:true}).waitFor();
  const limit=page.getByRole('spinbutton',{name:'Spam: Grenzwert',exact:true});
  await limit.fill('9');
  assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method==='updateAutomod').length),0);
  await page.locator('.ct-tab-primary-button').click();
  await page.waitForFunction(()=>window.testCalls.some(c=>c.method==='updateAutomod'&&c.args[1].rules.spam.threshold===9));
  // Tickets: one section at a time, drafts survive switching, the preview follows the draft.
  await page.goto(base + '/dashboard/guild/' + gid + '/tickets');
  const sections=page.getByRole('navigation',{name:'Ticket-Einstellungen'});
  await sections.getByRole('button',{name:'Nachrichten',exact:true}).click();
  assert.equal(await page.locator('[id^="ticket-settings-"]:is(section):visible').count(),1);
  const headline=page.locator('#ticket-settings-messages').locator('textarea,[contenteditable="true"]').first();
  await headline.fill('Neue Überschrift');
  await page.locator('[data-discord-preview] h4',{hasText:'Neue Überschrift'}).waitFor();
  await sections.getByRole('button',{name:'Öffnungszeiten',exact:true}).click();
  await sections.getByRole('button',{name:'Nachrichten',exact:true}).click();
  assert.equal((await headline.evaluate(el=>el.value??el.innerText)).trim(),'Neue Überschrift');
  await page.locator('.ct-tab-primary-button').click();
  await page.waitForFunction(()=>window.testCalls.some(c=>c.method==='updateTicketPanel'&&c.args[2].embed_title==='Neue Überschrift'));
  await page.addInitScript(()=>{window.testBotOffline=sessionStorage.getItem('testBotOffline')==='1'});
  await page.evaluate(()=>sessionStorage.setItem('testBotOffline','1'));await page.reload();
  await page.locator('.ct-status-notice').getByText(/nicht mit Discord verbunden/).waitFor();
  await page.evaluate(()=>sessionStorage.removeItem('testBotOffline'));
  await page.goto(base + '/dashboard/guild/' + gid + '/absences');
  await page.getByText('CloudTIX Testgemeinschaft', { exact: true }).first().waitFor();
  await page.getByRole('checkbox', { name: /Grund abfragen|Ask for a reason/ }).waitFor();
  const check = page.getByRole('checkbox', { name: /Grund abfragen|Ask for a reason/ }); const checked = await check.isChecked(); await check.click(); assert.notEqual(await check.isChecked(), checked);
  await page.goto(base + '/dashboard/guilds?lang=en');
  await page.getByText('Connected to CloudTIX', { exact: false }).waitFor();
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  assert.equal(await page.locator('[data-user-dashboard="true"]').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(246, 246, 247)');
  await page.goto(base + '/dashboard/guild/1558791919444697191?lang=de');
  await page.locator('.mono-hero h1').waitFor();
  assert.equal(await page.locator('.mono-workspace[data-user-dashboard="true"]').count(), 1);
  assert.equal(await page.locator('.mono-hero h1').textContent(), 'Serverübersicht');
  ownershipSession=true;
  await page.evaluate(()=>localStorage.setItem('testConfiguredOwner','yes'));
  await page.goto(base+'/dashboard/guild/'+gid+'/transfer');
  const ownerLink=page.getByRole('link',{name:'Übertragung',exact:true});await ownerLink.waitFor();
  assert.equal(await ownerLink.getAttribute('href'),'/dashboard/guild/'+gid+'/transfer');
  assert.equal(await page.locator('.ct-nav-area .cloudtix-workspace-nav-link').first().textContent(),'Übertragung');
  await page.getByText('Bisheriger Inhaber',{exact:true}).waitFor();
  const ownershipWrites=()=>page.evaluate(()=>window.testCalls.filter(c=>c.method==='transferGuildOwnership').length);
  await page.getByPlaceholder('Mitglied suchen oder ID einfügen').fill('333333333333333333');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Zuständigkeit übertragen',exact:true}).click();
  await confirmation.waitFor();assert.equal(await ownershipWrites(),0);
  await confirmation.getByRole('button',{name:'Abbrechen',exact:true}).click();assert.equal(await ownershipWrites(),0);
  await page.getByRole('button',{name:'Zuständigkeit übertragen',exact:true}).click();
  await confirmation.getByRole('button',{name:'Übertragen',exact:true}).click();
  await page.getByText('Neuer Inhaber',{exact:true}).waitFor();
  assert.equal(await ownershipWrites(),1);
  const transferCall=await page.evaluate(()=>window.testCalls.find(c=>c.method==='transferGuildOwnership'));
  assert.deepEqual(transferCall.args,[gid,'333333333333333333',0]);
  await page.getByText('Die Übergabe ist abgeschlossen. Discord konnte die DM nicht zustellen.',{exact:true}).waitFor();
  await page.goto(base+'/dashboard/transfer');const serverChoice=page.getByRole('combobox',{name:'Server',exact:true});
  await serverChoice.click();
  await page.getByRole('option',{name:'CloudTIX Testgemeinschaft',exact:true}).click();
  assert.equal(await serverChoice.getAttribute('aria-expanded'), 'false');
  await page.getByText('Aktueller CloudTIX-Inhaber',{exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Übertragung',exact:true}).getAttribute('href'),'/dashboard/transfer');
  await page.evaluate(()=>localStorage.removeItem('testConfiguredOwner'));
  // The real export/import components, with an explicit synthetic API and no production writes.
  await page.goto(base+'/dashboard/guild/'+gid);
  await page.evaluate(()=>{window.testDelayExport=true;});
  await page.getByRole('button',{name:'Export / Import',exact:true}).click();
  await page.getByRole('button',{name:'Exportieren',exact:true}).click();
  let transferDialog=page.getByRole('dialog');
  await transferDialog.getByRole('heading',{name:'Einstellungen werden geladen',exact:true}).waitFor();
  await transferDialog.getByRole('status',{name:'Einstellungen werden geladen'}).waitFor();
  assert.match(await transferDialog.evaluate(dialog=>getComputedStyle(dialog,'::backdrop').backdropFilter),/blur/);
  await page.waitForFunction(()=>typeof window.testFinishExport==='function');
  await page.evaluate(()=>{window.testDelayExport=false;window.testFinishExport();});
  assert.equal(await page.evaluate(()=>window.testCalls.filter(call=>call.method==='getTransferCatalog').length),1);
  await transferDialog.getByRole('heading',{name:'Export auswählen',exact:true}).waitFor();
  await transferDialog.getByRole('checkbox',{name:'Befehle übernehmen',exact:true}).waitFor();
  await transferDialog.getByRole('button',{name:'Erweitern · einzelne Einstellungen auswählen',exact:true}).click();
  await transferDialog.getByRole('checkbox',{name:'Befehle: Kanal',exact:true}).uncheck();
  await transferDialog.getByRole('button',{name:'Weiter',exact:true}).click();
  await transferDialog.getByRole('textbox',{name:'Bezeichnung',exact:true}).fill('Browser-Test');
  await transferDialog.getByRole('checkbox',{name:'Import-Code erstellen',exact:true}).check();
  await transferDialog.getByRole('button',{name:'Export erstellen',exact:true}).click();
  await transferDialog.getByRole('heading',{name:'Export erstellt',exact:true}).waitFor();
  const exportCall=await page.evaluate(()=>window.testCalls.find(call=>call.method==='createTransfer'));
  assert.deepEqual(exportCall.args[1].selection,{'settings.db/settings':['prefix']});assert.equal(exportCall.args[1].with_code,true);assert.equal(exportCall.args[1].include_user_data,false);
  const downloaded=page.waitForEvent('download');await transferDialog.getByRole('button',{name:'Datei herunterladen',exact:true}).click();
  const transferDownload=await downloaded;assert(transferDownload.suggestedFilename().endsWith('.json'));
  await transferDialog.getByRole('button',{name:'Fertig',exact:true}).click();
  await page.getByRole('button',{name:'Browser-Test herunterladen',exact:true}).waitFor();
  await page.getByRole('button',{name:'Importieren',exact:true}).click();
  await transferDialog.getByRole('textbox',{name:'Import-Code',exact:true}).fill('CT-SYNTHETIC-CODE');
  await transferDialog.getByRole('button',{name:'Code verwenden',exact:true}).click();
  await transferDialog.getByRole('heading',{name:'Einstellungen übernehmen',exact:true}).waitFor();
  assert.equal(await transferDialog.getByRole('checkbox',{name:'XP übernehmen',exact:true}).isChecked(),false);
  await transferDialog.getByRole('checkbox',{name:/^(Auto AI Fix|Automatisch mit KI korrigieren)$/}).check();
  await transferDialog.getByRole('button',{name:'Zuordnung prüfen',exact:true}).click();
  await transferDialog.getByText('KI-Vorschläge sind vorbereitet. Du kannst jede Zuordnung ändern.',{exact:true}).waitFor();
  const aiCall=await page.evaluate(()=>window.testCalls.find(call=>call.method==='planTransfer'));assert.equal(aiCall.args[1].auto_ai,true);assert(!('settings.db/levels' in aiCall.args[1].selection));
  await transferDialog.getByRole('button',{name:'Auswahl importieren',exact:true}).click();
  await transferDialog.getByRole('heading',{name:'Import abgeschlossen',exact:true}).waitFor();
  const applyCall=await page.evaluate(()=>window.testCalls.find(call=>call.method==='applyTransfer'));assert.deepEqual(applyCall.args[1].mapping,{'555555555555555555':'666666666666666666'});
  await transferDialog.getByRole('button',{name:'Verstanden',exact:true}).click();
  await page.getByRole('button',{name:'Importieren',exact:true}).click();
  const transferFile = transferDialog.getByLabel('Exportdatei auswählen', {exact:true});
  await transferFile.focus();
  assert.ok(await transferFile.evaluate(input => input.offsetWidth <= 1 &&
    document.activeElement === input && parseFloat(getComputedStyle(input.closest('label')).outlineWidth) >= 2),
    'file selection uses a custom field with a visible keyboard focus ring');
  await transferFile.setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'cloudtix-config-v2',code:'CT-SYNTHETIC-CODE'}))});
  await transferDialog.getByRole('heading',{name:'Einstellungen übernehmen',exact:true}).waitFor();
  await transferDialog.getByRole('button',{name:'Zuordnung prüfen',exact:true}).click();
  await transferDialog.getByRole('heading',{name:'Zuordnung prüfen',exact:true}).waitFor();
  assert.equal(await transferDialog.getByRole('button',{name:'Auswahl importieren',exact:true}).isEnabled(),false,'unresolved references block writes');
  await transferDialog.getByRole('button',{name:'Dialog schließen',exact:true}).click();
  await page.getByRole('button',{name:'Browser-Test löschen',exact:true}).click();
  await page.getByRole('alertdialog').getByRole('button',{name:'Löschen',exact:true}).click();
  await page.getByText('Noch keine Exportdateien. Erstelle deinen ersten Export.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Importieren',exact:true}).click();
  await transferDialog.getByRole('textbox',{name:'Import-Code',exact:true}).fill('CT-SYNTHETIC-CODE');
  await transferDialog.getByRole('button',{name:'Code verwenden',exact:true}).click();
  await transferDialog.getByRole('heading',{name:'Datei gelöscht',exact:true}).waitFor();
  await transferDialog.getByRole('button',{name:'Verstanden',exact:true}).click();
  ownershipSession=false;
  // CSS isolation: imported user styles must have no effect without the root marker.
  await page.goto(base + '/dashboard/admin'); await page.locator('#dashboard-tab-title').waitFor();
  assert.equal(await page.locator('[data-user-dashboard="true"]').count(), 0);
  const adminSize = await page.locator('#dashboard-tab-title').evaluate(e => parseFloat(getComputedStyle(e).fontSize)); assert(adminSize < 46, "the sky heading of the user dashboard must not reach the admin area"); assert.equal(await page.locator(".ct-workspace-sky").count(), 0);
  // The same portal is rendered for both areas, attached to document.body.
  for(const user of [false,true]){
    if(user)await page.goto(base+'/dashboard/guild/'+gid+'/overlay-check');
    const opener=page.getByRole('button',{name:'Prüfdialog öffnen'});
    await opener.click();
    const dialog=page.getByRole('dialog',{name:'Dialogtest'});
    await dialog.waitFor();
    assert.equal(await dialog.evaluate(el=>!!el.closest('[data-user-overlay="true"].ct-user-dashboard')),user);
    if(user)assert(await dialog.getByRole('button').evaluate(el=>el.offsetHeight>=44));
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.activeElement?.textContent==='Prüfdialog öffnen');
  }
  await page.goto(base + '/public-check'); assert.equal(await page.locator('[data-user-dashboard="true"]').count(), 0);
  assert.equal(await page.locator('.ct-user-dashboard').count(), 0);
  // A small viewport is a functional overflow check; no screenshots are taken.
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(base + '/dashboard/guild/' + gid);
  await page.locator('.cloudtix-workspace-stat').first().waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.locator('[data-cloudy-nav-toggle]').click(); await page.locator('.cloudtix-workspace-navigation.is-open').waitFor();
  await page.getByRole('button', { name: 'Navigation schließen', exact: true }).last().click();
  await page.getByRole('button',{name:'Export / Import',exact:true}).click();
  await page.getByRole('button',{name:'Exportieren',exact:true}).click();
  await page.getByRole('dialog').getByRole('heading',{name:'Export auswählen',exact:true}).waitFor();
  const modalBounds=await page.getByRole('dialog').boundingBox();assert(modalBounds.x>=0&&modalBounds.x+modalBounds.width<=390,'mobile dialog stays in viewport');
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
  await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog').count(),0);
  // One queue draft spans six sections. No production writes, screenshots or native dialogs.
  await page.goto(base+'/dashboard/guild/'+gid+'/supportqueue');
  const queueTab = id => page.locator('#support-tab-'+id);
  const queuePanel = page.locator('[id^="support-panel-"][role="tabpanel"]:visible');
  const queuePicker = page.locator('[data-popover-layer]:visible');
  const room = page.locator('#support-room-name');
  await room.waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await queuePanel.evaluate(el=>getComputedStyle(el).animationName),'ct-user-arrive');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await queuePanel.evaluate(el=>getComputedStyle(el).animationName),'ct-user-arrive');
  await room.fill('Empfang');
  await page.locator('#support-voice').focus();
  await page.keyboard.press('ArrowDown');
  await queuePicker.waitFor();
  assert.equal(await queuePicker.getAttribute('data-user-dashboard'),'true');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await queueTab('setup').focus();
  await page.keyboard.press('ArrowRight');
  await page.locator('#support-role').click();
  await queuePicker.getByRole('combobox').fill('Team 8');
  await page.keyboard.press('Enter');
  await queueTab('hours').click();
  const clock = queuePanel.locator('[data-date-picker] button').nth(1);
  await clock.click();
  const timeFields=queuePicker.getByRole('spinbutton');
  await timeFields.first().fill('24');
  assert(await timeFields.last().isDisabled());
  await queuePicker.getByRole('button',{name:'Übernehmen',exact:true}).click();
  assert.match(await clock.innerText(),/24:00/);
  await queuePanel.getByRole('button',{name:/Mo–Fr/}).click();
  await confirmation.waitFor();
  await page.keyboard.press('Escape');
  assert.match(await clock.innerText(),/24:00/);
  await queueTab('appointments').click();
  const appointment=queuePanel.locator('form').filter({has:page.locator('[name="start"]')}).first();
  const date=appointment.locator('[data-date-picker] button').first();
  await appointment.locator('[name="title"]').fill('Beratung');
  await appointment.locator('button[type="submit"]').click();
  await queuePicker.getByRole('alert').waitFor();
  assert.equal(await date.getAttribute('aria-invalid'),'true');
  await date.click();
  await queuePicker.getByRole('dialog').waitFor();
  await page.keyboard.press('PageDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await timeFields.first().fill('13');
  await timeFields.last().fill('42');
  await queuePicker.getByRole('button',{name:'Übernehmen',exact:true}).click();
  assert.match(await appointment.evaluate(form=>new FormData(form).get('start')),/^\d{4}-\d{2}-\d{2}T13:42$/);
  for (const id of ['audio','live','setup']) {
    await queueTab(id).click();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
  }
  assert.equal(await room.inputValue(),'Empfang');
  assert.equal(await page.locator('main :is(select,input[type="time"],input[type="date"],input[type="datetime-local"]):visible').count(),0);
  await page.locator('[data-dashboard-save-bar] button').last().click();
  await page.waitForFunction(()=>window.testCalls.some(call=>call.method==='supportQueueSave'));
  const savedQueue=await page.evaluate(()=>window.testCalls.find(call=>call.method==='supportQueueSave').args[1]);
  assert.equal(savedQueue.staff_role_id,'608');
  assert.equal(savedQueue.channel_id,'502');
  assert.equal(savedQueue.room_name,'Empfang');
  assert.equal(savedQueue.opening_hours[0][0].end,'24:00');
  await queueTab('appointments').click();
  assert.match(await date.innerText(),/13:42/);

  // Selecting several roles must not remount the field or lose keyboard focus.
  await page.goto(base+'/dashboard/guild/'+gid+'/multi-picker');
  const roleSelect=page.getByRole('combobox',{name:'Mitgliederrollen auswählen',exact:true});
  await roleSelect.focus();
  await page.keyboard.press('ArrowDown');
  const roleMenu=page.locator('.ct-choice-popup');
  const searchRoles=roleMenu.locator('input');
  await searchRoles.waitFor();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const selectedRoles=page.locator('main .ct-choice-tags button');
  await selectedRoles.nth(1).waitFor();
  assert.equal(await selectedRoles.count(),2);
  assert(await searchRoles.evaluate(el=>document.activeElement===el));
  await page.keyboard.press('Escape');
  assert(await roleSelect.evaluate(el=>document.activeElement===el));
  await page.evaluate(()=>window.failRoles=true);
  await roleSelect.click();
  await roleMenu.getByRole('alert').waitFor();
  await page.evaluate(()=>window.failRoles=false);
  await roleMenu.getByRole('button',{name:'Erneut laden',exact:true}).click();
  await roleMenu.getByRole('option').first().waitFor();
  assert(await searchRoles.evaluate(el=>document.activeElement===el));
  await searchRoles.fill('Rolle 12');
  await page.keyboard.press('Enter');
  await selectedRoles.nth(2).waitFor();
  await page.keyboard.press('Escape');
  for(let i=0;i<3;i++)await selectedRoles.first().click();
  assert.equal(await selectedRoles.count(),0);

  // Large counts, long IDs and existing reactions need populated mobile tests.
  await page.setViewportSize({width:320,height:760});
  await page.goto(base+'/dashboard/guild/'+gid+'/invites');
  const ranking=page.locator('section[aria-labelledby="invite-ranking"]');
  await ranking.getByRole('listitem').nth(19).waitFor();
  assert(await ranking.evaluate(el=>[el,...el.querySelectorAll('li,dd,dt')].every(row=>row.scrollWidth<=row.clientWidth+1)));
  await page.evaluate(()=>window.failInvites=true);
  await page.getByRole('button',{name:'Bestenliste aktualisieren',exact:true}).click();
  await page.getByText('Aktualisierung fehlgeschlagen. Du siehst den letzten Stand.').waitFor();
  assert.equal(await ranking.getByRole('listitem').count(),20);
  await page.goto(base+'/dashboard/guild/'+gid+'/autoreact');
  const triggers=page.locator('main input[id^="trigger-word-"]');
  const reactionSave=page.locator('#autoreact-save-bar');
  await page.getByRole('button',{name:'Reaktion hinzufügen',exact:true}).click();
  await triggers.nth(1).waitFor();
  await reactionSave.getByRole('button',{name:/Speichern/i}).last().click();
  await page.getByText('Gib ein Wort und mindestens ein Emoji ein.').waitFor();
  assert(await triggers.nth(1).evaluate(el=>document.activeElement===el));
  assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method==='updateAutoReact').length),0);
  await triggers.nth(1).fill('Moin');
  const secondEmojis=page.locator('main input[id^="trigger-emoji-"]').nth(1);
  await secondEmojis.fill(Array(11).fill('⭐').join(' '));
  await reactionSave.getByRole('button',{name:/Speichern/i}).last().click();
  await page.getByText('Verwende höchstens zehn Emojis.').waitFor();
  assert(await secondEmojis.evaluate(el=>document.activeElement===el && el.getAttribute('aria-invalid')==='true'));
  await secondEmojis.fill('⭐');
  await page.getByRole('button',{name:'Reaktion hinzufügen',exact:true}).click();
  await triggers.nth(2).fill('MOIN');
  await page.locator('main input[id^="trigger-emoji-"]').nth(2).fill('✨');
  await reactionSave.getByRole('button',{name:/Speichern/i}).last().click();
  await page.getByText('Reaktion 2 verwendet dieses Wort bereits.').waitFor();
  assert.equal(await page.evaluate(()=>window.testCalls.filter(c=>c.method==='updateAutoReact').length),0);
  await page.getByRole('button',{name:'Reaktion 3 entfernen',exact:true}).click();
  await reactionSave.getByRole('button',{name:/Speichern/i}).last().click();
  await page.waitForFunction(()=>window.testCalls.some(c=>c.method==='updateAutoReact'));
  assert.deepEqual(await page.evaluate(()=>window.testCalls.find(c=>c.method==='updateAutoReact').args[1].triggers),[
    {trigger:'Legacy',emojis:'✋'},{trigger:'moin',emojis:'⭐'}
  ]);
  await page.getByRole('button',{name:'Reaktion 1 entfernen',exact:true}).click();
  await reactionSave.getByRole('button',{name:'Verwerfen',exact:true}).click();
  assert.equal(await triggers.count(),2);

  // Editing or discarding in the inline forms never sends a write. The
  // focused notice explains a blocked navigation and failures keep all inputs.
  await page.goto(base+'/dashboard/guild/'+gid+'/discord-control');
  const reviewForm=page.locator('main form').filter({hasText:'Kanal und Team'});
  const stickyText=reviewForm.getByRole('textbox',{name:'Text der Sticky-Nachricht',exact:true});
  const saveReview=reviewForm.getByRole('button',{name:'Einstellungen speichern',exact:true});
  const discardReview=reviewForm.getByRole('button',{name:'Verwerfen',exact:true});
  const reviewWrites=()=>page.evaluate(()=>window.testCalls.filter(c=>c.method==='saveDiscordControl').map(c=>c.args[1]));
  await stickyText.fill('Entwurf');
  const otherTab=page.locator('a[href$="/settings"]').first();
  assert(await otherTab.evaluate(el=>!el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))));
  assert(await reviewForm.getByRole('status').evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Tab');
  assert(await saveReview.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await discardReview.waitFor({state:'detached'});
  assert.equal(await stickyText.inputValue(),'');
  await reviewForm.getByLabel('Discord Kontrolle aktivieren').click();
  assert(await saveReview.isDisabled());
  const reviewMenus=reviewForm.getByRole('combobox');
  await reviewMenus.nth(0).click();
  await page.getByRole('option',{name:'#kontrollen'}).click();
  await reviewMenus.nth(1).click();
  await page.getByRole('option',{name:'Prüfteam'}).click();
  await stickyText.fill('Schreib deinen Namen in diesen Kanal.');
  assert.deepEqual(await reviewWrites(),[]);
  await page.evaluate(()=>window.failReviewSave=true);
  await saveReview.click();
  await reviewForm.getByRole('alert').waitFor();
  assert.equal(await stickyText.inputValue(),'Schreib deinen Namen in diesen Kanal.');
  assert(await discardReview.isEnabled());
  await page.evaluate(()=>window.failReviewSave=false);
  await saveReview.click();
  await discardReview.waitFor({state:'detached'});
  const attempts=await reviewWrites();
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[0],attempts[1]);
  assert.deepEqual(attempts[1].team_role_ids,['444444444444444444']);
  assert.equal(attempts[1].channel_id,'333333333333333333');

  // A suggestion only fills the input. Applying a proposal is an explicit
  // second action beside the preview, never a consequence of sending a prompt.
  await page.goto(base+'/dashboard/guild/'+gid+'/ai');
  const assistantField=page.getByRole('textbox',{name:'Nachricht an die Dashboard-KI'});
  const assistantSend=page.locator('main form').getByRole('button',{name:'Nachricht senden',exact:true});
  const suggestion=page.getByRole('button',{name:'Aktiviere Anti-Nuke.',exact:true});
  const aiCalls=key=>page.evaluate(key=>window.testCalls.filter(c=>c.method===key).map(c=>c.args),key);
  await suggestion.click();
  assert.equal(await assistantField.inputValue(),'Aktiviere Anti-Nuke.');
  assert.deepEqual(await aiCalls('planDashboardAi'),[]);
  await page.evaluate(()=>window.failPlanning=true);
  await assistantSend.click();
  await page.getByText('Anfrage vorübergehend nicht möglich.',{exact:true}).waitFor();
  assert.equal(await assistantField.inputValue(),'Aktiviere Anti-Nuke.');
  await page.evaluate(()=>window.failPlanning=false);
  await assistantField.press('Enter');
  const proposal=page.locator('main section[aria-labelledby="proposal-title"]');
  await proposal.getByText('Anti-Nuke aktivieren',{exact:true}).waitFor();
  await proposal.getByRole('button',{name:'Verwerfen'}).click();
  assert.deepEqual(await aiCalls('applyDashboardAi'),[]);
  await assistantField.fill('Anti-Nuke einrichten.');
  await assistantSend.click();
  await proposal.getByRole('button',{name:'Änderungen anwenden'}).click();
  await proposal.waitFor({state:'detached'});
  assert.deepEqual(await aiCalls('applyDashboardAi'),[[gid,'synthetic-plan']]);
  await page.evaluate(id=>window.testProposal=[
    {type:'dashboard_api',method:'PATCH',path:'supportqueue/'+id,body:{volume:42,enabled:true,extra:'not-for-display'}},
    {type:'dashboard_api',method:'DELETE',path:'tickets/'+id+'/panel/1'},
  ],gid);
  await assistantField.fill('Warteraum anpassen und ein altes Panel löschen.');
  await assistantSend.click();
  await proposal.getByText('Lautstärke',{exact:true}).waitFor();
  assert.equal(await proposal.getByText('42',{exact:true}).count(),1);
  assert(!(await proposal.innerText()).includes('not-for-display'));
  await proposal.getByRole('button',{name:'Änderungen anwenden'}).click();
  await confirmation.getByRole('button',{name:'Abbrechen',exact:true}).click();
  assert.equal((await aiCalls('applyDashboardAi')).length,1);
  assert.deepEqual(await aiCalls('executeDashboardAiCall'),[]);
  await proposal.getByRole('button',{name:'Änderungen anwenden'}).click();
  await confirmation.getByRole('button',{name:'Löschen und anwenden'}).click();
  await proposal.waitFor({state:'detached'});
  assert.deepEqual((await aiCalls('executeDashboardAiCall')).map(([call])=>call.method),['PATCH','DELETE']);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  // The reminders endpoint accepts partial values in seconds. A slow write
  // must not eat the following switch click or a second digit on mobile.
  await page.setViewportSize({width:320,height:760});
  await page.goto(base+'/dashboard/guild/'+gid+'/ticket-notify');
  const creator=page.getByRole('switch',{name:'Ersteller erinnern'});
  const staff=page.getByRole('switch',{name:'Team erinnern'});
  const delay=page.getByRole('textbox',{name:/Wartezeit/}).first();
  const writes=()=>page.evaluate(()=>window.testCalls.filter(call=>call.method==='saveTicketNotify').map(call=>call.args[1]));
  await creator.click();
  await page.evaluate(()=>window.pauseReminder=true);
  await delay.focus();await delay.press('ControlOrMeta+a');await delay.pressSequentially('123');
  assert.deepEqual(await writes(),[{user_dm_enabled:true}]);
  await staff.click();
  await page.waitForFunction(()=>window.resumeReminder);
  assert.deepEqual(await writes(),[{user_dm_enabled:true},{user_delay:7380}]);
  await page.evaluate(()=>{window.pauseReminder=false;window.resumeReminder()});
  await page.waitForFunction(()=>window.testCalls.some(call=>call.method==='saveTicketNotify'&&call.args[1].staff_dm_enabled));
  assert.equal(await delay.inputValue(),'123');
  await delay.fill('0,5');await delay.press('Enter');
  await page.waitForFunction(()=>window.testCalls.some(call=>call.method==='saveTicketNotify'&&call.args[1].user_delay===30));
  await page.evaluate(()=>window.failReminder=true);
  await delay.fill('10');await delay.press('Enter');
  await page.waitForFunction(()=>window.testCalls.some(call=>call.method==='saveTicketNotify'&&call.args[1].user_delay===600));
  await page.waitForFunction(()=>document.querySelector('main input[inputmode="decimal"]')?.value==='0,5');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  // Escape returns to the action that opened a custom editor. Arrow keys
  // browse the sections without discarding changes or triggering a save.
  await page.goto(base+'/dashboard/guild/'+gid+'/custom-commands');
  await page.getByRole('button',{name:'Befehl erstellen',exact:true}).first().click();
  const addStep=page.getByRole('button',{name:/Schritt hinzufügen/}).first();
  const actionsDialog=page.locator('dialog.ct-user-dialog[open]');
  await addStep.click();
  await actionsDialog.waitFor();
  assert(await actionsDialog.evaluate(el=>el.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await actionsDialog.waitFor({state:'detached'});
  assert(await addStep.evaluate(el=>el===document.activeElement));
  await addStep.click();
  await actionsDialog.getByRole('button',{name:'Antworten',exact:true}).click();
  await page.getByRole('button',{name:'Schritt entfernen'}).first().waitFor();
  const steps=page.locator('main nav.cloudtix-settings-tabs');
  await steps.getByRole('button',{name:'Ablauf'}).focus();await page.keyboard.press('ArrowRight');
  assert.equal(await steps.getByRole('button',{name:'Ablauf'}).getAttribute('aria-pressed'),'true');
  await page.keyboard.press('Enter');
  assert.equal(await steps.getByRole('button',{name:'Parameter'}).getAttribute('aria-pressed'),'true');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors, []);assert.equal(nativeDialogs,0);
  console.log(JSON.stringify({ typography, assistant_review_before_apply: true, guarded_inline_drafts: true, populated_rankings_and_reactions: true, overlay_isolation: true, multi_role_retry: true, reminders_and_editor: true, queue_keyboard_validation_save: true, reduced_motion: true, navigation_collapse: true, sidebar_search_favorites_groups: true, exact_active_subpage: true, real_module_toggle_and_gate: true, module_state_survives_navigation: true, server_search: true, actual_settings_save: true, absence_toggle: true, english: true, light_theme: true, special_server_dashboard: true, admin_and_public_excluded: true, backup_fill_options_and_compatibility: true, custom_disable_confirmation: true, antinuke_confirmation_and_save_failure: true, chart_hierarchy: true, self_hosted_font_loaded: true, chart_keyboard_ranges_gaps_empty_errors: true, mobile_overflow: false, antinuke_rolling_threshold_form_animation_save_failure_and_reset: true, owner_transfer_visibility_confirmation_version_and_dm_warning: true, managed_export_code_file_selection_ai_mapping_revocation: true, synthetic_data_only: true, screenshots_created: false, browser_errors: errors }));
})().catch(error => { console.error(error); console.error(log.slice(-3000)); process.exitCode = 1; }).finally(async () => {
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const closed = new Promise(resolve => server.once('close', resolve));
    if (server.kill('SIGTERM')) await closed;
  }
  await fs.promises.rm(fixture, { recursive: true, force: true, maxRetries: 3 });
});
