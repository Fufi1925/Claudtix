"""Checks of conservation, direction, repeatability and the explicit boundary."""
from dataclasses import replace
import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parent))
from model import Config,simulate,Clock,FLAGS,retry_times
ROOT=Path(__file__).resolve().parents[2]

class AnalysisTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.data=json.loads((ROOT/'analysis/railway_cost/calibration.json').read_text())
 def test_external_network_attempt_was_blocked_before_connect(self):
  self.assertEqual(self.data['safety']['external_targets_blocked'],1)
  self.assertEqual(self.data['safety']['live_discord_clients'],0)
 def test_sqlite_events_are_preserved_and_real_changed_pages_shrink_with_batching(self):
  for n in (10,100,1000):
   a,b=[x for x in self.data['sqlite'] if x['events']==n]
   self.assertEqual(a['retained_events'],n);self.assertEqual(b['retained_events'],n)
   self.assertLess(b['page_payload_bytes'],a['page_payload_bytes'])
   self.assertLess(a['page_payload_bytes'],a['full_image_per_commit_counterfactual_bytes'])
 def test_actual_http_counts_and_compression(self):
  values=self.data['http']['benchmark']
  self.assertTrue(all(row['requests']==60 for row in values.values()))
  self.assertEqual(values['baseline']['tcp_connections'],60)
  self.assertEqual(values['connection_reuse']['tcp_connections'],1)
  self.assertLess(values['gzip']['response_bytes'],values['baseline']['response_bytes'])
 def test_local_errors_and_concurrent_users_are_exercised(self):
  failures=self.data['http']['failure_benchmark']
  self.assertEqual(failures['fixed_250ms']['attempts'],241)
  self.assertEqual(failures['exponential_backoff']['attempts'],7)
  self.assertEqual(self.data['http']['benchmark']['concurrent_5']['tcp_connections'],5)
 def test_gateway_events_are_incoming(self):
  a=simulate(self.data,Config(events=10));b=simulate(self.data,Config(events=1000))
  self.assertEqual(a['category']['gateway_events'].get('out_bytes',0),0)
  self.assertEqual(b['category']['gateway_events']['in_bytes']/a['category']['gateway_events']['in_bytes'],100)
 def test_loopback_and_oneoff_are_not_double_billed(self):
  value=simulate(self.data,Config());p=value['projected']
  self.assertGreater(p['internal_loopback_bytes'],0)
  self.assertAlmostEqual(p['egress_30d_bytes'],30*p['recurring_egress_24h_bytes']+p['oneoff_egress_bytes'])
  self.assertAlmostEqual(p['egress_first_24h_bytes'],sum(r.get('out_bytes',0)+r.get('oneoff_out_bytes',0) for r in value['category'].values()))
 def test_existing_database_pooling_is_not_invented_as_a_new_saving(self):
  a=simulate(self.data,Config());b=simulate(self.data,Config(),{'db_pool'})
  self.assertEqual(a['projected'],b['projected'])
 def test_voice_does_not_multiply_by_browser_users_or_listeners(self):
  a=simulate(self.data,Config(users=1));b=simulate(self.data,Config(users=20))
  self.assertEqual(a['category']['support_voice']['out_bytes'],b['category']['support_voice']['out_bytes'])
 def test_animation_does_not_refetch_per_frame(self):
  a=simulate(self.data,Config(events=10));b=simulate(self.data,Config(events=1000))
  self.assertEqual(a['category']['web_assets']['out_bytes'],b['category']['web_assets']['out_bytes'])
 def test_virtual_day_and_backoff_do_not_sleep(self):
  clock=Clock();counts=[];clock.every(.25,86400,counts.append)
  self.assertEqual(counts,[345600]);self.assertEqual(clock.now,86400)
  self.assertLess(len(retry_times(True)),len(retry_times(False)))
 def test_optimization_preserves_resource_cost_assumption_and_is_nonnegative(self):
  a=simulate(self.data,Config());b=simulate(self.data,Config(),FLAGS)
  self.assertEqual(a['cost_estimate']['ram_cpu_daily_usd_assuming_observation_days'],b['cost_estimate']['ram_cpu_daily_usd_assuming_observation_days'])
  self.assertLess(b['projected']['egress_30d_bytes'],a['projected']['egress_30d_bytes'])
  self.assertTrue(all(v>=0 for row in b['category'].values() for v in row.values()))
 def test_warm_sql_reads_still_check_authoritative_metadata(self):
  self.assertGreater(self.data['storage_read']['warm']['pg_statements'],0)
  self.assertLess(self.data['storage_read']['warm']['request_sql_and_parameter_bytes'],self.data['storage_read']['cold']['request_sql_and_parameter_bytes'])
 def test_cost_units_match_provided_bill(self):
  estimate=73.35*.05+6629/43200*10+2031.9/43200*20
  self.assertAlmostEqual(estimate,6.142685185185,places=5)
  self.assertGreater(estimate,6.14);self.assertLess(estimate,6.15)
 def test_lease_writes_are_never_delayed_by_log_batching(self):
  a=simulate(self.data,Config(custom_workers=1));b=simulate(self.data,Config(custom_workers=1),{'db_batch'})
  self.assertEqual(a['category']['sqlite_lease_and_other_writes'],b['category']['sqlite_lease_and_other_writes'])
  self.assertLess(.5+Config().routing_latency_seconds,1)

if __name__=='__main__':unittest.main()
