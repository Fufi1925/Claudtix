"""Build bundled EN/DE copy from fixed user-visible source strings, never runtime data.

Run explicitly with --translate to refresh missing entries via Google's public
translation endpoint. Existing reviewed pairs take precedence at runtime.
No network service is used by the running bot or dashboard.
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import argparse, ast, difflib, hashlib, html, json, re, subprocess, time
import urllib.parse, urllib.request
from itertools import product

ROOT = Path(__file__).resolve().parents[1]
NATURAL = re.compile(r"[A-Za-zÄÖÜäöüß]{2,}[ \n][A-Za-zÄÖÜäöüß{]|[äöüÄÖÜß]")
PROTECTED = re.compile(r"```[\s\S]*?```|`[^`\n]+`|<a?:\w+:\d+>|<[@#][!&]?\d+>|https?://[^\s)<>]+|\{[^{}\n]*\}|\b(?:CloudTIX|Discord|OAuth2|CAPTCHA|Turnstile|Components V2|YouTube|Twitch|Spotify|SoundCloud|Lavalink|GitHub)\b")
QUALITY_ISSUES = []


def literal_choices(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return [node.value]
    if isinstance(node, ast.IfExp):
        left, right = literal_choices(node.body), literal_choices(node.orelse)
        if left and right:
            return left + right
    return []


def conditional_frames(node):
    """Expand authored status choices, keeping names/IDs as opaque slots."""
    choices, index, expanded = [], 0, False
    for part in node.values:
        if isinstance(part, ast.Constant):
            choices.append([str(part.value)])
        else:
            fixed = literal_choices(part.value) if isinstance(part.value, ast.IfExp) else []
            choices.append(fixed or ["{" + str(index) + "}"])
            expanded |= bool(fixed)
            index += 1
    count = 1
    for options in choices: count *= len(options)
    if expanded and count <= 16:
        return ["".join(parts) for parts in product(*choices)]
    return []


def public_bot_copy():
    values = set()
    for folder in ("cogs", "utils", "api/routes"):
        for path in (ROOT / "bot" / folder).rglob("*.py"):
            if path.name in ("guild_i18n.py", "dm_i18n.py"):
                continue
            tree = ast.parse(path.read_text())
            parents = {child: node for node in ast.walk(tree) for child in ast.iter_child_nodes(node)}
            for node in ast.walk(tree):
                ancestor = node
                internal = False
                while ancestor in parents:
                    ancestor = parents[ancestor]
                    if isinstance(ancestor, ast.Call):
                        call = ast.unparse(ancestor.func)
                        if call == "print" or re.search(r"(?:logger|logging|LOG|log)\.(?:debug|info|warning|error|exception|critical)$|^re\.(?:compile|search|match|sub|fullmatch)$", call):
                            internal = True; break
                if internal:
                    continue
                direct_label = False
                if isinstance(node, ast.Constant) and isinstance(node.value, str):
                    parent = parents.get(node)
                    if isinstance(parent, (ast.JoinedStr, ast.Expr)):
                        continue
                    direct_label = isinstance(parent, ast.keyword) and parent.arg in ("title", "label", "placeholder", "description", "content")
                    value = node.value
                elif isinstance(node, ast.JoinedStr):
                    parts, index = [], 0
                    for part in node.values:
                        if isinstance(part, ast.Constant): parts.append(str(part.value))
                        else: parts.append("{" + str(index) + "}"); index += 1
                    value = "".join(parts)
                else:
                    continue
                if re.match(r"^\s*(?:You are (?:CloudTIX|Cloudy|the strictly|a helpful|a friendly)|Du bist (?:der streng|der Ticket-Assistent|CloudTIX|Cloudy)|Return JSON:|Erlaubte Operationen:)", value):
                    continue
                if value.lstrip().startswith(("Reply only in ", "Write all explanatory prose in ", "Write explanatory prose in ", ". Preserve names, code,")):
                    continue
                if value == "Server-language panel refresh will retry (%s)":
                    continue
                # Short acknowledgements such as "{0} Gegeben: **{1}**"
                # contain only one word, but are still visible command copy.
                short_frame = re.search(r"\{\d+\}", value) and re.search(r"[A-Za-zÄÖÜäöüß]{3,}\s*[:!?](?:\*\*)?(?:\s|$)", value)
                if not 2 <= len(value) <= 4000 or not (NATURAL.search(value) or direct_label or short_frame):
                    continue
                if re.match(r"^\s*(?:SELECT|UPDATE|INSERT|CREATE|ALTER|DELETE|PRAGMA|DROP|WITH)\b", value, re.I):
                    continue
                if re.search(r"\bLIKE\s+\?|\bESCAPE\s+['\"]", value):
                    continue
                if re.search(r"\b(?:def |from \w+ import|import \w+|async def|sys\.|os\.getenv|console\.|SELECT .* FROM|CREATE TABLE)\b", value):
                    continue
                if re.search(r"\b(?:Bearer |sk-[A-Za-z0-9]{20}|gh[pousr]_[A-Za-z0-9]|postgres(?:ql)?://|mysql://|redis://)", value):
                    continue
                values.add(value)
                if isinstance(node, ast.JoinedStr): values.update(conditional_frames(node))
    return values


def website_copy():
    code = r"""
const fs=require('fs'),ts=require('./dashboard/node_modules/typescript');
let result=new Set();
for(const folder of ['dashboard/components','dashboard/app','dashboard/lib']){
 for(const p of fs.readdirSync(folder,{recursive:true}).filter(p=>/\.tsx?$/.test(p))){
  const file=folder+'/'+p;if(/i18n\/dom-translations|i18n\/translations/.test(file))continue;
  const tree=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
  function walk(n){
   let ancestor=n.parent;
   while(ancestor && !ts.isSourceFile(ancestor)){
    if(ts.isJsxAttribute(ancestor) && ['className','style'].includes(ancestor.name.text))return;
    ancestor=ancestor.parent;
   }
   if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)||ts.isJsxText(n))result.add(n.text.trim());
   if(ts.isTemplateExpression(n))result.add(n.head.text+n.templateSpans.map((s,i)=>'{'+(i+1)+'}'+s.literal.text).join(''));
   ts.forEachChild(n,walk);
  }walk(tree);
 }
}process.stdout.write(JSON.stringify([...result]));
"""
    result = json.loads(subprocess.check_output(["node", "-e", code], cwd=ROOT))
    return {html.unescape(value) for value in result if 2 <= len(value) <= 4000 and NATURAL.search(value) and not re.match(r"^\s*(?:You are (?:CloudTIX|Cloudy|the strictly|a helpful|a friendly)|Du bist (?:der streng|CloudTIX|Cloudy))", value) and not re.search(r"(?:@/|className|=>|function\(|SELECT |CREATE TABLE|\b(?:px|py|mt|bg|text|border)-)|^(?:ct-|cloudtix-|data-|--)", value)}


def reviewed_keys():
    code = """const fs=require('fs'),ts=require('./dashboard/node_modules/typescript'),vm=require('vm'),m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('dashboard/lib/i18n/dom-translations.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:m.exports,module:m,require:()=>({default:[]})});process.stdout.write(JSON.stringify(m.exports.phrasePairs));"""
    pairs = json.loads(subprocess.check_output(["node", "-e", code], cwd=ROOT))
    pairs += [[row["de"], row["en"]] for row in json.loads((ROOT / "bot/utils/dm_translations.json").read_text())]
    return pairs, {text for row in pairs for text in row}


def mask(value, segment=0):
    tokens = []
    def replace(match):
        tokens.append(match[0]); return f"ZXQ{segment:05d}P{len(tokens)-1:04d}QXZ"
    return PROTECTED.sub(replace, value), tokens


def translate_batch(batch, language):
    prepared = [mask(value, index) for index, value in enumerate(batch)]
    query = "\n".join(f"[[CLOUDTIX_SEGMENT_{i:05d}]]\n{value[0]}" for i, value in enumerate(prepared))
    url = "https://translate.googleapis.com/translate_a/single?" + urllib.parse.urlencode({"client": "gtx", "sl": "de" if language == "en" else "en", "tl": language, "dt": "t", "q": query})
    with urllib.request.urlopen(url, timeout=45) as response:
        data = json.load(response)
    text = "".join(row[0] for row in data[0] if row[0])
    chunks = re.split(r"\[\[\s*CLOUDTIX_SEGMENT_(\d{5})\s*\]\]", text)
    mapped = {int(chunks[i]): chunks[i+1].strip() for i in range(1, len(chunks), 2)}
    if len(mapped) != len(batch): raise ValueError("Translation split changed; refusing incomplete catalog")
    result = {}
    for index, original in enumerate(batch):
        value = mapped[index]
        valid = True
        for number, token in enumerate(prepared[index][1]):
            marker = f"ZXQ{index:05d}P{number:04d}QXZ"
            if value.count(marker) != 1:
                QUALITY_ISSUES.append({"source": original, "language": language, "received": value, "reason": "protected token changed"})
                valid = False; break
            value = value.replace(marker, token)
        if not valid:
            result[original] = None; continue
        if set(re.findall(r"\{\d+\}", original)) != set(re.findall(r"\{\d+\}", value)):
            QUALITY_ISSUES.append({"source": original, "language": language, "received": value, "reason": "parameter changed"})
            result[original] = None; continue
        # Keep source whitespace stable for Markdown paragraphs and separators.
        result[original] = value
    return result


def main():
    parser = argparse.ArgumentParser(); parser.add_argument("--translate", action="store_true"); args = parser.parse_args()
    pairs, known = reviewed_keys()
    bot, website = public_bot_copy(), website_copy()
    output = ROOT / "bot/utils/guild_translations.json"
    previous = json.loads(output.read_text()) if output.exists() else []
    cache = {row[0]: row for row in previous if row[0] not in known}
    cache_path = Path("/tmp/cloudtix-language-build-cache.json")
    if cache_path.exists(): cache.update({row[0]: row for row in json.loads(cache_path.read_text())})
    overrides = json.loads((ROOT / "tools/i18n_work/guild_overrides.json").read_text())
    cache.update({row[0]: row for row in overrides})
    pending = sorted((bot | website) - known - cache.keys())
    print(json.dumps({"bot_frames": len(bot), "website_frames": len(website), "missing": len(pending)}), flush=True)
    if pending and not args.translate: raise SystemExit("Missing translations: run explicitly with --translate")
    batches, batch, size = [], [], 0
    for value in pending:
        if batch and size + len(value) > 1700: batches.append(batch); batch, size = [], 0
        batch.append(value); size += len(value) + 35
    if batch: batches.append(batch)
    translated = {"en": {}, "de": {}}
    with ThreadPoolExecutor(max_workers=3) as pool:
        jobs = {pool.submit(translate_batch, batch, language): (batch, language) for batch in batches for language in ("en", "de")}
        try:
            for index, future in enumerate(as_completed(jobs), 1):
                batch, language = jobs[future]
                translated[language].update(future.result())
                for value in batch:
                    if translated["en"].get(value) is not None and translated["de"].get(value) is not None:
                        cache[value] = [value, translated["en"][value], translated["de"][value]]
                cache_path.write_text(json.dumps(list(cache.values()), ensure_ascii=False))
                if index % 20 == 0: print(f"Translated {index}/{len(jobs)} batches", flush=True)
        except BaseException:
            for future in jobs: future.cancel()
            raise
    # The reviewed website/DM entries are included in the bot pack; original
    # source is a third lookup key for generated text with corrected spelling.
    reviewed = [[de, en, de] for de, en in pairs]
    rows = sorted(row for row in cache.values() if row[0] in bot | website)
    # Preserve original wording/whitespace in its original language instead of
    # accepting unnecessary paraphrases (e.g. "made private" -> "privately").
    for row in rows:
        ratios = [difflib.SequenceMatcher(None, row[0], row[index], autojunk=False).ratio() for index in (1, 2)]
        best = 1 if ratios[0] > ratios[1] else 2
        if max(ratios) >= .68 and abs(ratios[0] - ratios[1]) >= .15: row[best] = row[0]
    rows = [row for row in rows if row[0] not in {entry[0] for entry in overrides}] + overrides
    output.write_text(json.dumps(reviewed + rows, ensure_ascii=False, separators=(",", ":")) + "\n")
    (ROOT / "bot/utils/guild_copy_overrides.json").write_text(json.dumps(overrides, ensure_ascii=False, indent=2) + "\n")
    web_rows = overrides + [row for row in rows if row[0] in website and row[0] not in {entry[0] for entry in overrides}]
    (ROOT / "dashboard/lib/i18n/generated-copy.json").write_text(json.dumps(web_rows, ensure_ascii=False, separators=(",", ":")) + "\n")
    Path('/tmp/cloudtix-language-quality-issues.json').write_text(json.dumps(QUALITY_ISSUES, ensure_ascii=False, indent=2))
    print(json.dumps({"bundled_bot_entries": len(reviewed) + len(rows), "bundled_website_entries": len(web_rows)}), flush=True)
    missing = sorted((bot | website) - known - cache.keys())
    Path('/tmp/cloudtix-language-untranslated.json').write_text(json.dumps(missing, ensure_ascii=False, indent=2))
    if missing: raise SystemExit(f"{len(missing)} frames require manual review; incomplete entries were not accepted")


if __name__ == "__main__": main()
