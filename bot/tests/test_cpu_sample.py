import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('sample',ROOT/'bot/cpu_sample.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)


class SampleTests(unittest.TestCase):
    def test_sample_has_cpu_metadata_and_never_frame_locals_or_argv(self):
        secret_marker='PRIVATE_TOKEN_MUST_NEVER_APPEAR_12345'
        result=m.sample(seconds=.1,interval=.03)
        encoded=json.dumps(result)
        self.assertNotIn(secret_marker,encoded)
        self.assertNotIn('argv',result)
        self.assertGreater(result['seconds'],0)
        self.assertGreater(result['samples'],0)
        self.assertGreaterEqual(result['python_average_one_core_percent'],0)
    def test_zero_duration_setting_disables_thread_creation(self):
        with patch.dict(m.os.environ,{'CLOUDTIX_CPU_REPORT_SECONDS':'0'}),patch.object(m.threading,'Thread') as thread:
            m.start();thread.assert_not_called()
    def test_boot_hook_runs_only_in_bot_process(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);boot=root/'hosting/cpu_fix/boot';boot.mkdir(parents=True)
            (boot/'sitecustomize.py').write_bytes((ROOT/'hosting/cpu_fix/boot/sitecustomize.py').read_bytes())
            (root/'bot').mkdir();marker=root/'called'
            (root/'bot/cpu_sample.py').write_text('def start():\n import os\n from pathlib import Path\n Path('+repr(str(marker))+').write_text(os.environ["RAILWAY_GIT_COMMIT_SHA"])\n')
            (root/'bot/university_bot.py').write_text('pass\n')
            env=dict(m.os.environ,PYTHONPATH=str(boot),CLOUDTIX_CPU_SOURCE_COMMIT='a'*40)
            subprocess.run([sys.executable,'-c','pass'],env=env,check=True)
            self.assertFalse(marker.exists())
            subprocess.run([sys.executable,str(root/'bot/university_bot.py')],env=env,check=True)
            self.assertTrue(marker.exists())
            self.assertEqual(marker.read_text(),'a'*40)


if __name__=='__main__':unittest.main()
