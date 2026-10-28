"""Prepare a private, host-specific entry file; NEVER publish its private key."""
import argparse
import base64
from datetime import datetime,timedelta,timezone
import hashlib
import json
from pathlib import Path
import re


def prepare(starter, output, hostname, port):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes,serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID,ExtendedKeyUsageOID
    if not re.fullmatch(r'[a-z0-9.-]+',hostname) or '..' in hostname or not 1024<=port<=65535:
        raise ValueError('Explicit server hostname and allocated port required')
    output=Path(output);output.mkdir(mode=0o700,parents=True,exist_ok=True)
    material_path=output/'private-tls-material.json'
    if material_path.exists():
        material=json.loads(material_path.read_text())
        cert=x509.load_pem_x509_certificate(material['certificate'].encode())
        if hostname not in cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value.get_values_for_type(x509.DNSName):
            raise ValueError('Existing certificate belongs to another host; retained')
    else:
        key=ec.generate_private_key(ec.SECP256R1())
        subject=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,hostname)])
        now=datetime.now(timezone.utc)
        cert=(x509.CertificateBuilder().subject_name(subject).issuer_name(subject)
              .public_key(key.public_key()).serial_number(x509.random_serial_number())
              .not_valid_before(now-timedelta(minutes=5)).not_valid_after(now+timedelta(days=730))
              .add_extension(x509.SubjectAlternativeName([x509.DNSName(hostname)]),critical=False)
              .add_extension(x509.BasicConstraints(ca=True,path_length=0),critical=True)
              .add_extension(x509.KeyUsage(digital_signature=True,key_encipherment=False,
                  content_commitment=False,data_encipherment=False,key_agreement=False,
                  key_cert_sign=True,crl_sign=True,encipher_only=False,decipher_only=False),critical=True)
              .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]),critical=False)
              .sign(key,hashes.SHA256()))
        material={'certificate':cert.public_bytes(serialization.Encoding.PEM).decode(),
                  'key':key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,
                                          serialization.NoEncryption()).decode()}
        with material_path.open('x') as handle:json.dump(material,handle)
        material_path.chmod(0o600)
    source=Path(starter).read_text()
    if source.count("TLS_BUNDLE = ''")!=1:raise ValueError('Expected an unpersonalized TLS-capable starter')
    encoded=base64.b64encode(json.dumps(material).encode()).decode()
    source=source.replace("TLS_BUNDLE = ''",'TLS_BUNDLE = '+repr(encoded))
    compile(source,'start.py','exec')
    target=output/'start.py';target.write_text(source);target.chmod(0o600)
    (output/'certificate.pem').write_text(material['certificate'])
    (output/'vercel-config.json').write_text(json.dumps({'API_BASE_URL':f'https://{hostname}:{port}/api/v1',
         'BACKEND_TLS_CA_CERT':material['certificate']},indent=2)+'\n')
    (output/'SHA256SUMS.txt').write_text(hashlib.sha256(target.read_bytes()).hexdigest()+'  start.py\n')
    return {'host':hostname,'port':port,'starter_bytes':target.stat().st_size,
            'certificate_sha256':cert.fingerprint(hashes.SHA256()).hex(),
            'private_key_written_only_to_local_artifact':True}


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--starter',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True);parser.add_argument('--hostname',required=True)
    parser.add_argument('--port',type=int,required=True);args=parser.parse_args()
    print(json.dumps(prepare(args.starter,args.output,args.hostname,args.port)))
