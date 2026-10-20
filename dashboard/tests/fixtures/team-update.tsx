import React from 'react';
import {createRoot} from 'react-dom/client';
import {TeamUpdatePanel} from '@/components/dashboard/teamupdate-panel';
import {LanguageProvider,useLanguage} from '@/lib/i18n/LanguageContext';
function App(){const {language,setLanguage}=useLanguage();(window as any).teamLanguage=setLanguage;return <main className="mx-auto max-w-6xl p-6"><TeamUpdatePanel key={language} guildId="123" /></main>;}
createRoot(document.getElementById('root')!).render(<LanguageProvider initialLanguage="de"><App /></LanguageProvider>);
