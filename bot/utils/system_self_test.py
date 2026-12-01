"""Read-only runtime audit plus credential-free, network-blocked test children."""
from __future__ import annotations

import ast
import asyncio
import gzip
import inspect
import json
import logging
import os
from pathlib import Path
import sys
import tempfile
import time
from urllib.parse import urlsplit
from utils.self_test_process import bounded_work, memory_snapshot, release_diagnostic_memory

import discord
from discord.ext import tasks

BOT_ROOT = Path(__file__).resolve().parents[1]
def authorized(user_id):
    from utils.owner_louckup import owner_ids
    configured = {x.strip() for x in os.getenv('SELF_TEST_OWNER_IDS', '').split(',') if x.strip()}
    return str(user_id) in (configured & owner_ids())

TRIGGER = '>test-all'
TEST_SERVER_ID = 1577417570686992404
TEST_SERVER_TRIGGER = '>test-server'
log = logging.getLogger(__name__)

# The child inherits no application credentials. It can use socketpair for
# asyncio, but cannot contact Discord, PostgreSQL, the local API or the web.
CHILD = '''
import socket, sys, runpy, unittest, ast, inspect, asyncio, os, subprocess, atexit, json
# Kernel cleanup also covers test-created children with a new session/group.
if sys.platform.startswith('linux'):
    import ctypes, signal
    # If the provider exhausts container RAM, prefer this disposable test
    # over the live bot. Positive adjustment requires no elevated privilege.
    try:
        with open('/proc/self/oom_score_adj', 'w') as score: score.write('1000')
    except OSError:
        pass
    if ctypes.CDLL(None, use_errno=True).prctl(1, signal.SIGKILL, 0, 0, 0) != 0:
        raise OSError(ctypes.get_errno(), 'Cannot arm test parent-death signal')
    expected_parent = int(os.environ.get('CLOUDTIX_SELFTEST_PARENT', os.getppid()))
    if os.getppid() != expected_parent:
        os._exit(125)
import weakref
fixture_sockets = weakref.WeakKeyDictionary()
original_bind = socket.socket.bind
def fixture_bind(self, address):
    result = original_bind(self, address)
    if self.family in (socket.AF_INET, socket.AF_INET6) and isinstance(address, tuple) and address[1] == 0:
        fixture_sockets[self] = (self.family, self.getsockname()[1])
    return result
socket.socket.bind = fixture_bind
def fixture_address(sock, address):
    return (isinstance(address, tuple) and address[0] in ('127.0.0.1','::1','localhost')
        and any(listener.fileno() >= 0 and value == (sock.family,address[1]) for listener,value in list(fixture_sockets.items())))
def blocked(self, *args, **kwargs):
    if self.family in (socket.AF_INET, socket.AF_INET6) and not fixture_address(self,args[0] if args else None):
        raise PermissionError('Network disabled in isolated self-test')
    return original_connect(self, *args, **kwargs)
original_connect = socket.socket.connect
original_connect_ex = socket.socket.connect_ex
socket.socket.connect = blocked
def blocked_ex(self,address):
    if self.family in (socket.AF_INET,socket.AF_INET6) and not fixture_address(self,address):
        raise PermissionError('Network disabled in isolated self-test')
    return original_connect_ex(self,address)
socket.socket.connect_ex = blocked_ex
original_sendto = socket.socket.sendto
def blocked_sendto(self,data,*args):
    if self.family in (socket.AF_INET,socket.AF_INET6) and not fixture_address(self,args[-1] if args else None):
        raise PermissionError('Network disabled in isolated self-test')
    return original_sendto(self,data,*args)
socket.socket.sendto = blocked_sendto
original_popen = subprocess.Popen
def guarded_popen(args, *positional, **kwargs):
    values = list(args) if isinstance(args, (list, tuple)) else []
    child_env = kwargs.get('env') if kwargs.get('env') is not None else os.environ
    import shutil
    node = shutil.which('node')
    if values and node and os.path.realpath(shutil.which(str(values[0])) or str(values[0])) == os.path.realpath(node):
        guard = os.environ.get('CLOUDTIX_SELFTEST_NODE_GUARD')
        if (kwargs.get('shell') or kwargs.get('start_new_session') or kwargs.get('process_group',-1) not in (-1,None)
            or not guard or child_env.get('CLOUDTIX_SELFTEST_NODE_GUARD') != guard):
            raise PermissionError('Only isolated Node test processes are allowed')
        kwargs['env'] = dict(child_env,NODE_OPTIONS='--require='+guard)
        kwargs['close_fds'] = True
        return original_popen(args,*positional,**kwargs)
    same_guard = child_env.get('PYTHONPATH') == os.environ.get('PYTHONPATH')
    if not same_guard:
        try:
            current = os.path.join(os.environ['PYTHONPATH'].split(os.pathsep)[0], 'sitecustomize.py')
            candidate = os.path.join(child_env['PYTHONPATH'].split(os.pathsep)[0], 'sitecustomize.py')
            with open(current,'rb') as first, open(candidate,'rb') as second:
                same_guard = first.read() == second.read()
        except (KeyError, OSError): pass
    if (not values or kwargs.get('shell') or os.path.realpath(str(values[0])) != os.path.realpath(sys.executable)
        or any(flag in values[1:] for flag in ('-I','-S','-E'))
        or not same_guard):
        raise PermissionError('Only isolated Python child processes are allowed')
    kwargs['env'] = dict(child_env, CLOUDTIX_SELFTEST_PARENT=str(os.getpid()))
    return original_popen(args, *positional, **kwargs)
subprocess.Popen = guarded_popen
original_posix_spawn = getattr(os, 'posix_spawn', None)
if original_posix_spawn is not None:
    def guarded_posix_spawn(executable, args, env, **kwargs):
        # Reuse the exact Python/guard validation used for Popen without
        # starting another process as a side effect.
        values = list(args)
        if os.path.realpath(str(executable)) != os.path.realpath(sys.executable):
            raise PermissionError('Only isolated Python child processes are allowed')
        child_guard = os.path.join(env.get('PYTHONPATH','').split(os.pathsep)[0], 'sitecustomize.py')
        own_guard = os.path.join(os.environ['PYTHONPATH'].split(os.pathsep)[0], 'sitecustomize.py')
        try:
            with open(child_guard,'rb') as first, open(own_guard,'rb') as second:
                same_guard = first.read() == second.read()
        except OSError: same_guard = False
        if not same_guard or any(flag in values[1:] for flag in ('-I','-S','-E')):
            raise PermissionError('Only isolated Python child processes are allowed')
        env = dict(env, CLOUDTIX_SELFTEST_PARENT=str(os.getpid()))
        return original_posix_spawn(executable,args,env,**kwargs)
    os.posix_spawn = guarded_posix_spawn
calls = set()
executed_assertions = set()
# The worker uses native spawn without cwd/asyncio hooks. Only this test
# entry point changes cwd; ordinary protected grandchildren keep theirs.
os.chdir(os.environ['CLOUDTIX_SELFTEST_ROOT'])
import faulthandler, resource, time
seconds = max(.01, float(os.environ.get('CLOUDTIX_SELFTEST_DEADLINE', time.monotonic()+float(os.environ['CLOUDTIX_SELFTEST_SECONDS'])))-time.monotonic()-.2)
faulthandler.dump_traceback_later(seconds, exit=True)
resource.setrlimit(resource.RLIMIT_FSIZE,(8*1024*1024,8*1024*1024))
os.nice(10)
prefix = os.environ.get('CLOUDTIX_CODE_ROOT','') + os.sep
def profile(frame, event, arg):
    if event == 'call' and len(calls) < 30000:
        code = frame.f_code
        if code.co_filename.startswith(prefix) and '/tests/' not in code.co_filename:
            calls.add((code.co_filename[len(prefix):], code.co_qualname))
def trace_assertions(frame, event, arg):
    if frame.f_code.co_filename == path:
        if event == 'line' and frame.f_lineno in assertion_lines:
            executed_assertions.add(frame.f_lineno)
        return trace_assertions
    return None
def save_coverage():
    sys.setprofile(None)
    target = os.environ.get('CLOUDTIX_COVERAGE_FILE')
    if target:
        with open(target,'w') as output: json.dump(sorted(calls),output)
atexit.register(save_coverage)
sys.setprofile(profile)
path = sys.argv[1]
sys.argv = [path]
sys.path.insert(0, os.path.dirname(path))
tree = ast.parse(open(path, encoding='utf-8').read())
assertion_lines = {node.lineno for node in ast.walk(tree) if isinstance(node, ast.Assert)}
has_main = any(isinstance(n, ast.If) and '__name__' in ast.unparse(n.test) for n in tree.body)
pytest_test = (not has_main and any(isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name.startswith('test_') and node.args.args for node in tree.body)) or any(isinstance(node, (ast.Import, ast.ImportFrom)) and
    (getattr(node, 'module', '') or '').startswith(('pytest','pytest_asyncio')) or
    isinstance(node, ast.Import) and any(alias.name.startswith('pytest') for alias in node.names) for node in ast.walk(tree))
if pytest_test:
    os.environ['PYTEST_DISABLE_PLUGIN_AUTOLOAD'] = '1'
    import pytest
    code = pytest.main([path, '-q', '-p', 'no:cacheprovider', '-p', 'pytest_asyncio.plugin'])
    sys.exit(77 if code == 5 else code)
elif any(isinstance(n, ast.If) and '__name__' in ast.unparse(n.test) for n in tree.body):
    runpy.run_path(path, run_name='__main__')
else:
    sys.settrace(trace_assertions)
    namespace = runpy.run_path(path, run_name='isolated_self_test')
    sys.settrace(None)
    suite = unittest.TestSuite()
    for value in namespace.values():
        if inspect.isclass(value) and issubclass(value, unittest.TestCase):
            suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(value))
    count = suite.countTestCases()
    if count:
        result = unittest.TextTestRunner(verbosity=1).run(suite)
        if not result.wasSuccessful(): sys.exit(1)
    for name, value in namespace.items():
        if name.startswith('test_') and inspect.isfunction(value):
            if inspect.signature(value).parameters:
                print('NOT_EXECUTED fixture required: '+name)
                continue
            count += 1
            result = value()
            if inspect.isawaitable(result): asyncio.run(result)
    if not count and executed_assertions: count = 1
    if not count: sys.exit(77)
'''


def inventory(bot, guild):
    commands = []
    for command in bot.walk_commands():
        commands.append({'name': command.qualified_name, 'kind': 'prefix',
            'registration': 'pass' if callable(command.callback) else 'fail',
            'execution': 'not_executed', 'reason': 'Benötigt Benutzerkontext; keine echte Moderationsaktion.'})
    for command in bot.tree.walk_commands():
        callback = getattr(command, 'callback', None)
        commands.append({'name': command.qualified_name, 'kind': 'slash',
            'registration': 'pass' if callback is not None or isinstance(command, discord.app_commands.Group) else 'fail',
            'execution': 'not_executed', 'reason': 'Kein synthetischer Aufruf mit echten Nutzern.'})
    cogs = []
    for name, cog in bot.cogs.items():
        loops = []
        for key, value in vars(type(cog)).items():
            if isinstance(value, tasks.Loop):
                loop = getattr(cog, key)
                loops.append({'name': key, 'running': loop.is_running(), 'failed': loop.failed()})
        cogs.append({'name': name, 'module': type(cog).__module__,
            'listeners': [name for name, _ in cog.get_listeners()], 'loops': loops})
    from utils import guild_modules
    modules = [{'name': key, 'enabled_here': guild_modules.is_enabled(guild.id if guild else None, key),
        'execution': 'see_isolated_tests', 'coverage': 'Keine pauschale Funktionsfreigabe.'}
        for key in sorted(guild_modules.MODULE_KEYS)]
    views = []
    store = getattr(getattr(bot, '_connection', None), '_view_store', None)
    for message_id, entries in list(getattr(store, '_views', {}).items()):
        for (kind, custom_id), item in list(entries.items()):
            views.append({'message_id': str(message_id) if message_id else None,
                'custom_id': custom_id, 'component_type': kind,
                'callback': 'pass' if callable(item.callback) else 'fail'})
    from utils.feature_services import runtime
    return {'ready': bot.is_ready(), 'latency_ms': round(bot.latency*1000, 2) if bot.latency == bot.latency else None,
        'cogs': cogs, 'commands': commands, 'modules': modules, 'registered_components': views,
        'failed_extensions': list(runtime.failed_extensions)}


def source_inventory():
    result = []
    directories = (BOT_ROOT/directory for directory in ('cogs', 'utils', 'api', 'core', 'database', 'games', 'lang'))
    groups = [list(BOT_ROOT.glob('*.py')), *(list(directory.rglob('*.py')) for directory in directories)]
    for paths in groups:
        for path in sorted(paths):
            entry = {'path': path.relative_to(BOT_ROOT).as_posix()}
            try:
                tree = ast.parse(path.read_text(encoding='utf-8'))
                compile(tree, str(path), 'exec')
                functions = []
                def visit(node, stack=(), in_function=False):
                    if isinstance(node, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
                        stack = (*stack, *(['<locals>'] if in_function else []), node.name)
                        in_function = not isinstance(node, ast.ClassDef)
                        if in_function:
                            functions.append({'name':'.'.join(stack), 'line':node.lineno, 'execution':'not_executed'})
                    for child in ast.iter_child_nodes(node):
                        visit(child, stack, in_function)
                visit(tree)
                entry.update(status='pass', functions=functions)
            except Exception as error:
                entry.update(status='fail', error=type(error).__name__)
            result.append(entry)
    return result


def panel_references(db, path, guild_id):
    """Configured feature messages first; broad artwork registries are discovery only."""
    panels = []
    tables = [row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]
    for table in tables:
        quoted = '"'+table.replace('"', '""')+'"'
        columns = {row[1] for row in db.execute('PRAGMA table_info('+quoted+')')}
        if 'guild_id' not in columns:
            continue
        if table == 'open_tickets' and {'channel_id','closed_at'} <= columns:
            for cid, closed in db.execute('SELECT channel_id,closed_at FROM open_tickets WHERE guild_id=?', (guild_id,)):
                if str(cid or '').isdigit() and int(cid):
                    panels.append({'database':path,'table':table,'channel_id':str(cid),'message_id':None,'closed':bool(closed)})
        # Logs, send-job receipts and legacy migration queues are not panels.
        feature_table = table in {'Giveaway','teamlist','teamlist_messages','todo_tasks','reaction_roles','honeypot','sticky_messages','panel_refs'}
        if not (feature_table or table.endswith('_panels') or {'panel_channel_id','panel_message_id'} <= columns):
            continue
        pair = next(((channel,message) for channel,message in (
            ('panel_channel_id','panel_message_id'),('channel_id','message_id'))
            if channel in columns and message in columns),None)
        if pair is None:
            continue
        channel,message = pair
        optional = [name for name in ('private','ended','ends_at','status','enabled') if name in columns]
        projection = ','.join('"'+name+'"' for name in (channel,message,*optional))
        for row in db.execute(f'SELECT {projection} FROM {quoted} WHERE guild_id=?',(guild_id,)):
            cid,mid,*values = row
            metadata = dict(zip(optional,values))
            if str(cid or '').isdigit() and str(mid or '').isdigit() and int(cid) and int(mid):
                panel = {'database':path,'table':table,'channel_id':str(cid),'message_id':str(mid),
                    'discovery_only':table=='panel_refs','display_only':table in {'teamlist','teamlist_messages','support_queue'}}
                if table=='custom_command_panels' and metadata.get('private'):
                    panel['audit_unavailable'] = 'Privates Discord-Panel kann nicht über die Kanal-API abgerufen werden'
                if table=='Giveaway' and metadata.get('ended'):
                    panel['audit_unavailable'] = 'Abgeschlossenes Giveaway; historischer Nachrichteneintrag'
                if table=='todo_tasks' and metadata.get('status') in {'done','closed','completed'}:
                    panel['audit_unavailable'] = 'Abgeschlossene Aufgabe; historische Nachricht'
                if table=='verification_config' and metadata.get('enabled')==0:
                    panel['display_only'] = True
                panels.append(panel)
    return panels


def storage_audit(guild_id):
    from database import runtime, store
    output, panels = [], []
    deadline = time.monotonic()+18
    def inspect_image(path, payload):
        db = runtime.native_connect(':memory:')
        try:
            db.deserialize(payload)
            db.set_progress_handler(lambda:int(time.monotonic()>=deadline),10000)
            healthy = db.execute('PRAGMA quick_check').fetchall() == [('ok',)]
            output.append({'path': path, 'status': 'pass' if healthy else 'fail'})
            if healthy and guild_id:
                panels.extend(panel_references(db,path,guild_id))
        finally:
            db.close()
    def permitted(path,size):
        if time.monotonic()>=deadline:
            output.append({'path':path,'status':'not_executed','reason':'Datenbank-Zeitbudget erreicht'})
            return False
        headroom = memory_snapshot()['headroom_bytes']
        budget = 16*1024*1024
        if headroom is not None:
            budget = min(budget,max(0,(headroom-64*1024*1024)//4))
        if size>budget:
            output.append({'path':path,'status':'not_executed','reason':'Speicherbudget des Datenbankchecks erreicht','size_bytes':size})
            return False
        return True
    if runtime.enabled():
        with store.pool().connection() as db:
            db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
            if not store.ready(db):
                raise RuntimeError('Authoritative storage is not ready')
            metadata = db.execute('SELECT path,sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY path', (store.scope(),)).fetchall()
            # Never retain every database image in the live bot at once.
            for row in metadata:
                if not permitted(row[0],row[2]):
                    continue
                images = store.read_images(db,[row])
                try:
                    inspect_image(row[0],images[row[0]])
                finally:
                    images.clear()
                    release_diagnostic_memory(collect=False)
    else:
        for path in sorted(Path('db').glob('*.db')):
            try:
                if not permitted(path.name,path.stat().st_size):
                    continue
                db = runtime.native_connect(f'file:{path.resolve()}?mode=ro', uri=True)
                try:
                    inspect_image(path.name, db.serialize())
                finally:
                    db.close()
            except Exception as error:
                output.append({'path': path.name, 'status': 'fail', 'error': type(error).__name__})
    release_diagnostic_memory()
    return {'databases': output, 'stored_panels': panels}


async def panel_audit(bot, guild, panels):
    semaphore = asyncio.Semaphore(2)
    seen = set()
    async def check(panel):
        result = dict(panel)
        if panel.get('audit_unavailable'):
            return {**result,'status':'not_executed','reason':panel['audit_unavailable']}
        async with semaphore:
            try:
                lookup = getattr(guild, 'get_channel_or_thread', guild.get_channel)
                channel = lookup(int(panel['channel_id']))
                if channel is None:
                    # A cache miss alone is not proof that a saved panel is broken.
                    async with asyncio.timeout(5):
                        channel = await bot.fetch_channel(int(panel['channel_id']))
                    if getattr(getattr(channel,'guild',None),'id',None)!=guild.id:
                        result.update(status='not_executed',reason='Kanal gehört nicht zum aufrufenden Server')
                        return result
                async with asyncio.timeout(10):
                    if panel['message_id'] is None:
                        from cogs.commands.ticket import TicketCog
                        message = None
                        async for candidate in channel.history(limit=50, oldest_first=not panel['closed']):
                            if candidate.author.id != bot.user.id:
                                continue
                            candidate_view = (discord.ui.LayoutView if candidate.flags.components_v2 else discord.ui.View).from_message(candidate)
                            expected = {'c_reopen','c_delete'} if panel['closed'] else {'t_close','t_claim','t_tools'}
                            if any(getattr(item,'custom_id',None) in expected for item in candidate_view.walk_children()):
                                message = candidate
                                break
                        if message is None:
                            result.update(status='warning', reason='Kein passendes Aktionspanel in den geprüften 50 Nachrichten')
                            return result
                        result['message_id'] = str(message.id)
                    else:
                        message = await channel.fetch_message(int(panel['message_id']))
                if message.author.id != bot.user.id:
                    result.update(status='not_executed', reason='Nachricht gehört einem anderen Bot')
                    return result
                view_type = discord.ui.LayoutView if message.flags.components_v2 else discord.ui.View
                view = view_type.from_message(message)
                callbacks = []
                store = bot._connection._view_store
                from cogs.commands.ticket import TicketCog
                for item in view.walk_children():
                    cid = getattr(item, 'custom_id', None)
                    if not cid:
                        url = getattr(item,'url',None)
                        if url:
                            parsed = urlsplit(url)
                            callbacks.append({'kind':'link','host':parsed.hostname,
                                'routing':'pass' if parsed.scheme in {'http','https'} and parsed.hostname else 'not_verified',
                                'action_executed':False})
                        continue
                    known = any((item.type.value, cid) in store._views.get(key, {}) for key in (message.id, None))
                    known = known or any(pattern.fullmatch(cid) for pattern in getattr(store,'_dynamic_items',{}))
                    fallback = bot.get_cog('Ticket System') is not None and (cid in TicketCog.TICKET_BUTTONS or cid.startswith(('create_ticket_', 'ticket_rating_')))
                    callbacks.append({'custom_id': cid, 'routing': 'pass' if known or fallback else 'not_verified', 'action_executed': False})
                permissions = channel.permissions_for(guild.me)
                result.update(status='pass' if callbacks and all(row['routing']=='pass' for row in callbacks) and permissions.view_channel and permissions.read_message_history and permissions.send_messages else 'warning',
                    components_v2=message.flags.components_v2, components=callbacks)
                if not callbacks:
                    if panel.get('display_only') and permissions.view_channel and permissions.read_message_history and permissions.send_messages:
                        result.update(status='pass',reason='Statisches Informationspanel; keine Callback-Steuerung vorgesehen')
                    else:
                        result.update(status='not_executed' if panel.get('discovery_only') else 'warning',
                            reason='Nachricht hat keine interaktiven Komponenten')
                elif result['status']=='warning':
                    result['reason']='Callback-Zuordnung oder Kanalrechte unvollständig'
            except discord.NotFound:
                result.update(status='warning' if panel.get('discovery_only') else 'fail',
                    reason='Gespeicherter Kanal oder Nachricht nicht abrufbar (Discord 404); Panel-Konfiguration prüfen')
            except Exception as error:
                result.update(status='fail', error=type(error).__name__)
        return result
    selected = []
    discovery_count = 0
    omitted = []
    for panel in sorted(panels,key=lambda item:(bool(item.get('discovery_only')), -int(item.get('message_id') or 0))):
        key = (panel['channel_id'], panel['message_id'])
        if key not in seen:
            seen.add(key)
            if panel.get('discovery_only'):
                discovery_count += 1
                if discovery_count>20:
                    omitted.append({**panel,'status':'not_executed','reason':'Historisches Nachrichtenregister: Stichprobe auf 20 begrenzt'})
                    continue
            selected.append(panel)
    if not guild or not selected:
        return omitted
    pending = [asyncio.create_task(check(panel)) for panel in selected]
    done, waiting = await asyncio.wait(pending, timeout=60)
    for task in waiting:
        task.cancel()
    await asyncio.gather(*waiting, return_exceptions=True)
    return [task.result() if task in done else {**panel, 'status':'not_executed', 'reason':'Panel-Zeitbudget erreicht'}
            for panel, task in zip(selected, pending)]+omitted


def test_files():
    files = sorted((BOT_ROOT/'tests').glob('test_*.py'))
    # The reported incident's behavioural tests always run first.
    priority = ('test_ticket_action_dispatch.py', 'test_command_dashboard_latency.py',
        'test_custom_bot_routing_responsiveness.py', 'test_event_loop_responsiveness.py')
    return sorted(files, key=lambda path: (priority.index(path.name) if path.name in priority else len(priority), path.name))


async def isolated_test(path, *, timeout=15):
    from utils.self_test_process import isolated_process
    return await isolated_process(BOT_ROOT,path,CHILD,timeout=timeout)


def test_file_timeout(path):
    if path.name in {'test_v2_buttons.py', 'test_v2_and_emojis.py'}:
        return 75
    if path.name in {'test_system_self_test.py', 'test_self_test_process.py', 'test_templates.py'}:
        return 60
    return 40


def audit_timeout(files):
    # Every file gets its own execution, preparation and cleanup allowance.
    return 150 + sum(test_file_timeout(path) + 2 for path in files)


async def run(bot, guild, progress, *, test_budget=None, phase_timeout=20):
    report = {'format': 1, 'started_at': time.time(), 'scope_guild_id': str(guild.id) if guild else None,
        'mode': 'read_only_runtime_and_isolated_tests',
        'coverage_notice': 'Registrierung und Syntax bedeuten keinen bestandenen Funktionstest. Nicht ausgeführte Funktionen bleiben ausdrücklich ungeprüft.',
        'runtime': inventory(bot, guild), 'errors': []}
    report['resources'] = {'at_start':memory_snapshot()}
    await progress('Quellmodule prüfen', 0, 0)
    report['source_modules'] = []
    report['tests'] = []
    try:
        report['source_modules'] = await bounded_work(source_inventory,timeout=phase_timeout)
    except Exception as error:
        report['errors'].append({'phase':'source_inventory', 'error':type(error).__name__})
    try:
        await bounded_work(release_diagnostic_memory,timeout=phase_timeout)
    except Exception as error:
        report['errors'].append({'phase':'memory_cleanup', 'error':type(error).__name__})
    report['resources']['before_tests'] = memory_snapshot()
    started = time.monotonic()
    files = test_files()
    resource_block = None
    for index, path in enumerate(files):
        if resource_block is not None:
            report['tests'].append({'file':path.name,'status':'not_executed',
                'resource_limit':'memory_reserve','reason':resource_block['reason']})
            continue
        file_limit = test_file_timeout(path)
        remaining = file_limit if test_budget is None else test_budget-(time.monotonic()-started)
        if remaining < 1:
            report['tests'].append({'file': path.name, 'status':'not_executed', 'reason':'Zeitbudget erreicht'})
            continue
        await progress('Isolierte Funktionstests: '+path.name, index, len(files))
        try:
            report['tests'].append(await isolated_test(path, timeout=min(file_limit, remaining)))
        except Exception as error:
            report['tests'].append({'file':path.name, 'status':'fail', 'error':type(error).__name__})
        await progress('Funktionstest beendet: '+path.name, index+1, len(files))
        if report['tests'][-1].get('resource_limit')=='memory_reserve':
            resource_block = report['tests'][-1]
            report['errors'].append({'phase':'isolated_tests','error':'InsufficientMemory',
                'reason':resource_block['reason'],'memory':resource_block.get('memory_at_start')})
            log.warning('[test-all] Tests wegen fehlender Speicherreserve beendet: %s',resource_block.get('memory_at_start'))
    report['resources']['after_tests'] = memory_snapshot()
    try:
        await progress('Datenbanken einzeln prüfen', 0, 0)
        storage = await bounded_work(storage_audit,guild.id if guild else None,timeout=phase_timeout)
        report['storage'] = storage
        await progress('Aktive Panels und begrenzte historische Stichprobe prüfen', 0, 0)
        report['panels'] = await asyncio.wait_for(panel_audit(bot, guild, storage['stored_panels']), 65)
    except Exception as error:
        report['errors'].append({'phase':'storage_or_panels', 'error':type(error).__name__})
    report['resources']['at_finish'] = memory_snapshot()
    report['finished_at'] = time.time()
    observed = {}
    for test in report['tests']:
        for path, name in test.get('called_functions', []):
            observed.setdefault((path,name), []).append({'file':test['file'], 'status':test['status']})
    for module in report['source_modules']:
        for function in module.get('functions', []):
            evidence = observed.get((module['path'],function['name']), [])
            if evidence:
                function.update(execution='called_in_isolated_test', evidence=evidence)
    return report


def attachment(report):
    raw = json.dumps(report, ensure_ascii=False, indent=2).encode('utf-8')
    if len(raw) > 6*1024*1024:
        return 'cloudtix-test-all.json.gz', gzip.compress(raw)
    return 'cloudtix-test-all.json', raw
