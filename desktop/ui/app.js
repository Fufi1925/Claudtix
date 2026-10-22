'use strict';
const $ = (id) => document.getElementById(id);
const initialToken = location.hash.slice(1);
if (initialToken) { sessionStorage.setItem('cloudtix-host-token', initialToken); history.replaceState(null, '', '/'); }
const token = sessionStorage.getItem('cloudtix-host-token') || '';
const pending = Object.create(null);
let initialized = false, current, previousLogs = '';
const managed = new Set(['PATH','HOME','SHELL','ENV','BASH_ENV','NODE_OPTIONS','PYTHONPATH','PYTHONHOME','DATA_DIR','PORT','API_PORT','API_HOST','API_ENABLED','API_BASE_URL','CUSTOM_BOT_WORKER','CUSTOM_BOT_GUILD_ID','CUSTOM_BOT_SOCKET','CUSTOM_BOT_TOKEN_STDIN','NEXT_PUBLIC_DASHBOARD_API_KEY']);
function blocked(key) { const name = key.toUpperCase(); return managed.has(name) || name.startsWith('LD_') || name.startsWith('PYTHON') || (name.startsWith('NEXT_PUBLIC_') && !['NEXT_PUBLIC_ADMIN_IDS','NEXT_PUBLIC_BRAND_NAME','NEXT_PUBLIC_BRAND_NAME_WORD'].includes(name)); }
function alertMessage(message) { $('alert').textContent = message; $('alert').hidden = !message; }
async function api(path, body) {
  const response = await fetch('/api/' + path, {method: body === undefined ? 'GET' : 'POST', headers: {Authorization: 'Bearer ' + token, 'Content-Type':'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)});
  const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Aktion fehlgeschlagen'); return data;
}
function panels() {
  $('aiven').hidden = document.querySelector('input[name="mode"]:checked')?.value !== 'aiven';
  $('oauth').hidden = !$('dashboard').checked;
}
function pendingInfo() { $('pending-info').textContent = Object.keys(pending).length + ' Variablen vorgemerkt. Mit „Secrets & Auswahl speichern“ übernehmen.'; }
function add(key, value) {
  if (!/^[A-Za-z_][A-Za-z_0-9]{0,99}$/.test(key) || blocked(key)) throw new Error('Diese Variable wird vom Starter verwaltet oder hat einen ungültigen Namen.');
  if (value.trim()) pending[key] = value.trim();
  pendingInfo();
}
function importText(text) {
  const values = parseEnv(text), accepted = Object.create(null);
  let count=0, skipped=0, empty=0;
  for(const [key,value] of Object.entries(values)) {
    if(!/^[A-Za-z_][A-Za-z_0-9]{0,99}$/.test(key)) throw new Error('Ungültiger Variablenname im Block.');
    if(blocked(key)){skipped++;continue;}
    if(!value.trim()){empty++;continue;}
    accepted[key]=value.trim();count++;
  }
  const total=new Set([...(current?.saved_keys || []),...Object.keys(pending),...Object.keys(accepted)]).size;
  if(total>250)throw new Error('Maximal 250 Anwendungsvariablen insgesamt. Der Block wurde nicht übernommen.');
  Object.assign(pending,accepted);pendingInfo();
  return count+' Variablen vorgemerkt, '+skipped+' verwaltete Variablen übersprungen. Jetzt speichern.'+(empty?' '+empty+' leere Werte unverändert gelassen.':'');
}
async function save() {
  if($('bulk').value.trim()) {
    if(new TextEncoder().encode($('bulk').value).length>1024*1024)throw new Error('Block zu groß (maximal 1 MiB).');
    $('bulk-info').textContent=importText($('bulk').value);$('bulk').value='';
  }
  const values = {...pending};
  for (const input of document.querySelectorAll('input[name]:not([type="radio"]),textarea[name]')) { if (input.value.trim()) values[input.name] = input.value.trim(); }
  const mode = document.querySelector('input[name="mode"]:checked')?.value || '';
  if (!mode) throw new Error('Bitte erst den Datenbestand auswählen.');
  await api('config', {values, mode, dashboard: $('dashboard').checked});
  for (const key of Object.keys(pending)) delete pending[key];
  for (const input of document.querySelectorAll('input[type="password"],textarea[name]')) input.value = '';
  $('custom-key').value = ''; pendingInfo(); await refresh();
}
async function refresh() {
  const state = await api('state'); current = state;
  if (!initialized) {
    initialized = true; $('dashboard').checked = state.dashboard;
    const radio = document.querySelector('input[name="mode"][value="' + state.mode + '"]'); if (radio) radio.checked = true;
    for (const key of state.fields) { if (!blocked(key)) { const option = document.createElement('option'); option.value = key; option.textContent = key; $('field').append(option); } }
    panels();
  }
  $('version').textContent = state.version;
  $('message').textContent = state.message;
  $('status').textContent = state.bot_ready && state.bot_responsive ? 'Mit Discord verbunden · reagiert' : state.running ? 'Bot startet / verbindet …' : state.busy ? 'Einrichtung läuft …' : state.installed ? 'Bereit · Bot gestoppt' : 'Einrichtung erforderlich';
  $('dot').className = 'dot' + (state.bot_ready && state.bot_responsive ? ' online' : (state.busy || state.running) ? ' working' : '');
  $('start').disabled = state.busy || state.running || !state.installed;
  $('stop').disabled = !state.running;
  for (const id of ['install','enable-wsl','save','add','custom-add','import','dashboard','bulk','bulk-add','bulk-clear']) $(id).disabled = state.busy || state.running;
  for (const input of document.querySelectorAll('input[name],textarea[name]')) input.disabled = state.busy || state.running;
  $('quit').disabled = state.busy;
  $('dashboard-link').hidden = !state.running || !state.dashboard;
  const keys = state.saved_keys || [];
  $('saved-info').textContent = keys.length ? 'Gespeichert (Werte verborgen): ' + keys.join(', ') : 'Noch keine Secrets gespeichert.';
  for (const input of document.querySelectorAll('input[name]:not([type="radio"]),textarea[name]')) if (keys.includes(input.name)) input.placeholder = 'Gespeichert – leer lassen, um den Wert zu behalten';
  const logs = (state.logs || []).join('\n');
  if (logs !== previousLogs) { const bottom = $('logs').scrollTop + $('logs').clientHeight >= $('logs').scrollHeight - 50; $('logs').textContent = logs || 'Noch keine Einträge.'; if (bottom || !previousLogs) $('logs').scrollTop = $('logs').scrollHeight; previousLogs = logs; }
}
function parseEnv(text) {
  if (text.trim().startsWith('{')) { const data = JSON.parse(text); if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error('JSON muss ein Objekt mit Variablen sein.'); for (const value of Object.values(data)) if (typeof value !== 'string') throw new Error('Alle JSON-Werte müssen Zeichenketten sein.'); return data; }
  const values = Object.create(null), lines = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
  for (let i=0;i<lines.length;i++) {
    const line = lines[i].trim(); if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z_0-9]*)\s*=\s*(.*)$/.exec(line); if (!match) throw new Error('Ungültiges .env-Format in Zeile ' + (i+1));
    let value = match[2];
    if (value[0] === '"' || value[0] === "'") {
      const quote = value[0]; let end = -1;
      while (true) { for (let j=1;j<value.length;j++) { let escapes=0; for(let k=j-1;k>=0 && value[k]==='\\';k--) escapes++; if (value[j]===quote && (quote === "'" || escapes%2===0)) {end=j;break;} } if(end>=0)break;if(++i>=lines.length)throw new Error('Nicht abgeschlossener .env-Wert');value+='\n'+lines[i]; }
      const tail=value.slice(end+1).trim();if(tail && !tail.startsWith('#'))throw new Error('Text nach abgeschlossenem .env-Wert');
      value=value.slice(1,end); if(quote==='"') value=value.replace(/\\n/g,'\n').replace(/\\r/g,'\r').replace(/\\"/g,'"').replace(/\\\\/g,'\\');
    } else value=value.replace(/\s+#.*$/, '').trim();
    values[match[1]]=value;
  }
  return values;
}
for (const id of ['start','stop','install','enable-wsl']) $(id).onclick = async () => { try { alertMessage(''); if(id==='start') await save(); await api(id, {}); await refresh(); } catch(e) { alertMessage(e.message); } };
$('save').onclick = async () => {try { alertMessage(''); await save(); } catch(e) {alertMessage(e.message);} };
$('quit').onclick = async () => {try { await api('quit',{}); $('status').textContent='Starter wird beendet …'; alertMessage('Du kannst dieses Fenster schließen. Zum erneuten Start die EXE öffnen.');}catch(e){alertMessage(e.message);} };
$('add').onclick = () => {try {add($('field').value,$('field-value').value);$('field-value').value='';}catch(e){alertMessage(e.message);} };
$('custom-add').onclick = () => {try {add($('custom-key').value.trim(),$('custom-value').value);$('custom-key').value='';$('custom-value').value='';}catch(e){alertMessage(e.message);} };
$('dashboard').onchange = panels; for(const radio of document.querySelectorAll('[name="mode"]')) radio.onchange=panels;
$('bulk-add').onclick = () => {
  try {if(!$('bulk').value.trim())throw new Error('Bitte zuerst den kompletten ENV- oder JSON-Block einfügen.');if(new TextEncoder().encode($('bulk').value).length>1024*1024)throw new Error('Block zu groß (maximal 1 MiB).');$('bulk-info').textContent=importText($('bulk').value);$('bulk').value='';alertMessage('');}
  catch(e){alertMessage(e.message);}
};
$('bulk-clear').onclick = () => {$('bulk').value='';$('bulk-info').textContent='Eingabe geleert. Bereits vorgemerkte Variablen bleiben erhalten.';};
$('import').onchange = async () => {
  try { const file=$('import').files[0];if(!file)return;if(file.size>1024*1024)throw new Error('Datei zu groß (maximal 1 MiB).');$('import-info').textContent=importText(await file.text());alertMessage(''); }
  catch(e) {alertMessage(e.message);} finally {$('import').value='';}
};
refresh().catch(e=>alertMessage(e.message));
setInterval(()=>refresh().catch(()=>{$('status').textContent='Starter nicht erreichbar';}),2000);
// Export the pure parser only for the local Node test runner.
if (typeof module !== 'undefined') module.exports = {parseEnv,blocked};
