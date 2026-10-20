import React from 'react';
import copies from './team-update-copy.json';
const values = {user:'@Alex',user_name:'Alex',user_username:'alex',user_id:'101',actor:'@Jordan',actor_name:'jordan',actor_details:'@Jordan (`jordan`)',alt:'@Supporter',alt_name:'Supporter',neu:'@Senior Supporter',neu_name:'Senior Supporter',grund:'',unterschriften:'@Jordan, @Sam',datum:'<t:1792410000:F>',anzahl:'2',server:'Our server'};
const templates: any = structuredClone(copies);
const language = () => document.documentElement.lang === 'de' ? 'de' : 'en';
let showBanner = true;
const premium = () => !!(window as any).teamPremiumActive;
const settings = () => ({enabled:true,channel_id:'500',free_channel:true,staff_roles:[],team_roles:[],warn_action:'none',dm_user:true,show_banner:showBanner});
const branding = () => ({banner_customizable:premium(),banner_effective:!premium() || showBanner});
export const api = {
 getTeamUpdate: async () => ({settings:settings(),...branding(),templates:templates[language()],roles:[],channels:[{id:'500',name:'team-updates'}],limits:{template:1500},counts:{},placeholders:['{user}','{grund}','{datum}'],member_count:3}),
 saveTeamUpdate: async (_:string,data:any) => {
  if ((window as any).failTeamSettings) throw new Error('Local save failure');
  if (data.show_banner === false && !premium()) throw new Error('Premium required');
  if ('show_banner' in data) showBanner=data.show_banner;
  (window as any).savedTeamSettings=data;
  return {settings:settings(),...branding()};
 },
 teamUpdatePreview: async (_:string,action:string) => {const lang=language();return {action,values:{...values,grund:lang==='de'?'Sehr gute Leistung und verlässliche Unterstützung.':'Excellent performance and reliable support.'},...templates[lang][action],channel_id:'500'};},
 saveTeamUpdateTemplate: async (_:string,action:string,data:any) => {templates[language()][action]={...templates[language()][action],...data};(window as any).savedTeamTemplate=data;return {templates:templates[language()]};},
};
export const DashboardPrimaryAction = ({children}:any) => <>{children}</>;
export const DashboardReloadAction = () => null;
export const ChannelPicker = () => null;
export const MultiRolePicker = () => null;
export const RolePicker = () => null;
