"""Native archive guards and project selection; real ELF tests run in musl."""
import hashlib
import importlib.util
import io
import os
from pathlib import Path
import tempfile
import tarfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('infynix_entry',ROOT/'hosting/infynix/start.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)


def archive(entries):
    out=io.BytesIO()
    with tarfile.open(fileobj=out,mode='w:gz') as tar:
        for name,kind in entries:
            info=tarfile.TarInfo(name);info.type=kind
            if kind in (tarfile.SYMTYPE,tarfile.LNKTYPE):info.linkname='/outside'
            if kind==tarfile.REGTYPE:info.size=1;tar.addfile(info,io.BytesIO(b'x'))
            else:tar.addfile(info)
    return out.getvalue()


def valid_entries():
    return [(name,tarfile.REGTYPE) for name in ['lib/ld-musl-x86_64.so.1','usr/lib/libopus.so.0','usr/share/icu/76.1/icudt76l.dat',*[f'usr/bin/{tool}' for tool in m.TOOLS]]]


class NativeTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name)
    def unpack(self,entries,sha=None):
        data=archive(entries);path=self.root/'native.tar.gz';path.write_bytes(data)
        return m.unpack_native(path,self.root/'native',sha or hashlib.sha256(data).hexdigest())
    def test_regular_archive_has_required_files_and_private_marker(self):
        self.unpack(valid_entries())
        self.assertTrue((self.root/'native/cloudtix-native.json').is_file())
    def test_bad_digest_does_not_create_installation(self):
        with self.assertRaisesRegex(ValueError,'Pruefsumme'):self.unpack(valid_entries(),'0'*64)
        self.assertFalse((self.root/'native').exists())
    def test_unsafe_entries_are_rejected(self):
        for name,kind in [('../outside',tarfile.REGTYPE),('/outside',tarfile.REGTYPE),('usr/../outside',tarfile.REGTYPE),('usr/link',tarfile.SYMTYPE),('usr/link',tarfile.LNKTYPE),('usr/fifo',tarfile.FIFOTYPE)]:
            with self.subTest(name=name,kind=kind),tempfile.TemporaryDirectory() as directory:
                old=self.root;self.root=Path(directory)
                try:
                    with self.assertRaises(ValueError):self.unpack([(name,kind)])
                finally:self.root=old
    def test_duplicate_or_incomplete_members_fail(self):
        with self.assertRaises(ValueError):self.unpack([('usr/a',tarfile.REGTYPE)]*2)
        with tempfile.TemporaryDirectory() as directory:
            self.root=Path(directory)
            with self.assertRaisesRegex(ValueError,'Unvollstaendige'):self.unpack([('usr/a',tarfile.REGTYPE)])
    def test_existing_destination_and_symlinks_are_not_overwritten(self):
        outside=self.root/'outside';outside.mkdir();(self.root/'native').symlink_to(outside,target_is_directory=True)
        with self.assertRaises(ValueError):self.unpack(valid_entries())
        self.assertEqual(list(outside.iterdir()),[])
    def test_expanded_limit_applies_before_writing_member(self):
        with patch.object(m,'MAX_EXPANDED',0),self.assertRaisesRegex(ValueError,'Groessenlimit'):
            self.unpack(valid_entries())
    def test_cloudtix_project_is_found_and_legacy_duplicate_rejected(self):
        for name in ("CloudTIX", "Claudtix-kostenlos"):
            project = self.root / name
            for path in ("hosting/wispbyte/bootstrap.py", "bot/university_bot.py"):
                (project / path).parent.mkdir(parents=True)
                (project / path).touch()
            if name == "CloudTIX":
                self.assertEqual(m.find_root(self.root), project.resolve())
        with self.assertRaisesRegex(ValueError, "2 Projektordner"):
            m.find_root(self.root)

    def test_project_selection_handles_nested_upload_and_rejects_ambiguity(self):
        for relative in ['Claudtix-kostenlos/home/container','Cloudtix-kostenlos']:
            p=self.root/relative;(p/'hosting/wispbyte').mkdir(parents=True);(p/'bot').mkdir()
            (p/'hosting/wispbyte/bootstrap.py').touch();(p/'bot/university_bot.py').touch()
            if relative.startswith('Claudtix'):self.assertEqual(m.find_root(self.root),p)
        with self.assertRaisesRegex(ValueError,'2 Projektordner'):m.find_root(self.root)
    def test_native_directory_symlink_is_refused(self):
        outside=self.root/'outside';outside.mkdir();(self.root/'.infynix-native').symlink_to(outside,target_is_directory=True)
        with self.assertRaises(ValueError):m.configure_native(self.root)
        self.assertEqual(list(outside.iterdir()),[])


if __name__=='__main__':unittest.main()
