import React from 'react';
import {createRoot} from 'react-dom/client';
import {TeamUpdatePanel} from '@/components/dashboard/teamupdate-panel';
import {LanguageProvider,useLanguage} from '@/lib/i18n/LanguageContext';
function App(){const {language,setLanguage}=useLanguage();const [revision,setRevision]=React.useState(0);(window as any).teamLanguage=setLanguage;(window as any).teamPremium=(active:boolean)=>{(window as any).teamPremiumActive=active;setRevision(v=>v+1);};return <main className="mx-auto max-w-6xl p-6"><TeamUpdatePanel key={language+revision} guildId="123" /></main>;}
createRoot(document.getElementById('root')!).render(<LanguageProvider initialLanguage="de"><App /></LanguageProvider>);
