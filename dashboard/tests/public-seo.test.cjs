require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
process.env.NEXTAUTH_URL='https://cloudtix.vercel.app';
const {LINK_PREVIEW_PAGES,previewBySlug,previewImagePath,previewCardImagePath}=require('../lib/link-previews.ts');
const {linkPreviewMetadata}=require('../lib/link-preview-metadata.ts');
const {publicPageStructuredData,serializeStructuredData}=require('../lib/seo.ts');
const {publicPageUrl,isLocalizedPublicPath}=require('../lib/public-seo.ts');
const {PUBLIC_FEATURES}=require('../lib/public-feature-content.ts');
const sitemap=require('../app/sitemap.ts').default;

test('public metadata matches both crawlable languages with reciprocal self-canonicals',()=>{
 for(const page of LINK_PREVIEW_PAGES.filter(p=>!p.protected))for(const lang of ['en','de']){
  const meta=linkPreviewMetadata(page,lang),url=publicPageUrl(page.path,lang);
  assert.equal(meta.alternates.canonical,url);assert.equal(meta.alternates.languages[lang],url);
  assert.equal(meta.alternates.languages['x-default'],publicPageUrl(page.path,'en'));
  assert.equal(meta.robots.index,true);assert.equal(meta.openGraph.url,url);
  assert.equal(meta.openGraph.locale,lang==='de'?'de_DE':'en_GB');assert(!('keywords' in meta));
  assert.equal(isLocalizedPublicPath(page.path),true);
 }
 assert.match(linkPreviewMetadata(previewBySlug('home'),'en').title.absolute,/Discord Bot/);
 assert.notEqual(linkPreviewMetadata(previewBySlug('home'),'en').description,linkPreviewMetadata(previewBySlug('home'),'de').description);
 assert.equal(publicPageUrl('/docs?tracking=test#setup','de'),'https://cloudtix.vercel.app/docs?lang=de');
});
test('private routes and preview deployments stay out of search',()=>{
 for(const page of LINK_PREVIEW_PAGES.filter(p=>p.protected)){
  assert.equal(linkPreviewMetadata(page).robots.index,false);assert.equal(publicPageStructuredData(page),null);
  assert(!linkPreviewMetadata(page).alternates.languages);assert(!isLocalizedPublicPath(page.path));
 }
 const previous=process.env.VERCEL_ENV;try{process.env.VERCEL_ENV='preview';assert.equal(linkPreviewMetadata(previewBySlug('home')).robots.index,false)}finally{if(previous===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=previous}
});
test('sitemap contains both language versions, no private routes or invented modification dates',()=>{
 const map=sitemap(),urls=new Set(map.map(p=>p.url));assert.equal(map.length,urls.size);
 for(const page of LINK_PREVIEW_PAGES)for(const lang of ['en','de'])assert.equal(urls.has(publicPageUrl(page.path,lang)),!page.protected);
 for(const entry of map){assert(!entry.lastModified);if(!new URL(entry.url).pathname.startsWith('/team/'))assert(entry.alternates.languages.en&&entry.alternates.languages.de)}
});
test('structured data represents the visible page and real breadcrumbs without invented ratings',()=>{
 const page=previewBySlug('features-music'),data=publicPageStructuredData(page,'de'),graph=data['@graph'];
 assert.equal(graph.find(x=>x['@type']==='WebSite').alternateName,'CloudTIX Bot');
 assert.equal(graph.find(x=>x['@type']==='WebPage').url,'https://cloudtix.vercel.app/features/music?lang=de');
 assert.deepEqual(graph.find(x=>x['@type']==='BreadcrumbList').itemListElement.map(x=>x.position),[1,2,3]);
 const json=serializeStructuredData(data);assert(!/aggregateRating|reviewCount|FAQPage|SoftwareApplication/.test(json));
 const escaped=serializeStructuredData({name:'</script><script>alert(1)</script>'});assert(!escaped.includes('<'));assert.equal(JSON.parse(escaped).name,'</script><script>alert(1)</script>');
});
test('feature guides are distinct, bilingual and reuse an existing image',()=>{
 assert.equal(PUBLIC_FEATURES.length,4);const titles=new Set();
 for(const feature of PUBLIC_FEATURES){for(const lang of ['en','de']){assert(feature.intro[lang].length>100);assert(feature.sections.every(s=>s.text[lang].length>150));assert.equal(feature.steps.length,3);titles.add(feature.title[lang])}assert.equal(previewImagePath(previewBySlug('features-'+feature.slug)),previewImagePath(previewBySlug('home')))}
 assert.equal(titles.size,8);
 assert.match(PUBLIC_FEATURES.find(f=>f.slug==='music').sections[1].text.en,/not a direct stream/);
});

test('real middleware forwards only validated URL languages, never trusts supplied SEO headers',async()=>{
 process.env.WARTUNG='false';delete process.env.DASHBOARD_API_KEY;
 const {NextRequest}=require('next/server'),middleware=require('../middleware.ts').default;
 const request=(path,headers={})=>new NextRequest('https://cloudtix.vercel.app'+path,{headers});
 let response=await middleware(request('/features/music?lang=de',{'x-cloudtix-public-language':'en','x-cloudtix-public-page':'dashboard'}));
 assert.equal(response.headers.get('x-middleware-request-x-cloudtix-public-language'),'de');assert.equal(response.headers.get('x-middleware-request-x-cloudtix-public-page'),'features-music');
 response=await middleware(request('/features/music?lang=en',{cookie:'website-language=de'}));assert.equal(response.headers.get('x-middleware-request-x-cloudtix-public-language'),'en');
 response=await middleware(request('/features/music?lang=invalid',{'x-cloudtix-public-language':'de'}));assert.equal(response.headers.get('x-middleware-request-x-cloudtix-public-language'),'en');
 response=await middleware(request('/not-a-public-page',{'x-cloudtix-public-language':'de','x-cloudtix-public-page':'home'}));assert.equal(response.headers.get('x-middleware-request-x-cloudtix-public-language'),null);assert.equal(response.headers.get('x-middleware-request-x-cloudtix-public-page'),null);
});

test('every page has a still for Open Graph and an animation for Discord',()=>{
 const fs=require('node:fs'),path=require('node:path'),file=url=>path.join(__dirname,'../public',url.split('?')[0]);
 const gifs=new Set();
 for(const page of LINK_PREVIEW_PAGES){
  const png=fs.readFileSync(file(previewImagePath(page))),gif=fs.readFileSync(file(previewCardImagePath(page)));
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630]);
  assert.equal(gif.subarray(0,6).toString(),'GIF89a');assert(gif.length<4*1024*1024);gifs.add(previewCardImagePath(page));
 }
 assert.equal(gifs.size,21);
 // All dashboard files together have to stay below the upload limit of the hosting plan.
 const folder=path.join(__dirname,'../public/link-previews');
 assert(fs.readdirSync(folder).reduce((sum,name)=>sum+fs.statSync(path.join(folder,name)).size,0)<55*1024*1024);
});
