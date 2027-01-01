/** Liest alle festen Texte der Website per TypeScript-Syntaxbaum, getrennt nach einzelnen und zweisprachigen Angaben. */
const ROOT=require('path').resolve(__dirname,'..');process.chdir(ROOT);
const fs=require('fs'),path=require('path'),ts=require('../dashboard/node_modules/typescript');
const L=/\b(language|lang|german|isGerman|de|isDe|locale|english|selected)\b/;
const PAIRFN=/^(copy|text|t|label|tr|l|L|say|both|words|pick|localized|ui|c|say2|msg|m|x|_)$/;
const out=[],pairs=[];
const tmpl=n=>ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)?n.text:ts.isTemplateExpression(n)?n.head.text+n.templateSpans.map((s,i)=>`{${i+1}}`+s.literal.text).join(''):null;
for(const folder of ['components','app','lib'])for(const p of fs.readdirSync('dashboard/'+folder,{recursive:true}).filter(p=>/\.tsx?$/.test(p))){
 const rel=folder+'/'+p; if(/i18n\/(dom-)?translations/.test(rel)||/legal-content/.test(rel))continue;
 const src=ts.createSourceFile(rel,fs.readFileSync('dashboard/'+rel,'utf8'),ts.ScriptTarget.Latest,true);
 const add=(t,vis)=>out.push([t,rel,vis]);
 (function walk(n,ctx){
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n)||ts.isTypeNode(n)||ts.isInterfaceDeclaration(n)||ts.isTypeAliasDeclaration(n))return;
  if(ts.isJsxAttribute(n)&&/^(className|style|href|src|id|key|type|role|d|viewBox|name|value|variant|size|target|rel)$/.test(n.name.getText(src))&&n.name.getText(src)!=='value')return;
  if(ts.isConditionalExpression(n)&&L.test(n.condition.getText(src))){const a=tmpl(n.whenTrue),b=tmpl(n.whenFalse);if(a!==null&&b!==null)pairs.push([rel,a,b,/\bselected\b/.test(n.condition.getText(src))]);return;}
  if(ts.isArrayLiteralExpression(n)&&n.elements.length===2){const [a,b]=n.elements.map(tmpl);if(a!==null&&b!==null&&/ |^[A-ZÄÖÜ]/.test(a)&&/ |^[A-Z]/.test(b)){pairs.push([rel,a,b,true]);return;}}
  if(ts.isObjectLiteralExpression(n)){const o={};for(const q of n.properties)if(q.name)o[q.name.getText(src).replace(/['"]/g,'')]=q.initializer;
    if(o.de&&o.en){const a=tmpl(o.de),b=tmpl(o.en);if(a!==null&&b!==null)pairs.push([rel,a,b]);return;}}
  if(ts.isCallExpression(n)&&n.arguments.length===2&&PAIRFN.test(n.expression.getText(src).split('.').pop())){const [a,b]=n.arguments.map(tmpl);if(a!==null&&b!==null){pairs.push([rel,a,b]);return;}
    if(n.arguments.every(a=>ts.isStringLiteralLike(a)||ts.isTemplateExpression(a)||ts.isConditionalExpression(a)||ts.isBinaryExpression(a)))return;}
  if(ts.isBinaryExpression(n)&&/===|!==/.test(n.operatorToken.getText(src))&&(ts.isStringLiteral(n.right)||ts.isStringLiteral(n.left)))return;
  if(ts.isCaseClause(n)){n.statements.forEach(s=>walk(s,ctx));return;}
  if(ts.isIfStatement(n)&&L.test(n.expression.getText(src))&&n.expression.getText(src).length<40)return;
  const t=tmpl(n);
  if(t!==null&&!(ts.isPropertyAssignment(n.parent)&&n.parent.name===n))add(t.trim(),/^[A-ZÄÖÜ„]/.test(t.trim())||/ /.test(t.trim()));
  if(ts.isJsxText(n)&&n.text.trim())add(n.text.trim(),'jsx');
  ts.forEachChild(n,c=>walk(c,ctx));
 })(src,'');
}
process.stdout.write(JSON.stringify({out,pairs}));
