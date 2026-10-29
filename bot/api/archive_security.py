"""Archive limits are enforced independently of Content-Length and manifests."""
import hashlib
import hmac
import json
import os
import stat
import time
# Loading a backup validator must not run utils.__init__/Tools and create databases.
import importlib.util
from pathlib import Path
_spec = importlib.util.spec_from_file_location("cloudtix_archive_keys", Path(__file__).resolve().parents[1] / "utils/security_keys.py")
_keys = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_keys)
require_key, legacy_keys = _keys.require_key, _keys.legacy_keys

MAX_UPLOAD = 256 * 1024 * 1024
MAX_EXPANDED = 1024 * 1024 * 1024
MAX_FILE = 128 * 1024 * 1024
MAX_ENTRIES = 2048
MAX_MANIFEST = 2 * 1024 * 1024
MAX_RATIO = 200
MAX_SECONDS = 120


def signature(info, secret):
    canonical = json.dumps({k: v for k, v in info.items() if k != 'signature'}, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()
    return hmac.new(secret.encode(), b'cloudtix:backup-manifest:v3:' + canonical, hashlib.sha256).hexdigest()


def sign(info):
    return signature(info, require_key('BACKUP_SIGNING_KEY'))


def authenticate(info):
    expected = info.get('signature')
    if not isinstance(expected, str) or len(expected) != 64:
        return False
    return any(hmac.compare_digest(expected, signature(info, secret)) for secret in
               [require_key('BACKUP_SIGNING_KEY'), *legacy_keys('BACKUP_LEGACY_KEYS')])


def check_entries(archive, is_safe):
    entries = archive.infolist()
    if len(entries) > MAX_ENTRIES:
        raise ValueError('Too many archive entries')
    names = [entry.filename.replace('\\', '/') for entry in entries]
    if len(names) != len(set(names)):
        raise ValueError('Duplicate archive entry')
    total = 0
    for entry in entries:
        mode = entry.external_attr >> 16
        if stat.S_ISLNK(mode) or mode and stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR):
            raise ValueError('Archive links and special files are forbidden')
        if not is_safe(entry.filename.rstrip('/')):
            raise ValueError('Unsafe archive path')
        if entry.flag_bits & 1:
            raise ValueError('Encrypted ZIP entries are unsupported')
        if entry.file_size > MAX_FILE or entry.file_size > max(1, entry.compress_size) * MAX_RATIO:
            raise ValueError('Archive file size or compression ratio limit exceeded')
        total += entry.file_size
    if total > MAX_EXPANDED:
        raise ValueError('Expanded archive size exceeds limit')


def hash_entry(archive, name, deadline):
    digest = hashlib.sha256(); size = 0
    with archive.open(name) as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b''):
            size += len(block)
            if size > MAX_FILE or time.monotonic() > deadline:
                raise ValueError('Archive extraction size or time limit exceeded')
            digest.update(block)
    return digest.hexdigest()


def check_container(handle):
    """Check EOCD before zipfile allocates Python objects for the directory."""
    import struct
    position = handle.tell()
    try:
        size = handle.seek(0, 2)
        if size > MAX_UPLOAD: raise ValueError('Compressed archive exceeds limit')
        handle.seek(max(0, size - 65557))
        tail = handle.read(65557)
        index = tail.rfind(b'PK\x05\x06')
        if index < 0 or len(tail)-index < 22: raise ValueError('Invalid ZIP end record')
        _, disk, start_disk, count_disk, count, directory_size, offset, comment = struct.unpack('<4s4H2IH', tail[index:index+22])
        if disk or start_disk or count_disk != count or count > MAX_ENTRIES or directory_size > MAX_MANIFEST or offset+directory_size > size or comment != len(tail)-index-22:
            raise ValueError('ZIP directory bounds exceeded; split/ZIP64 archives are unsupported')
    finally:
        handle.seek(position)

# A passive validator uses the same ledger implementation without utils' legacy
# package-initializer side effects (opening prefix.db during a file inspection).
_ledger_spec = importlib.util.spec_from_file_location("cloudtix_archive_privacy", Path(__file__).resolve().parents[1] / "utils/privacy_tombstones.py")
privacy_ledger = importlib.util.module_from_spec(_ledger_spec)
_ledger_spec.loader.exec_module(privacy_ledger)
