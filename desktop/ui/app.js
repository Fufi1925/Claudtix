'use strict';
const $ = id => document.getElementById(id);
const initialToken = location.hash.slice(1);
if(initialToken){sessionStorage.setItem('cloudtix-host-token',initialToken);history.replaceState(null,'','/');}
const token = sessionStorage.getItem('cloudtix-host-token') || '';
let current,revision,previousLogs='',submitting=false,closed=false;
function alertMessage(message){$('alert').textContent=message;$('alert').hidden=!message;}
async function api(path,body){
 const response=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await response.json();if(!response.ok)throw new Error(data.error || 'Aktion fehlgeschlagen');return data;
}
function render(state){
 current=state;
 if(revision!==undefined && state.revision!==revision){$('env').value='';}
 revision=state.revision;
 $('version').textContent=state.version;
 $('website-status').textContent=state.dashboard_ready?'Website erreichbar · http://localhost:3000':state.busy?'Website wird eingerichtet …':state.running?'Website wird gestartet …':'Website wird beim Start automatisch eingerichtet.';
 $('dashboard-link').setAttribute('aria-disabled',String(!state.dashboard_ready));
 $('message').textContent=state.message;
 const online=state.bot_ready && state.bot_responsive;
 $('status').textContent=online?'Verbunden · '+state.guild_count+' Server automatisch erkannt':state.needs_restart?'Windows-Neustart erforderlich':state.busy?'Einrichtung läuft automatisch …':state.running?'Serverdaten laden / Discord verbinden …':state.phase==='error'?'Einrichtung angehalten – Protokoll prüfen':state.has_config?'Bereit zum Starten':'ENV-Block einfügen';
 $('dot').className='dot'+(online?' online':state.busy || state.running?' working':'');
 $('bot-title').textContent=state.bot_name?state.bot_name+' · Bot-Status':'Bot-Status';
 $('launch').textContent=state.busy?'Einrichtung läuft …':state.running?'Bot & Website gestartet':state.needs_restart?'Erneut prüfen & fortsetzen':state.has_config && !$('env').value.trim()?'Gespeicherten ENV verwenden & starten':'ENV übernehmen & alles starten';
 for(const id of ['launch','env','file','clear'])$(id).disabled=state.busy || state.running || submitting;
 $('stop').disabled=!state.running;
 $('quit').disabled=state.busy;
 $('saved').textContent=state.has_config?state.saved_count+' Variablen gemeinsam lokal gespeichert. Zum Ändern immer den vollständigen neuen ENV-Block einfügen.':'Bis zu 250 Variablen gleichzeitig. Mehrzeilige Zertifikate werden unterstützt.';
 const phases={env:0,check:0,setup:1,install:1,storage:2,connecting:3,online:4};
 const step=phases[state.phase];
 for(const item of document.querySelectorAll('#progress li')){const n=Number(item.dataset.step);item.className=step===undefined?'':n<step?'done':n===step?'current':'';}
 const logs=(state.logs || []).join('\n');
 if(logs!==previousLogs){const bottom=$('logs').scrollTop+$('logs').clientHeight>=$('logs').scrollHeight-50;$('logs').textContent=logs || 'Noch keine Einträge.';if(bottom || !previousLogs)$('logs').scrollTop=$('logs').scrollHeight;previousLogs=logs;}
}
async function refresh(){if(!closed)render(await api('state'));}
$('dashboard-link').onclick=event=>{if(!current?.dashboard_ready)event.preventDefault();};
$('launch').onclick=async()=>{
 if(submitting)return;
 try{alertMessage('');const env=$('env').value;if(!env.trim() && !current?.has_config)throw new Error('Zuerst den vollständigen ENV-Block einfügen.');if(new TextEncoder().encode(env).length>1024*1024)throw new Error('ENV-Block zu groß (maximal 1 MiB).');submitting=true;$('launch').disabled=true;await api('launch',{env});await refresh();}
 catch(error){alertMessage(error.message);}finally{submitting=false;if(current)render(current);}
};
$('clear').onclick=()=>{$('env').value='';if(current)render(current);};
$('env').oninput=()=>{if(current)$('launch').textContent=$('env').value.trim()?'ENV übernehmen & alles starten':'Gespeicherten ENV verwenden & starten';};
$('file').onchange=async()=>{try{const file=$('file').files[0];if(!file)return;if(file.size>1024*1024)throw new Error('Datei zu groß (maximal 1 MiB).');$('env').value=await file.text();$('env').dispatchEvent(new Event('input'));alertMessage('');}catch(error){alertMessage(error.message);}finally{$('file').value='';}};
$('stop').onclick=async()=>{try{await api('stop',{});await refresh();}catch(error){alertMessage(error.message);}};
$('quit').onclick=async()=>{try{await api('quit',{});closed=true;$('status').textContent='Starter beendet';alertMessage('Du kannst dieses Browserfenster schließen.');}catch(error){alertMessage(error.message);}};
$('logs-download').onclick=async()=>{try{const response=await fetch('/api/logs',{headers:{Authorization:'Bearer '+token}});if(!response.ok)throw new Error('Protokoll konnte nicht geladen werden.');const url=URL.createObjectURL(await response.blob());const link=document.createElement('a');link.href=url;link.download='cloudtix-pc-host.log.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}catch(error){alertMessage(error.message);}};
refresh().catch(error=>alertMessage(error.message));
setInterval(()=>refresh().catch(()=>{$('status').textContent='Starter nicht erreichbar';}),1500);
