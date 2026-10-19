"""Container memory pressure and independent website/bot process configuration."""
import importlib.util
from pathlib import Path
import sys
import subprocess
import os
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'bot'))
spec = importlib.util.spec_from_file_location('service_supervisor',ROOT/'tools/service_supervisor.py')
supervisor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(supervisor)


class ServiceTests(unittest.TestCase):
    def test_importing_one_feature_does_not_allocate_every_cog(self):
        code = "import sys;from cogs.commands.system_self_test import SystemSelfTest;assert 'cogs.commands.ai' not in sys.modules;assert 'cogs.commands.music' not in sys.modules;print('isolated feature import passed')"
        env = dict(os.environ,PYTHONPATH=str(ROOT/'bot'),PYTHON_DOTENV_DISABLED='1')
        # Preserve the isolation guard path when this test itself runs in a child.
        if os.getenv('CLOUDTIX_SELFTEST_ROOT'):
            env['PYTHONPATH'] = os.environ['PYTHONPATH']
        result = subprocess.run([sys.executable,'-c',code],env=env,capture_output=True,text=True,timeout=15)
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('isolated feature import passed',result.stdout)

    def test_diagnostic_budget_reserves_memory_for_live_requests(self):
        from utils.self_test_process import diagnostic_memory_budget
        mib = 1024*1024
        self.assertEqual(diagnostic_memory_budget(256*mib, 256*mib), 160*mib)
        self.assertEqual(diagnostic_memory_budget(1024*mib, 256*mib), 256*mib)
        self.assertEqual(diagnostic_memory_budget(None, 256*mib), 256*mib)
        self.assertIsNone(diagnostic_memory_budget(127*mib, 256*mib))

    def test_public_dashboard_and_api_use_distinct_ports_and_same_internal_api(self):
        source = {'PORT':'8080','DASHBOARD_PORT':'3000','BOT_API_PORT':'8081'}
        bot = supervisor.worker_environment(source,'bot')
        dashboard = supervisor.worker_environment(source,'dashboard')
        self.assertEqual(bot['PORT'],'8081')
        self.assertEqual(dashboard['PORT'],'3000')
        self.assertEqual(bot['API_BASE_URL'],dashboard['API_BASE_URL'])
        self.assertEqual(dashboard['API_BASE_URL'],'http://127.0.0.1:8081/api/v1')
        self.assertEqual(source['PORT'],'8080')
        self.assertEqual(bot['MALLOC_ARENA_MAX'],'2')
        self.assertIn('--max-old-space-size=256',dashboard['NODE_OPTIONS'])

    def test_configured_node_heap_and_rate_limit_backoff_are_preserved(self):
        result = supervisor.worker_environment({'NODE_OPTIONS':'--max-old-space-size=384'},'dashboard')
        self.assertEqual(result['NODE_OPTIONS'],'--max-old-space-size=384')
        self.assertEqual(supervisor.restart_delay('bot',75,1),900)
        self.assertEqual(supervisor.restart_delay('bot',137,1),2)
        self.assertEqual(supervisor.restart_delay('dashboard',1,20),60)

    def test_invalid_or_overlapping_ports_fail_before_workers_start(self):
        for env in ({'BOT_API_PORT':'8080'},{'PORT':'0'},{'PORT':'bad'},{'DASHBOARD_PORT':'70000'}):
            with self.assertRaises(ValueError):supervisor.ports(env)

    def test_pressure_reclaims_only_read_cache_and_never_writes_or_restarts(self):
        from utils import resource_guard
        from database import runtime
        low = {'limit_bytes':1000,'headroom_bytes':50}
        recovered = {'limit_bytes':1000,'headroom_bytes':300}
        with patch.object(resource_guard,'memory_snapshot',side_effect=[low,recovered]), \
                patch.object(runtime,'release_image_cache') as clear, \
                patch.object(resource_guard,'release_diagnostic_memory') as trim:
            self.assertEqual(resource_guard.maintain(),(low,recovered,True))
        clear.assert_called_once_with()
        trim.assert_called_once_with(collect=True)

    def test_healthy_memory_does_not_evict_verified_cache(self):
        from utils import resource_guard
        from database import runtime
        healthy = {'limit_bytes':1024**3,'headroom_bytes':512*1024**2}
        with patch.object(resource_guard,'memory_snapshot',return_value=healthy), \
                patch.object(runtime,'release_image_cache') as clear, \
                patch.object(resource_guard,'release_diagnostic_memory') as trim:
            self.assertFalse(resource_guard.maintain()[2])
        clear.assert_not_called()
        trim.assert_called_once_with(collect=False)


if __name__=='__main__':unittest.main()
