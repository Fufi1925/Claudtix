"""Guard comparison accounting and exclude hypothetical feature reductions."""
import json
from pathlib import Path
import sys
import unittest

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools/cost_analysis'))
from model import Config,simulate
from compare import IMPLEMENTED


class ProjectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads((ROOT/'analysis/railway_optimization/comparison.json').read_text())
        cls.before=json.loads((ROOT/'analysis/railway_optimization/before.json').read_text())
        cls.after=json.loads((ROOT/'analysis/railway_optimization/after.json').read_text())

    def test_identical_workload_and_no_audio_or_cpu_cost_reduction_invented(self):
        a,b=self.data['before'],self.data['after']
        self.assertEqual(a['config'],b['config'])
        self.assertEqual(a['category']['support_voice'],b['category']['support_voice'])
        self.assertEqual(a['cost_estimate']['ram_cpu_daily_usd_assuming_observation_days'],b['cost_estimate']['ram_cpu_daily_usd_assuming_observation_days'])

    def test_model_claim_excludes_unimplemented_changes(self):
        self.assertNotIn('api_cache',IMPLEMENTED);self.assertNotIn('background',IMPLEMENTED)
        self.assertNotIn('db_batch',IMPLEMENTED);self.assertNotIn('voice_64',IMPLEMENTED)
        for value in self.data['matrix']:
            self.assertLess(value['after']['projected']['egress_30d_bytes'],value['before']['projected']['egress_30d_bytes'])

    def test_lease_writes_unchanged_even_with_custom_workers(self):
        for workers in (0,1,5):
            a=simulate(self.before,Config(custom_workers=workers));b=simulate(self.after,Config(custom_workers=workers),IMPLEMENTED)
            self.assertEqual(a['category']['sqlite_lease_and_other_writes'],b['category']['sqlite_lease_and_other_writes'])

    def test_microbenchmark_work_is_not_silently_dropped(self):
        a,b=self.before['support_settings_hot_path'],self.after['support_settings_hot_path']
        self.assertEqual((a['cycles'],a['guilds']),(b['cycles'],b['guilds']))
        self.assertEqual(a['sqlite_selects'],2600);self.assertEqual(b['sqlite_selects'],20)
        self.assertEqual(self.before['schema_hot_path']['connections'],self.after['schema_hot_path']['connections'])

    def test_month_does_not_repeat_start_backup_thirty_times(self):
        for key in ('before','after'):
            p=self.data[key]['projected']
            self.assertAlmostEqual(p['egress_30d_bytes'],30*p['recurring_egress_24h_bytes']+p['oneoff_egress_bytes'])


if __name__=='__main__':unittest.main()
