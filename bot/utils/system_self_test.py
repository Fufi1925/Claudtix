"""Read-only runtime audit plus credential-free, network-blocked test children."""
from __future__ import annotations

import ast
import asyncio
import gzip
import inspect
import json
import os
from pathlib import Path
import sys
import tempfile
import time
import shutil
from contextlib import asynccontextmanager
import threading

import discord
from discord.ext import tasks

BOT_ROOT = Path(__file__).resolve().parents[1]
USER_ID = 1303627964734246944
TRIGGER = '>test-all'

# The child inherits no application credentials. It can use socketpair for
# asyncio, but cannot contact Discord, PostgreSQL, the local API or the web.
CHILD = '''
import socket, sys, runpy, unittest, ast, inspect, asyncio, os, subprocess, atexit, json
def blocked(self, *args, **kwargs):
    if self.family in (socket.AF_INET, socket.AF_INET6):
        raise PermissionError('Network disabled in isolated self-test')
    return original_connect(self, *args, **kwargs)
original_connect = socket.socket.connect
socket.socket.connect = blocked
socket.socket.connect_ex = blocked
original_popen = subprocess.Popen
def guarded_popen(args, *positional, **kwargs):
    values = list(args) if isinstance(args, (list, tuple)) else []
    child_env = kwargs.get('env') or os.environ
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
    return original_popen(args, *positional, **kwargs)
subprocess.Popen = guarded_popen
calls = set()
prefix = os.environ.get('CLOUDTIX_CODE_ROOT','') + os.sep
def profile(frame, event, arg):
    if event == 'call' and len(calls) < 30000:
        code = frame.f_code
        if code.co_filename.startswith(prefix) and '/tests/' not in code.co_filename:
            calls.add((code.co_filename[len(prefix):], code.co_qualname))
def save_coverage():
    sys.setprofile(None)
    target = os.environ.get('CLOUDTIX_COVERAGE_FILE')
    if target:
        with open(target,'w') as output: json.dump(sorted(calls),output)
atexit.register(save_coverage)
sys.setprofile(profile)
path = sys.argv[1]
sys.argv = [path]
tree = ast.parse(open(path, encoding='utf-8').read())
if any(isinstance(n, ast.If) and '__name__' in ast.unparse(n.test) for n in tree.body):
    runpy.run_path(path, run_name='__main__')
else:
    namespace = runpy.run_path(path, run_name='isolated_self_test')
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
    if not count and any(isinstance(node, ast.Assert) for node in tree.body): count = 1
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


def storage_audit(guild_id):
    from database import runtime, store
    output, panels = [], []
    def inspect_image(path, payload):
        db = runtime.native_connect(':memory:')
        try:
            db.deserialize(payload)
            healthy = db.execute('PRAGMA quick_check').fetchall() == [('ok',)]
            output.append({'path': path, 'status': 'pass' if healthy else 'fail'})
            if not guild_id:
                return
            tables = [row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]
            for table in tables:
                quoted = '"'+table.replace('"', '""')+'"'
                columns = {row[1] for row in db.execute('PRAGMA table_info('+quoted+')')}
                if 'guild_id' not in columns:
                    continue
                if table == 'open_tickets' and {'channel_id','closed_at'} <= columns:
                    for cid, closed in db.execute('SELECT channel_id,closed_at FROM open_tickets WHERE guild_id=?', (guild_id,)):
                        panels.append({'database':path, 'table':table, 'channel_id':str(cid), 'message_id':None, 'closed':bool(closed)})
                pair = next(((channel, message) for channel, message in (
                    ('channel_id','message_id'), ('panel_channel_id','panel_message_id'))
                    if channel in columns and message in columns), None)
                if pair is None:
                    continue
                channel, message = pair
                for cid, mid in db.execute(f'SELECT "{channel}","{message}" FROM {quoted} WHERE guild_id=?', (guild_id,)):
                    if str(cid or '').isdigit() and str(mid or '').isdigit() and int(cid) and int(mid):
                        panels.append({'database': path, 'table': table, 'channel_id': str(cid), 'message_id': str(mid)})
        finally:
            db.close()
    if runtime.enabled():
        with store.pool().connection() as db:
            db.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
            if not store.ready(db):
                raise RuntimeError('Authoritative storage is not ready')
            metadata = db.execute('SELECT path,sha256,size FROM public.cloudtix_sqlite_images WHERE scope=%s ORDER BY path', (store.scope(),)).fetchall()
            if sum(row[2] for row in metadata) > 128*1024*1024:
                raise RuntimeError('Storage audit exceeds bounded memory budget')
            images = store.read_images(db, metadata)
        for path, payload in images.items():
            inspect_image(path, payload)
    else:
        for path in sorted(Path('db').glob('*.db')):
            try:
                db = runtime.native_connect(f'file:{path.resolve()}?mode=ro', uri=True)
                try:
                    inspect_image(path.name, db.serialize())
                finally:
                    db.close()
            except Exception as error:
                output.append({'path': path.name, 'status': 'fail', 'error': type(error).__name__})
    return {'databases': output, 'stored_panels': panels}


async def panel_audit(bot, guild, panels):
    semaphore = asyncio.Semaphore(2)
    seen = set()
    async def check(panel):
        result = dict(panel)
        async with semaphore:
            try:
                lookup = getattr(guild, 'get_channel_or_thread', guild.get_channel)
                channel = lookup(int(panel['channel_id']))
                if channel is None:
                    result.update(status='fail', reason='Kanal nicht im Server verfügbar')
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
                        continue
                    known = any((item.type.value, cid) in store._views.get(key, {}) for key in (message.id, None))
                    fallback = bot.get_cog('Ticket System') is not None and (cid in TicketCog.TICKET_BUTTONS or cid.startswith(('create_ticket_', 'ticket_rating_')))
                    callbacks.append({'custom_id': cid, 'routing': 'pass' if known or fallback else 'not_verified', 'action_executed': False})
                permissions = channel.permissions_for(guild.me)
                result.update(status='pass' if callbacks and all(row['routing']=='pass' for row in callbacks) and permissions.view_channel and permissions.read_message_history and permissions.send_messages else 'warning',
                    components_v2=message.flags.components_v2, components=callbacks)
            except Exception as error:
                result.update(status='fail', error=type(error).__name__)
        return result
    selected = []
    for panel in panels:
        key = (panel['channel_id'], panel['message_id'])
        if key not in seen:
            seen.add(key)
            selected.append(panel)
    if not guild or not selected:
        return []
    pending = [asyncio.create_task(check(panel)) for panel in selected]
    done, waiting = await asyncio.wait(pending, timeout=60)
    for task in waiting:
        task.cancel()
    await asyncio.gather(*waiting, return_exceptions=True)
    return [task.result() if task in done else {**panel, 'status':'not_executed', 'reason':'Panel-Zeitbudget erreicht'}
            for panel, task in zip(selected, pending)]


def test_files():
    files = sorted((BOT_ROOT/'tests').glob('test_*.py'))
    # The reported incident's behavioural tests always run first.
    priority = ('test_ticket_action_dispatch.py', 'test_command_dashboard_latency.py',
        'test_custom_bot_routing_responsiveness.py', 'test_event_loop_responsiveness.py')
    return sorted(files, key=lambda path: (priority.index(path.name) if path.name in priority else len(priority), path.name))


@asynccontextmanager
async def test_directory():
    directory = tempfile.TemporaryDirectory(prefix='cloudtix-selftest-')
    try:
        yield directory.name
    finally:
        # Recursive deletion must never stop the Discord event loop.
        try:
            await asyncio.wait_for(asyncio.to_thread(directory.cleanup), 5)
        except TimeoutError:
            pass


async def isolated_test(path, *, timeout=15):
    started = time.monotonic()
    try:
        # Includes source preparation, subprocess startup and execution.
        async with asyncio.timeout(timeout):
            return await _isolated_test(path, timeout=timeout)
    except TimeoutError:
        return {'file':path.name, 'status':'timeout',
            'seconds':round(time.monotonic()-started, 3),
            'reason':'Zeitlimit einschließlich Vorbereitung erreicht'}


async def _isolated_test(path, *, timeout):
    started = time.monotonic()
    async with test_directory() as directory:
        root = Path(directory)
        (root/'data').mkdir()
        # Source-relative fixture paths must resolve into this copy too.
        # Runtime databases, symlinks, dotenv files and keys never enter it.
        code = root/'bot'
        stopped = threading.Event()
        def copy_source():
            size = 0
            for source in BOT_ROOT.iterdir():
                if source.is_symlink() or source.name.startswith('.'):
                    continue
                # Explicit source roots: never recurse into mounted data,
                # logs, backups, dependency environments or nested fixtures.
                if source.is_dir() and source.name not in {'cogs','utils','api','core','database','games','lang','tests','assets'}:
                    continue
                for original in (source.rglob('*') if source.is_dir() else (source,)):
                    if stopped.is_set() or time.monotonic()-started >= timeout:
                        raise TimeoutError('Source preparation deadline')
                    if original.is_symlink() or not original.is_file() or '__pycache__' in original.parts:
                        continue
                    static = original.is_relative_to(BOT_ROOT/'assets') and original.suffix in {'.json','.png','.svg','.ttf','.otf'}
                    static = static or original.relative_to(BOT_ROOT).as_posix() in {'utils/dm_translations.json','database/legacy_volume_inventory.json'}
                    if original.suffix != '.py' and not static:
                        continue
                    size += original.stat().st_size
                    if size > 128*1024*1024:
                        raise RuntimeError('Source copy exceeds bounded size budget')
                    destination = code/original.relative_to(BOT_ROOT)
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(original, destination)
            # Test-local scratch fixtures supplied by callers are copied too.
            target = code/'tests'/path.name
            target.parent.mkdir(parents=True, exist_ok=True)
            if not target.exists():
                shutil.copyfile(path, target)
            return target
        copying = asyncio.create_task(asyncio.to_thread(copy_source))
        copying.add_done_callback(lambda task: None if task.cancelled() else task.exception())
        try:
            target = await asyncio.shield(copying)
        finally:
            stopped.set()
            # Let a cancelled copy stop before removing its directory.
            try:
                await asyncio.wait_for(asyncio.shield(copying), 1)
            except Exception:
                pass
        # Propagates the network restriction to test-created child processes.
        (root/'sitecustomize.py').write_text(CHILD.split('calls = set()')[0])
        environment = {key: os.environ[key] for key in ('PATH','LANG','LC_ALL','SYSTEMROOT') if key in os.environ}
        environment.update(HOME=str(root), TMPDIR=str(root), DATA_DIR=str(root/'data'),
            PYTHONPATH=os.pathsep.join((str(root),str(code))), PYTHON_DOTENV_DISABLED='1', PYTHONUNBUFFERED='1',
            CLOUDTIX_CODE_ROOT=str(code), CLOUDTIX_COVERAGE_FILE=str(root/'coverage.json'))
        with (root/'output.log').open('wb') as output:
            process = await asyncio.create_subprocess_exec(sys.executable, '-c', CHILD, str(target),
                cwd=root, env=environment, stdout=output, stderr=asyncio.subprocess.STDOUT,
                start_new_session=True)
            try:
                await asyncio.wait_for(process.wait(), timeout)
                status = 'pass' if process.returncode == 0 else ('not_executed' if process.returncode == 77 else 'fail')
            except (asyncio.TimeoutError, asyncio.CancelledError) as error:
                import signal
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                await asyncio.wait_for(process.wait(), 2)
                if isinstance(error, asyncio.CancelledError):
                    raise
                status = 'timeout'
        with (root/'output.log').open('rb') as output:
            output.seek(0, 2)
            size = output.tell()
            output.seek(max(0, size-6000))
            log = output.read().decode('utf-8', errors='replace')
        # Old scripts sometimes print failures but return exit status zero.
        import re
        if status == 'pass' and (re.search(r'\b[1-9][0-9]* failures\b|\bFAIL\s', log) or 'NOT_EXECUTED' in log):
            status = 'warning'
        if status == 'pass' and re.search(r'Ran 0 tests\b', log):
            status = 'not_executed'
        try:
            coverage = json.loads((root/'coverage.json').read_text())
        except (OSError, ValueError):
            coverage = []
        return {'file': path.name, 'status': status, 'exit_code': process.returncode,
            'seconds': round(time.monotonic()-started, 3), 'output_tail': log,
            'called_functions': coverage, 'isolated_storage': True, 'python_network_blocked': True}


async def run(bot, guild, progress, *, test_budget=240, phase_timeout=20):
    report = {'format': 1, 'started_at': time.time(), 'scope_guild_id': str(guild.id) if guild else None,
        'mode': 'read_only_runtime_and_isolated_tests',
        'coverage_notice': 'Registrierung und Syntax bedeuten keinen bestandenen Funktionstest. Nicht ausgeführte Funktionen bleiben ausdrücklich ungeprüft.',
        'runtime': inventory(bot, guild), 'errors': []}
    await progress('Quellmodule und Datenbanken prüfen', 0, 0)
    report['source_modules'] = []
    report['tests'] = []
    try:
        report['source_modules'] = await asyncio.wait_for(asyncio.to_thread(source_inventory), phase_timeout)
    except Exception as error:
        report['errors'].append({'phase':'source_inventory', 'error':type(error).__name__})
    try:
        await progress('Datenbanken prüfen', 0, 0)
        storage = await asyncio.wait_for(asyncio.to_thread(storage_audit, guild.id if guild else None), phase_timeout)
        report['storage'] = storage
        await progress('Gespeicherte Panels prüfen', 0, 0)
        report['panels'] = await asyncio.wait_for(panel_audit(bot, guild, storage['stored_panels']), 65)
    except Exception as error:
        report['errors'].append({'phase':'storage_or_panels', 'error':type(error).__name__})
    started = time.monotonic()
    files = test_files()
    for index, path in enumerate(files):
        remaining = test_budget-(time.monotonic()-started)
        if remaining < 1:
            report['tests'].append({'file': path.name, 'status':'not_executed', 'reason':'Zeitbudget erreicht'})
            continue
        await progress('Isolierte Funktionstests: '+path.name, index, len(files))
        try:
            report['tests'].append(await isolated_test(path, timeout=min(15, remaining)))
        except Exception as error:
            report['tests'].append({'file':path.name, 'status':'fail', 'error':type(error).__name__})
        await progress('Funktionstest beendet: '+path.name, index+1, len(files))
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
