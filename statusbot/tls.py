"""Private server TLS and optional trust for the main bot, without insecure fallback."""
from __future__ import annotations

import ipaddress
import os
from pathlib import Path
import ssl
from urllib.parse import urlsplit


def main_ssl_context():
    context = ssl.create_default_context()
    pem = os.getenv("MAIN_BOT_CA_CERT", "").replace("\\n", "\n").strip()
    filename = os.getenv("MAIN_BOT_CA_FILE", "").strip()
    if pem:
        context.load_verify_locations(cadata=pem)
    if filename:
        context.load_verify_locations(cafile=filename)
    return context


def server_context():
    certificate = os.getenv("STATUS_SSL_CERTFILE", "").strip()
    key = os.getenv("STATUS_SSL_KEYFILE", "").strip()
    if not certificate and not key:
        return None
    if not certificate or not key:
        raise ValueError("Both STATUS_SSL_CERTFILE and STATUS_SSL_KEYFILE are required")
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(certificate, key)
    return context


def prepare_local_tls(data_dir: Path, public_url: str) -> dict[str, str]:
    """Keep a private local CA; renew server certificates without changing trust."""
    import datetime
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID

    url = urlsplit(public_url)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.path not in ("", "/") or url.query or url.fragment:
        raise ValueError("STATUS_PUBLIC_URL must be a public HTTPS origin with the assigned port")
    host = url.hostname
    try:
        alternative = x509.IPAddress(ipaddress.ip_address(host))
    except ValueError:
        alternative = x509.DNSName(host.encode("idna").decode("ascii"))
    folder = data_dir / "tls"
    if folder.is_symlink():
        raise ValueError("Linked TLS directories are not supported")
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    paths = {name: folder / filename for name, filename in {
        "ca": "ca.pem", "ca_key": "ca-private-key.pem", "certificate": "certificate.pem", "key": "private-key.pem",
    }.items()}
    if any(path.is_symlink() for path in paths.values()):
        raise ValueError("Linked TLS files are not supported")
    now = datetime.datetime.now(datetime.timezone.utc)

    def write(path, data, mode):
        temporary = path.with_suffix(path.suffix + ".new")
        with temporary.open("xb") as handle:
            os.chmod(temporary, mode)
            handle.write(data)
        os.replace(temporary, path)

    def private_bytes(key):
        return key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())

    if paths["ca"].exists() != paths["ca_key"].exists():
        raise ValueError("Incomplete existing CA; preserve and restore the original TLS files")
    if paths["ca"].exists():
        ca = x509.load_pem_x509_certificate(paths["ca"].read_bytes())
        ca_key = serialization.load_pem_private_key(paths["ca_key"].read_bytes(), password=None)
        if ca.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo) != ca_key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo):
            raise ValueError("Existing CA key does not match")
        if ca.not_valid_after_utc <= now + datetime.timedelta(days=100):
            raise ValueError("CA renewal requires reconnecting the public trust certificate")
    else:
        ca_key = ec.generate_private_key(ec.SECP256R1())
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "CloudTIX local status CA")])
        ca = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(ca_key.public_key())
              .serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(minutes=5))
              .not_valid_after(now + datetime.timedelta(days=3650)).add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
              .add_extension(x509.KeyUsage(digital_signature=True, key_cert_sign=True, crl_sign=True, key_encipherment=False, data_encipherment=False, content_commitment=False, key_agreement=False, encipher_only=None, decipher_only=None), critical=True)
              .sign(ca_key, hashes.SHA256()))
        write(paths["ca_key"], private_bytes(ca_key), 0o600)
        write(paths["ca"], ca.public_bytes(serialization.Encoding.PEM), 0o644)

    renew = not paths["certificate"].exists() or not paths["key"].exists()
    if not renew:
        certificate = x509.load_pem_x509_certificate(paths["certificate"].read_bytes())
        renew = certificate.not_valid_after_utc < now + datetime.timedelta(days=30) or alternative not in certificate.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    if renew:
        key = ec.generate_private_key(ec.SECP256R1())
        certificate = (x509.CertificateBuilder().subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, host)]))
                       .issuer_name(ca.subject).public_key(key.public_key()).serial_number(x509.random_serial_number())
                       .not_valid_before(now - datetime.timedelta(minutes=5)).not_valid_after(now + datetime.timedelta(days=90))
                       .add_extension(x509.SubjectAlternativeName([alternative]), critical=False)
                       .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
                       .add_extension(x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
                       .sign(ca_key, hashes.SHA256()))
        write(paths["key"], private_bytes(key), 0o600)
        write(paths["certificate"], certificate.public_bytes(serialization.Encoding.PEM) + ca.public_bytes(serialization.Encoding.PEM), 0o644)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(paths["certificate"], paths["key"])
    return {name: str(path) for name, path in paths.items()}


def seed_local_tls(data_dir: Path, source: Path) -> None:
    """Private first-install seed; existing server keys always take precedence."""
    import tempfile
    target = data_dir / "tls"
    if not source.is_dir() or target.exists():
        return
    if source.is_symlink() or target.is_symlink():
        raise ValueError("Linked TLS bootstrap directories are not supported")
    names = ("ca.pem", "ca-private-key.pem", "certificate.pem", "private-key.pem")
    if any(not (source / name).is_file() or (source / name).is_symlink() for name in names):
        raise ValueError("Incomplete private TLS installation seed")
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(source / "certificate.pem", source / "private-key.pem")
    data_dir.mkdir(mode=0o700, exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(prefix=".tls-seed-", dir=data_dir) as temporary:
        staged = Path(temporary) / "tls"
        staged.mkdir(mode=0o700)
        for name in names:
            path = staged / name
            with path.open("xb") as handle:
                os.chmod(path, 0o600 if "key" in name else 0o644)
                handle.write((source / name).read_bytes())
            if "key" in name:
                (source / name).chmod(0o600)
        os.replace(staged, target)
