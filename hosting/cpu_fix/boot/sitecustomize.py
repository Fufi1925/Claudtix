"""Load diagnostics only in the actual bot process, never in helper programs."""
import sys
if sys.argv and sys.argv[0].endswith('university_bot.py'):
    import importlib.util
    import os
    import re
    from pathlib import Path
    commit=os.environ.get('CLOUDTIX_CPU_SOURCE_COMMIT','')
    if re.fullmatch(r'[a-f0-9]{40}',commit):
        os.environ['RAILWAY_GIT_COMMIT_SHA']=commit
        os.environ['RAILWAY_GIT_COMMIT_MESSAGE']=os.environ.get('CLOUDTIX_CPU_SOURCE_MESSAGE','Infynix CPU-Update')
    path=Path(__file__).resolve().parents[3]/'bot/cpu_sample.py'
    spec=importlib.util.spec_from_file_location('_cloudtix_cpu_sample',path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.start()
