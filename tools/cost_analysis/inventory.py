"""Offline source inventory. No execution of application code or environment reads."""
import ast
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[2]
CALL_CATEGORIES={
 'http':{'get','post','put','patch','delete','request','head','options','urlopen','urlretrieve','fetch','send_request'},
 'discord':{'send','edit','delete','fetch_message','fetch_member','fetch_channel','fetch_user','history','change_presence','sync','connect','fetch_guild','fetch_members','set_permissions','move_to'},
 'database':{'execute','executemany','executescript','commit','connect','read_image','read_images','write_image','save_file','routing_image','getconn'},
 'websocket':{'ws_connect','websocket','WebSocket','send_json','send_str','receive','send_as_json'},
 'http_client':{'ClientSession','AsyncClient','Client','Session','Pool','ConnectionPool'},
 'transfer':{'File','FileResponse','StreamingResponse','MediaGalleryItem','upload','download','download_file','read_bytes'},
 'retry_or_background':{'sleep','create_task','run_forever','retry','wait_until_ready'},
}


def inventory():
 tracked=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0')
 files=[ROOT/p for p in tracked if p and (ROOT/p).is_file()]
 rows=[];urls=[];assets=[];errors=[];sources=Counter();metadata=Counter()
 for path in files:
  relative=path.relative_to(ROOT).as_posix()
  scope='test' if any(x in path.parts for x in ('tests','fixtures')) or path.name.startswith('test_') else 'tool' if relative.startswith(('tools/','scripts/','.github/')) else 'runtime_candidate'
  if relative.startswith(('dashboard/public/','bot/assets/')):assets.append({'file':relative,'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
  executable=path.suffix in {'.py','.ts','.tsx','.js','.jsx','.mjs','.cjs','.sh','.toml','.conf'}
  references=path.suffix in {'.html','.htm','.css','.scss','.json','.yaml','.yml','.md','.txt'} or path.name.startswith('Dockerfile')
  if not executable and not references:continue
  try:source=path.read_text()
  except (OSError,UnicodeError):continue
  (sources if executable else metadata)[path.suffix or path.name]+=1
  lines=source.splitlines()
  for n,line in enumerate(lines,1):
   for match in re.finditer(r'(?:https?|wss?)://[^\s\x22\x27<>`]+',line):
    try:host=urlsplit(match[0]).hostname
    except ValueError:continue
    if host:urls.append({'file':relative,'line':n,'host':host,'scope':scope if executable else 'reference_only','client_side_possible':relative.startswith('dashboard/components/')})
  if not executable:continue
  if path.suffix=='.py':
   try:tree=ast.parse(source)
   except SyntaxError as error:errors.append({'file':relative,'line':error.lineno});continue
   class Visitor(ast.NodeVisitor):
    def __init__(self):self.stack=[]
    def visit_FunctionDef(self,node):
     self.stack.append(node.name);self.generic_visit(node);self.stack.pop()
    visit_AsyncFunctionDef=visit_FunctionDef
    def visit_Call(self,node):
     name=ast.unparse(node.func);method=name.rsplit('.',1)[-1]
     kinds=[]
     if method in CALL_CATEGORIES['http'] and any(x in name.lower() for x in ('client','session','request','http','urllib','urlopen','fetch')):kinds.append('http')
     for category,methods in CALL_CATEGORIES.items():
      if category!='http' and method in methods:kinds.append(category)
     if method=='loop' and isinstance(node.func,ast.Attribute):kinds.append('scheduled_loop')
     if kinds:
      row={'file':relative,'line':node.lineno,'function':'.'.join(self.stack),'call':name,'categories':kinds,'scope':scope}
      if 'scheduled_loop' in kinds:row['interval']={k.arg:ast.literal_eval(k.value) if isinstance(k.value,ast.Constant) else ast.unparse(k.value) for k in node.keywords if k.arg in ('seconds','minutes','hours')}
      rows.append(row)
     self.generic_visit(node)
    def visit_While(self,node):
     if isinstance(node.test,ast.Constant) and node.test.value is True:rows.append({'file':relative,'line':node.lineno,'function':'.'.join(self.stack),'call':'while True','categories':['unbounded_loop_candidate'],'scope':scope})
     self.generic_visit(node)
   Visitor().visit(tree)
  else:
   for n,line in enumerate(lines,1):
    kinds=[]
    for pattern,kind in ((r'\bfetch\s*\(','http'),(r'setInterval\s*\(|refetchInterval','poll_candidate'),(r'new WebSocket\s*\(|EventSource\s*\(','websocket'),(r'export\s+(?:(?:async\s+)?function|const)\s+(?:GET|POST|PUT|PATCH|DELETE)|\bas (?:GET|POST)\b','next_api_route'),(r'while\s+(?:true|\[)','unbounded_loop_candidate')):
     if re.search(pattern,line):kinds.append(kind)
    if kinds:rows.append({'file':relative,'line':n,'call':'static JS/config candidate','function':'','categories':kinds,'scope':scope})
 result={'commit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT).decode().strip(),'tracked_files':len(files),'source_files':dict(sources),'reference_file_counts':dict(metadata),'parse_errors':errors,'coverage':'all tracked executable source files; URL-host references additionally cover HTML/CSS/JSON/YAML/Markdown/text/Dockerfiles. AST/regex candidates are not proof of execution; dynamic URLs and SDK internals need manual review. Binary files are not executed or decoded. No untracked .env or production data is read.','call_sites':rows,'url_host_sites':urls,'assets':sorted(assets,key=lambda r:r['bytes'],reverse=True)}
 result['next_route_files']=sorted(p.relative_to(ROOT).as_posix() for p in files if p.name in {'route.ts','route.js'} and '/api/' in p.relative_to(ROOT).as_posix())
 result['counts']={k:sum(k in r['categories'] for r in rows) for k in (*CALL_CATEGORIES,'scheduled_loop','poll_candidate','next_api_route','unbounded_loop_candidate')}
 return result


if __name__=='__main__':
 import argparse
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);args=p.parse_args()
 data=inventory();args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
 print(json.dumps({k:data[k] for k in ('commit','tracked_files','source_files','counts','parse_errors')}))
