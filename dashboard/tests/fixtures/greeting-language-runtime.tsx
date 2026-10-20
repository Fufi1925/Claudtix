import React from 'react';
export const PUBLIC_WEBSITE_URL = 'https://example.com';
export const useSession = () => ({ data: null });
export const api = {
  getGreetExtras: async () => ({ welcome_image_enabled: true, welcome_image_url: '' }),
  getWelcomeTemplates: async () => ({ templates: [{ name:'CloudTIX Standard', type:'embed', embed: { title:'Welcome', description:'Welcome {user} to **{server_name}**! Make yourself at home.', image:'https://example.com/greetings/welcome-cloudtix-v1.gif' } }] }),
};
export const useSaveGuard = () => ({ shake: false });
export const StickySaveBar = () => null;
export const ChannelPicker = () => null;
export const EmojiText = ({ value, onChange, ...props }: any) => <textarea value={value || ''} onChange={event => onChange(event.target.value)} placeholder={props.placeholder} />;
export const DiscordEmojiText = ({ text }: any) => <span>{text}</span>;
export const InlineToggle = ({ checked, onCheckedChange, label, hint }: any) => <label>{label}<input type="checkbox" checked={checked} onChange={e => onCheckedChange(e.target.checked)} />{hint}</label>;
