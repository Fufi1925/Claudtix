"""One bounded normal-operation sample; never reads locals, messages or secrets."""
from collections import Counter
import json
import os
from pathlib import Path
import sys
import threading
import time

ROOT = Path(__file__).resolve().parent.parent
TICKS = os.sysconf('SC_CLK_TCK')


def _stat(path):
    text=path.read_text();before,after=text.rsplit(')',1)
    fields=after.split()
    return {'name':before.split('(',1)[1], 'parent':int(fields[1]),
            'cpu':(int(fields[11])+int(fields[12]))/TICKS}


def processes(pid):
    # Read only this bot and its descendants, never enumerate host processes.
    rows={};pending=[pid]
    while pending and len(rows)<64:
        current=pending.pop()
        if current in rows:continue
        try:rows[current]=_stat(Path('/proc')/str(current)/'stat')
        except (OSError,ValueError,IndexError):continue
        try:
            with os.scandir(Path('/proc')/str(current)/'task') as entries:
                for entry in entries:
                    try:pending.extend(int(value) for value in (Path(entry.path)/'children').read_text().split())
                    except (OSError,ValueError):continue
        except OSError:pass
    return rows


def thread_ticks():
    values={}
    for thread in threading.enumerate():
        if thread.native_id is None:continue
        try:values[thread.ident]=_stat(Path('/proc/self/task')/str(thread.native_id)/'stat')['cpu']
        except (OSError,ValueError,IndexError):pass
    return values


def location(frame):
    path=Path(frame.f_code.co_filename)
    try:name=path.resolve().relative_to(ROOT).as_posix()
    except (ValueError,OSError):name=path.name
    return name[:180],frame.f_code.co_name[:100],frame.f_lineno


def sample(seconds=60, interval=1):
    started=time.monotonic();cpu_started=time.process_time()
    previous_threads=thread_ticks();previous_processes=processes(os.getpid())
    frame_counts=Counter();frame_cpu=Counter();process_cpu=Counter();process_names={}
    samples=0;maximum_threads=0;own_ident=threading.get_ident()
    while time.monotonic()-started<seconds:
        time.sleep(min(interval,max(0,seconds-(time.monotonic()-started))))
        current=thread_ticks();frames=sys._current_frames();maximum_threads=max(maximum_threads,len(current))
        for ident,frame in frames.items():
            if ident==own_ident:continue
            key=location(frame);frame_counts[key]+=1
            delta=max(0,current.get(ident,0)-previous_threads.get(ident,current.get(ident,0)))
            frame_cpu[key]+=delta
        previous_threads=current
        current_processes=processes(os.getpid())
        for pid,row in current_processes.items():
            process_names[pid]=row['name'][:80]
            old=previous_processes.get(pid,row)
            process_cpu[pid]+=max(0,row['cpu']-old['cpu'])
        previous_processes=current_processes;samples+=1
    elapsed=time.monotonic()-started;cpu=time.process_time()-cpu_started
    top=sorted(frame_counts,key=lambda key:(frame_cpu[key],frame_counts[key]),reverse=True)[:25]
    return {'format':1,'meaning':'One-shot sample after Discord ready. Code positions are approximate samples, not exact per-function CPU timings. No locals, message bodies, tokens, URLs or argv read.',
            'seconds':round(elapsed,3),'python_process_cpu_seconds':round(cpu,3),
            'python_average_one_core_percent':round(100*cpu/elapsed,2),'samples':samples,'maximum_python_threads':maximum_threads,
            'processes':[{'pid':pid,'name':process_names[pid],'cpu_seconds':round(value,3),'average_one_core_percent':round(100*value/elapsed,2)} for pid,value in process_cpu.most_common(10)],
            'sampled_code':[{'file':key[0],'function':key[1],'line':key[2],'samples':frame_counts[key],'sampled_thread_cpu_seconds':round(frame_cpu[key],3)} for key in top]}


def start():
    try:seconds=int(os.getenv('CLOUDTIX_CPU_REPORT_SECONDS','60'))
    except ValueError:seconds=60
    if seconds==0:return
    seconds=min(120,max(15,seconds))
    def worker():
        try:
            deadline=time.monotonic()+300
            while time.monotonic()<deadline:
                client=getattr(sys.modules.get('__main__'),'client',None)
                if client and client.is_ready():break
                time.sleep(2)
            else:return
            time.sleep(5)
            report=sample(seconds)
            directory=ROOT/'.cpu-reports'
            if directory.is_symlink():raise ValueError('Linked report directory')
            directory.mkdir(exist_ok=True)
            destination=directory/f'cpu-{time.time_ns()}-{os.getpid()}.json'
            with destination.open('x') as handle:json.dump(report,handle,indent=2)
            destination.chmod(0o600)
            print(f'[CloudTIX CPU] Messung fertig: {destination}; Python-Mittel {report["python_average_one_core_percent"]}%.',flush=True)
        except Exception as error:
            print('[CloudTIX CPU] Einmalige Diagnose nicht moeglich: '+type(error).__name__,flush=True)
    threading.Thread(target=worker,name='cloudtix-cpu-report',daemon=True).start()
