"""Native test children supervised outside the application's event loop."""
from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
import re
import shutil
import signal
import sys
import tempfile
import threading
import time

_slot = threading.BoundedSemaphore(1)
SOURCE_DIRECTORIES = {'cogs','utils','api','core','database','games','lang','tests','assets'}
NODE_GUARD = '''
const blocked = () => { throw new Error('Network disabled in isolated self-test'); };
const net = require('node:net');
net.Socket.prototype.connect = blocked;
require('node:tls').connect = blocked;
const dns = require('node:dns');
for (const key of Object.keys(dns)) if (typeof dns[key] === 'function' && /^(lookup|resolve|reverse)/.test(key)) dns[key] = blocked;
for (const key of Object.keys(dns.promises)) if (typeof dns.promises[key] === 'function') dns.promises[key] = blocked;
require('node:dgram').Socket.prototype.send = blocked;
require('node:dgram').Socket.prototype.connect = blocked;
const child = require('node:child_process');
for (const key of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']) child[key] = blocked;
'''


async def bounded_work(callback,*args,timeout):
    """Diagnostic I/O must not queue behind application database workers."""
    loop = asyncio.get_running_loop()
    completed = loop.create_future()
    def deliver(value,error):
        if not completed.done():
            if error is None:
                completed.set_result(value)
            else:
                completed.set_exception(error)
    def work():
        try:
            value,error = callback(*args),None
        except Exception as caught:
            value,error = None,caught
        try:
            loop.call_soon_threadsafe(deliver,value,error)
        except RuntimeError:
            pass
    threading.Thread(target=work,name='cloudtix-diagnostic-io',daemon=True).start()
    async with asyncio.timeout(timeout):
        return await completed


def memory_snapshot(root=Path('/sys/fs/cgroup'), membership=Path('/proc/self/cgroup')):
    """Use the tightest visible cgroup-v2 limit, including nested containers."""
    directories = {root}
    try:
        group = next(line[3:] for line in membership.read_text().splitlines() if line.startswith('0::'))
        nested = (root/group.lstrip('/')).resolve()
        if nested.is_relative_to(root.resolve()):
            while nested != root.resolve():
                directories.add(nested)
                nested = nested.parent
    except (OSError, StopIteration):
        pass
    limits = []
    for directory in directories:
        try:
            maximum = int((directory/'memory.max').read_text())
            if maximum <= 0:  # Invalid/unlimited provider metadata is not zero RAM.
                continue
            current = int((directory/'memory.current').read_text())
            stats = dict(line.split() for line in (directory/'memory.stat').read_text().splitlines())
            # File cache is reclaimable; tmpfs is charged to the application.
            working = max(0,current-int(stats.get('file',0))+int(stats.get('shmem',0)))
            limits.append({'limit_bytes':maximum,'current_bytes':current,
                'working_bytes':working,'headroom_bytes':maximum-working})
        except (OSError, ValueError):
            continue
    return min(limits,key=lambda item:item['headroom_bytes']) if limits else {'headroom_bytes':None}


def memory_headroom():
    return memory_snapshot()['headroom_bytes']


def release_diagnostic_memory(*, collect=True):
    """Return freed SQLite/transfer buffers before starting another phase."""
    if collect:
        import gc
        gc.collect()
    if sys.platform.startswith('linux'):
        import ctypes
        trim = getattr(ctypes.CDLL(None),'malloc_trim',None)
        if trim is not None:
            trim(0)


def diagnostic_memory_budget(headroom, requested):
    """Leave 96 MiB for live traffic; do not start an unusably small child."""
    if headroom is None:
        return requested
    available = headroom - 96*1024*1024
    return min(requested, available) if available >= 32*1024*1024 else None


def process_memory(pid):
    import psutil
    try:
        process = psutil.Process(pid)
        return sum(child.memory_info().rss for child in [process,*process.children(recursive=True)] if child.is_running())
    except (psutil.NoSuchProcess, psutil.AccessDenied):
        return 0


def spawn(argv, environment, output):
    """posix_spawn avoids Python fork callbacks and asyncio child watchers."""
    with open(os.devnull,'rb') as null:
        actions = [(os.POSIX_SPAWN_DUP2,null.fileno(),0),
                   (os.POSIX_SPAWN_DUP2,output.fileno(),1),
                   (os.POSIX_SPAWN_DUP2,output.fileno(),2)]
        # Python-created descriptors are CLOEXEC. Explicitly close any
        # inheritable descriptors supplied by an embedding/native library.
        for value in os.listdir('/proc/self/fd'):
            fd = int(value)
            try:
                if fd > 2 and os.get_inheritable(fd):
                    actions.append((os.POSIX_SPAWN_CLOSE,fd))
            except OSError:
                pass  # Another application thread already closed it.
        return os.posix_spawn(sys.executable,argv,environment,file_actions=actions,setpgroup=0)


class TestProcess:
    __test__ = False

    def __init__(self, source_root, path, runner, timeout, memory_limit):
        self.source_root, self.path, self.runner = Path(source_root), Path(path), runner
        self.started = time.monotonic()
        self.deadline = self.started+timeout
        self.memory_limit = memory_limit
        self.cancelled = threading.Event()
        self.pid = None
        self.phase = 'worker_queue'
        self.pid_lock = threading.Lock()
        self.memory_at_start = None

    def terminate(self):
        # Called by the bot loop too: a stalled native spawn must never
        # make cancellation wait for the worker's lock.
        if not self.pid_lock.acquire(blocking=False):
            return
        try:
            if self.pid is not None:
                try:
                    os.killpg(self.pid,signal.SIGKILL)
                except ProcessLookupError:
                    pass
        finally:
            self.pid_lock.release()

    def stop(self):
        self.cancelled.set()
        self.terminate()

    def expired(self):
        return self.cancelled.is_set() or time.monotonic() >= self.deadline

    def result(self, status, **values):
        return {'file':self.path.name,'status':status,'phase':self.phase,
            'seconds':round(time.monotonic()-self.started,3),
            'output_tail':'','called_functions':[], 'memory_at_start':self.memory_at_start,
            'memory_limit_bytes':self.memory_limit,**values}

    def prepare(self, root):
        code = root/'bot'
        size = 0
        for source in self.source_root.iterdir():
            if source.is_symlink() or source.name.startswith('.'):
                continue
            if source.is_dir() and source.name not in SOURCE_DIRECTORIES:
                continue
            for original in (source.rglob('*') if source.is_dir() else (source,)):
                if self.expired():
                    raise TimeoutError('source preparation')
                if original.is_symlink() or not original.is_file() or '__pycache__' in original.parts:
                    continue
                relative = original.relative_to(self.source_root)
                static = original.is_relative_to(self.source_root/'assets') and original.suffix in {'.json','.png','.svg','.ttf','.otf'}
                static = static or relative.as_posix() == 'assets/support-footer.gif'
                static = static or relative.as_posix() in {'utils/dm_translations.json','utils/guild_translations.json','utils/guild_copy_overrides.json','database/legacy_volume_inventory.json'}
                static = static or relative.parts[:2]==('tests','data') and original.suffix=='.json'
                static = static or relative.as_posix()=='tests/measure_bridge.js'
                static = static or self.path.name=='test_tester_area.py' and relative.as_posix()=='deploy_history.json'
                if original.suffix != '.py' and not static:
                    continue
                size += original.stat().st_size
                if size > 128*1024*1024:
                    raise RuntimeError('Source copy exceeds bounded size budget')
                target = code/relative
                target.parent.mkdir(parents=True,exist_ok=True)
                shutil.copyfile(original,target)
        if (self.source_root/'utils/system_self_test.py').is_file():
            from utils.self_test_sources import copy as copy_fixtures
            copy_fixtures(self.source_root.parent,root,self.expired)
            if self.path.name == "test_popover_layer.py":
                from utils.self_test_sources import copy_typescript
                copy_typescript(self.source_root.parent, root)
        target = code/'tests'/self.path.name
        target.parent.mkdir(parents=True,exist_ok=True)
        if not target.exists():
            shutil.copyfile(self.path,target)
        return code,target

    def wait(self):
        self.phase = 'execution'
        reason = None
        while True:
            # WNOWAIT reserves the child PID until its process group has
            # been cleaned up, including grandchildren left by a test.
            with self.pid_lock:
                info = os.waitid(os.P_PID,self.pid,os.WEXITED|os.WNOHANG|os.WNOWAIT)
                if info is not None:
                    try:
                        os.killpg(self.pid,signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    _, status = os.waitpid(self.pid,0)
                    self.pid = None
                    return os.waitstatus_to_exitcode(status),reason
            if self.expired():
                reason = 'timeout'
            elif process_memory(self.pid) > self.memory_limit:
                reason = 'memory_limit'
            else:
                headroom = memory_headroom()
                if headroom is not None and headroom < 32*1024*1024:
                    reason = 'memory_limit'
            if reason:
                self.terminate()
                # SIGKILL is already sent. The async caller has its own
                # deadline even if the kernel cannot reap immediately.
            time.sleep(.025)

    def execute(self, root):
        self.phase = 'preparation'
        (root/'data').mkdir()
        code,target = self.prepare(root)
        if self.expired():
            raise TimeoutError('source preparation')
        (root/'sitecustomize.py').write_text(self.runner.split('calls = set()')[0])
        (root/'node-guard.cjs').write_text(NODE_GUARD)
        environment = {key:os.environ[key] for key in ('PATH','LANG','LC_ALL','SYSTEMROOT') if key in os.environ}
        environment.update(HOME=str(root),TMPDIR=str(root),DATA_DIR=str(root/'data'),
            PYTHONPATH=os.pathsep.join((str(root),str(code))),PYTHON_DOTENV_DISABLED='1',PYTHONUNBUFFERED='1',
            CLOUDTIX_CODE_ROOT=str(code),CLOUDTIX_COVERAGE_FILE=str(root/'coverage.json'),
            CLOUDTIX_SELFTEST_ROOT=str(root),CLOUDTIX_SELFTEST_SECONDS=str(max(.05,self.deadline-time.monotonic())),
            CLOUDTIX_SELFTEST_DEADLINE=str(self.deadline),
            CLOUDTIX_SELFTEST_PARENT=str(os.getpid()))
        environment['CLOUDTIX_SELFTEST_NODE_GUARD'] = str(root/'node-guard.cjs')
        self.phase = 'spawn'
        with (root/'output.log').open('wb') as output:
            with self.pid_lock:
                self.pid = spawn([sys.executable,'-c',self.runner,str(target)],environment,output)
            if self.expired():
                self.terminate()
            returncode,reason = self.wait()
        self.phase = 'report'
        with (root/'output.log').open('rb') as output:
            output.seek(0,2)
            output.seek(max(0,output.tell()-6000))
            log = output.read().decode('utf-8',errors='replace')
        status = 'pass' if returncode == 0 else ('not_executed' if returncode == 77 else 'fail')
        if reason == 'timeout' or returncode != 0 and re.search(r'^Timeout \([0-9:.]+\)!$',log,re.M):
            status = 'timeout'
        elif reason == 'memory_limit':
            status = 'warning'
        elif status == 'pass' and (re.search(r'\b[1-9][0-9]* failures\b|\bFAIL\s',log) or 'NOT_EXECUTED' in log):
            status = 'warning'
        elif status == 'pass' and re.search(r'Ran 0 tests\b',log):
            status = 'not_executed'
        try:
            coverage = json.loads((root/'coverage.json').read_text())
        except (OSError,ValueError):
            coverage = []
        return self.result(status,exit_code=returncode,output_tail=log,called_functions=coverage,
            reason=reason,isolated_storage=True,python_network_blocked=True)

    def run(self):
        acquired = False
        error_phase = None
        try:
            acquired = _slot.acquire(timeout=max(0,self.deadline-time.monotonic()))
            if not acquired:
                return self.result('not_executed',reason='Vorheriger Testprozess wird noch beendet')
            self.memory_at_start = memory_snapshot()
            headroom = self.memory_at_start['headroom_bytes']
            budget = diagnostic_memory_budget(headroom, self.memory_limit)
            if budget is None:
                return self.result('not_executed',resource_limit='memory_reserve',
                    reason='Zu wenig freier Arbeitsspeicher für isolierten Test (128 MiB Startreserve erforderlich)')
            self.memory_limit = budget
            directory = tempfile.TemporaryDirectory(prefix='cloudtix-selftest-')
            try:
                return self.execute(Path(directory.name))
            except Exception:
                error_phase = self.phase
                raise
            finally:
                self.terminate()
                self.phase = 'cleanup'
                directory.cleanup()
        except TimeoutError:
            return self.result('timeout',phase=error_phase or self.phase,reason='Zeitlimit einschließlich Vorbereitung erreicht')
        except Exception as error:
            return self.result('fail',phase=error_phase or self.phase,error=type(error).__name__)
        finally:
            if acquired:
                _slot.release()


async def isolated_process(source_root,path,runner,*,timeout=15,memory_limit=256*1024*1024):
    job = TestProcess(source_root,path,runner,timeout,memory_limit)
    loop = asyncio.get_running_loop()
    completed = loop.create_future()
    def deliver(result):
        if not completed.done():
            completed.set_result(result)
    def work():
        result = job.run()
        try:
            loop.call_soon_threadsafe(deliver,result)
        except RuntimeError:
            pass  # Application has already shut down.
    threading.Thread(target=work,name='cloudtix-test-process',daemon=True).start()
    try:
        # No subprocess start, wait, source I/O or cleanup occurs on this loop.
        async with asyncio.timeout(timeout+1):
            return await completed
    except TimeoutError:
        job.stop()
        return job.result('timeout',reason='Unabhängiges Zeitlimit des Testprozesses erreicht')
    except asyncio.CancelledError:
        job.stop()
        raise
