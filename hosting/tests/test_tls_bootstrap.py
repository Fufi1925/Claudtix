"""Real certificate/key validation and private artifact retention."""
import base64
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[2]
def load(name):
 spec=importlib.util.spec_from_file_location(name,ROOT/'hosting/cpu_fix'/(name+'.py'))
 module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module
entry=load('prepare_tls_entry');tls=load('tls_bootstrap')
class TlsTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name)
  source=self.root/'template.py';source.write_text("TLS_BUNDLE = ''\n")
  entry.prepare(source,self.root/'private','backend.example.test',40254)
  self.material=json.loads((self.root/'private/private-tls-material.json').read_text())
  self.encoded=base64.b64encode(json.dumps(self.material).encode()).decode()
  self.project=self.root/'project';self.project.mkdir();(self.project/'.env').write_bytes(b'unchanged fixture')
 def test_real_key_pair_installs_and_reuses_without_touching_private_configuration(self):
  with patch.object(tls,'TLS_BUNDLE',self.encoded),patch.dict(os.environ,{},clear=True):
   tls.configure_api_tls(self.project);tls.configure_api_tls(self.project)
   self.assertTrue(Path(os.environ['CLOUDTIX_API_SSL_CERTFILE']).is_file())
   self.assertEqual(Path(os.environ['CLOUDTIX_API_SSL_KEYFILE']).stat().st_mode&0o777,0o600)
   self.assertEqual((self.project/'.env').read_bytes(),b'unchanged fixture')
  with patch.object(tls,'TLS_BUNDLE',''),patch.dict(os.environ,{},clear=True):
   tls.configure_api_tls(self.project)
   self.assertIn('CLOUDTIX_API_SSL_CERTFILE',os.environ)
 def test_different_key_or_symlink_never_overwrites_existing_configuration(self):
  with patch.object(tls,'TLS_BUNDLE',self.encoded),patch.dict(os.environ,{},clear=True):tls.configure_api_tls(self.project)
  target=self.project/'.infynix-https/private-key.pem';original=target.read_bytes()
  changed=dict(self.material,key='bad')
  with patch.object(tls,'TLS_BUNDLE',base64.b64encode(json.dumps(changed).encode()).decode()):
   with self.assertRaises(ValueError):tls.configure_api_tls(self.project)
  self.assertEqual(target.read_bytes(),original)
  target.unlink();target.symlink_to(self.project/'.env')
  with self.assertRaises(ValueError):tls.configure_api_tls(self.project)
 def test_public_vercel_configuration_contains_no_private_key(self):
  public=(self.root/'private/vercel-config.json').read_text()
  self.assertNotIn('PRIVATE KEY',public)
  self.assertEqual(json.loads(public)['API_BASE_URL'],'https://backend.example.test:40254/api/v1')
  self.assertEqual((self.root/'private/private-tls-material.json').stat().st_mode&0o777,0o600)
if __name__=='__main__':unittest.main()
