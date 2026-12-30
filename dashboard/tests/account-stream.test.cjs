require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const React = require('react');
const { renderToPipeableStream } = require('react-dom/server');
const { PassThrough } = require('node:stream');

test('account navigation streams before Discord and a slow premium request does not block stats', async () => {
  const saved = Module._load, savedFetch = global.fetch;
  let finish;
  const delayed = new Promise(resolve => {finish = resolve;});
  let guildReads = 0;
  const components = {
    AccountWorkspace: ({header, panels}) => React.createElement('main',null,'Account navigation',header,...Object.values(panels)),
    AccountHeader: ({name}) => name,
    AccountOverview: ({stats,servers}) => React.createElement('section',null,'Level '+stats.highest_level,servers),
    AccountServers: ({connected}) => 'Servers '+connected,
    AccountPremiumPanel: () => 'Premium resolved',
    AIConnect: ({guilds}) => 'Choices '+guilds.map(g => g.name).join(',')+' '+guilds[0].icon+' '+guilds[0].banner,
    Loading: () => 'Pending',
  };
  const imports = {
    'next-auth/next':{getServerSession:async()=>({user:{id:'123',name:'Session name'}})},
    'next/navigation':{redirect:()=>assert.fail('unexpected redirect')},
    '@/lib/auth':{},
    '@/lib/server-discord-token':{getDiscordAccessToken:async()=>'private-token'},
    '@/lib/api':{api:{getMyAccountStats:async()=>({highest_level:42}),getMyPremium:()=>delayed,listGuilds:async()=>[{id:'1',icon_url:'bot-icon',banner:'bot-banner'},{id:'1530378233579704370'}]}},
    '@/lib/guild-auth':{fetchUserGuildsStrict:async()=>{guildReads++;return [{id:'1',name:'Allowed',icon:'discord-icon'},{id:'1530378233579704370',name:'Support'}];},hasManagePermission:()=>true,fetchTeamAccess:async()=>({is_owner:false})},
  };
  Module._load = function(name,...args) {
    if(name.startsWith('@/components/')) return new Proxy(components,{get:(obj,key)=>obj[key]||(()=>null)});
    return imports[name] || saved.call(this,name,...args);
  };
  global.fetch = async()=>{await delayed;return Response.json({username:'Discord name'});};
  try {
    const page = require('../app/konto/page.tsx').default;
    const result = await page();
    const out = new PassThrough();
    let html = '';
    out.on('data', data=>{html+=data;});
    const done = new Promise((resolve,reject)=>{
      out.on('end',resolve);
      const stream = renderToPipeableStream(result,{onShellReady(){stream.pipe(out);},onError:reject});
    });
    await new Promise(resolve => setTimeout(resolve,100));
    assert.match(html,/Account navigation/);
    assert.match(html,/Session name/);
    assert.match(html,/Level 42/);
    assert.doesNotMatch(html,/Premium resolved/);
    finish(null);
    await done;
    assert.equal(guildReads,1);
    assert.match(html,/Premium resolved/);
    assert.match(html,/Choices Allowed discord-icon bot-banner/);
    assert.doesNotMatch(html,/private-token|Choices Allowed,Support/);
  } finally { finish(null); Module._load=saved; global.fetch=savedFetch; }
});
