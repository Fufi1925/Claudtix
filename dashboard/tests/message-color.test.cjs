require('./security-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript');
const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/message-color.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{module:m,exports:m.exports});
const {colorHex,colorNumber,cssColor,hexToHsv,hsvToHex}=m.exports;
test('No color remains distinct from black, default and custom colours through save/reload',()=>{
 for(const raw of ['none',-1,null]){assert.equal(colorHex(raw),null);assert.equal(colorNumber(raw),-1);assert.equal(cssColor(raw),'transparent');}
 for(const raw of [0,'000000','#000000']){assert.equal(colorHex(raw),'#000000');assert.equal(colorNumber(raw),0);assert.equal(cssColor(raw),'#000000');}
 assert.equal(colorHex(undefined),'#5865F2');assert.equal(colorHex('invalid'),'#5865F2');assert.equal(colorNumber('#BE1FB6'),0xbe1fb6);assert.equal(colorHex(colorNumber('#BE1FB6')),'#BE1FB6');
});
test('Colour area and hue conversions preserve exact RGB values including greys and extremes',()=>{
 for(const hex of ['#000000','#FFFFFF','#BE1FB6','#FF0000','#00FF00','#0000FF','#808080','#FFFF00','#00FFFF','#FF00FF','#010101','#FEFDFF'])assert.equal(hsvToHex(hexToHsv(hex)),hex);
});
