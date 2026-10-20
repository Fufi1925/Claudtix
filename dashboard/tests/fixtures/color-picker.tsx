import React from 'react';
import {createRoot} from 'react-dom/client';
import {DesignColorPicker,MessageColorPicker} from '@/components/dashboard/design-color-picker';
import {LanguageProvider,useLanguage} from '@/lib/i18n/LanguageContext';
function App(){
 const {language,setLanguage}=useLanguage();const [value,setValue]=React.useState('#BE1FB6');const [number,setNumber]=React.useState(0xbe1fb6);const [bare,setBare]=React.useState('000000');const [nullable,setNullable]=React.useState<string|null>('#BE1FB6');const [disabled,setDisabled]=React.useState(false);
 (window as any).colorState={value,number,bare,nullable};(window as any).colorLanguage=setLanguage;(window as any).colorDisabled=setDisabled;
 return <main><h1>{language==='de'?'Nachrichtenfarbe':'Embed color'}</h1><section><MessageColorPicker value={value} onChange={setValue} label="Embed color"/><p data-color-value>{value}</p></section><section><MessageColorPicker format="number" value={number} onChange={setNumber} label="Numeric"/></section><section><MessageColorPicker format="bare" value={bare} onChange={setBare} label="Bare"/></section><section><DesignColorPicker value={nullable} onChange={setNullable} label="Design" disabled={disabled}/></section><input aria-label="Message text" defaultValue="Continue writing"/><button onClick={()=>{setValue(JSON.parse(JSON.stringify(value)));setNumber(JSON.parse(JSON.stringify(number)));}}>Reload saved</button></main>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider initialLanguage="en"><App/></LanguageProvider>);
