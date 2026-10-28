"""Optional private TLS bundle; never stored in Git or a published release."""
import base64
import hashlib
import json
import os
from pathlib import Path
import ssl
import tempfile

TLS_BUNDLE = ''


def configure_api_tls(project):
    directory = project/'.infynix-https'
    certificate = directory/'certificate.pem'
    key = directory/'private-key.pem'
    if directory.is_symlink() or certificate.is_symlink() or key.is_symlink():
        raise ValueError('Verknuepfte HTTPS-Dateien sind nicht erlaubt.')
    if TLS_BUNDLE:
        data = json.loads(base64.b64decode(TLS_BUNDLE, validate=True))
        if set(data) != {'certificate', 'key'} or any(not isinstance(value,str) or len(value)>32000 for value in data.values()):
            raise ValueError('Ungueltiges HTTPS-Paket.')
        # Check existing files BEFORE writing anything. Renewals are explicit;
        # a new starter cannot silently change the certificate Vercel trusts.
        for target,field in ((certificate,'certificate'),(key,'key')):
            if target.exists() and target.read_text()!=data[field]:
                raise ValueError('Andere HTTPS-Konfiguration vorhanden; bestehende Dateien behalten.')
        directory.mkdir(mode=0o700,exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='.tls-stage-',dir=directory) as temp:
            staged_cert=Path(temp)/'certificate.pem';staged_key=Path(temp)/'key.pem'
            staged_cert.write_text(data['certificate']);staged_key.write_text(data['key']);staged_key.chmod(0o600)
            context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(staged_cert,staged_key)
            if not key.exists():os.replace(staged_key,key)
            if not certificate.exists():os.replace(staged_cert,certificate)
    if not certificate.exists() and not key.exists():
        return
    if not certificate.is_file() or not key.is_file():
        raise ValueError('Unvollstaendige HTTPS-Konfiguration; kein unverschluesselter Rueckfall.')
    context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(certificate,key)
    os.environ['CLOUDTIX_API_SSL_CERTFILE']=str(certificate)
    os.environ['CLOUDTIX_API_SSL_KEYFILE']=str(key)
    fingerprint=hashlib.sha256(ssl.PEM_cert_to_DER_cert(certificate.read_text())).hexdigest()[:16]
    print('[CloudTIX] Bot-API HTTPS aktiviert; Zertifikat '+fingerprint,flush=True)
