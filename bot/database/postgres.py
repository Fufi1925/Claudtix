"""Aiven PostgreSQL connection with certificate and hostname verification.

This is migration infrastructure, not an SQLite SQL compatibility layer.
Never fall back to an empty local database after a PostgreSQL error.
"""

from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass, field
import os
from pathlib import Path
import ssl
import tempfile
from urllib.parse import parse_qs, urlsplit


class ConfigurationError(ValueError):
    """Safe, credential-free error suitable for operator output."""


@dataclass(frozen=True)
class Settings:
    url: str = field(repr=False)
    ca_certificate: str = field(repr=False)

    @classmethod
    def from_environment(cls) -> Settings:
        url = os.environ.get("AIVEN_DATABASE_URL", "").strip()
        ca = os.environ.get("AIVEN_CA_CERT", "").strip()
        if not url or not ca:
            raise ConfigurationError("AIVEN_DATABASE_URL und AIVEN_CA_CERT müssen gesetzt sein.")
        try:
            parsed = urlsplit(url)
            port = parsed.port
            valid = (
                parsed.scheme in {"postgres", "postgresql"}
                and parsed.hostname and parsed.username and parsed.password
                and parsed.path not in {"", "/"} and port
                and not parsed.fragment
            )
            # Aiven supplies sslmode=require. Upgrade it below to verify-full.
            allowed = {"sslmode", "connect_timeout", "application_name"}
            if set(parse_qs(parsed.query, keep_blank_values=True)) - allowed:
                raise ValueError("unsupported URI options")
        except ValueError:
            valid = False
        if not valid:
            raise ConfigurationError("Ungültige Aiven Service URI; vollständig aus Connection information kopieren.")
        # Supports Railway editors containing literal \\n as well as multiline PEM.
        ca = ca.replace("\\n", "\n") + "\n"
        try:
            ssl.create_default_context(cadata=ca)
        except (ssl.SSLError, ValueError):
            raise ConfigurationError("AIVEN_CA_CERT muss das vollständige PEM-CA-Zertifikat enthalten.") from None
        return cls(url, ca)


@contextmanager
def connection(*, read_only: bool = False):
    """Open one bounded connection; commit on success, rollback on failure."""
    settings = Settings.from_environment()
    import psycopg

    # Private, short-lived file: libpq requires a pathname for sslrootcert.
    with tempfile.TemporaryDirectory(prefix="cloudtix-aiven-") as directory:
        certificate = Path(directory) / "ca.pem"
        certificate.write_text(settings.ca_certificate, encoding="ascii")
        certificate.chmod(0o600)
        with psycopg.connect(
            settings.url,
            sslmode="verify-full",
            sslrootcert=str(certificate),
            connect_timeout=10,
            application_name="cloudtix-migration",
            options="-c statement_timeout=30000 -c lock_timeout=5000",
        ) as db:
            if read_only:
                db.execute("SET TRANSACTION READ ONLY")
            yield db
