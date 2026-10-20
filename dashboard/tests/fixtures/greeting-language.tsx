import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { WelcomeForm } from '@/components/dashboard/welcome-form';
import { LanguageProvider, useLanguage } from '@/lib/i18n/LanguageContext';
function App() {
  const { language, setLanguage } = useLanguage();
  const [fixture, setFixture] = useState({ kind: 'welcome', saved: 'de', revision: 0 });
  (window as any).changeGreetingLanguage = setLanguage;
  (window as any).loadGreeting = (kind: string, saved: string) => setFixture(old => ({ kind, saved, revision: old.revision + 1 }));
  const name = fixture.kind === 'leave' ? 'goodbye' : 'welcome';
  return <><span id="fixture-language" data-no-translate>{language}</span><WelcomeForm key={fixture.revision} guildId="123" kind={fixture.kind as 'welcome' | 'leave'} initialConfig={{channel_id:'123456789012345678', welcome_type:'embed', image_enabled:true, embed_data:{title:'Fixture title', description:'Our own words', image:`https://example.com/greetings/${name}${fixture.saved === 'de' ? '-de' : ''}-cloudtix-v1.gif`}} as any} /></>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider initialLanguage="de"><App /></LanguageProvider>);
