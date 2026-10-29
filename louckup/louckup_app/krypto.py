"""Bot-Token verschluesselt ablegen.

Klartext in der Datenbank waere der denkbar schlechteste Ort dafuer:
jeder, der an die Datei kommt, haette damit jeden eingetragenen Bot
vollstaendig in der Hand. Verschluesselt wird mit demselben Schluessel,
der auch die Sessions signiert (LOUCKUP_SECRET_KEY) — der steht in der
Umgebung und nicht in der Datenbank.

Das ist keine Wunderwaffe: wer den Container und die Umgebung hat, hat
beides. Es verhindert nur den haeufigsten Fall — eine kopierte
Datenbankdatei.
"""

from __future__ import annotations

import base64
import hashlib


class KryptoFehler(RuntimeError):
    """Token konnte nicht ver- oder entschluesselt werden."""


def _fernet(schluessel: str, legacy=False):
    try:
        from cryptography.fernet import Fernet
    except ImportError as exc:  # pragma: no cover - nur wenn das Paket fehlt
        raise KryptoFehler(
            "Das Paket 'cryptography' fehlt. Es steht in louckup/requirements.txt."
        ) from exc

    if not schluessel:
        raise KryptoFehler("Kein Schluessel gesetzt (LOUCKUP_SECRET_KEY).")
    # Fernet will einen 32-Byte-Key in URL-Base64.
    roh = hashlib.sha256((schluessel if legacy else "cloudtix:louckup-token:v2:" + schluessel).encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(roh))


def verschluesseln(text: str, schluessel: str) -> str:
    return "v2:" + _fernet(schluessel).encrypt(text.encode("utf-8")).decode("ascii")


def entschluesseln(geheim: str, schluessel: str) -> str:
    import json, os
    from cryptography.fernet import InvalidToken
    raw = os.getenv("LOUCKUP_LEGACY_KEYS", "[]")
    try: previous = json.loads(raw)
    except ValueError: previous = raw.split(",")
    if not isinstance(previous, list) or len(previous) > 4 or any(not isinstance(x, str) or len(x) < 16 for x in previous):
        raise KryptoFehler("Invalid LOUCKUP_LEGACY_KEYS")
    for key in [schluessel, *previous]:
        try:
            return _fernet(key, legacy=not geheim.startswith("v2:")).decrypt(geheim.removeprefix("v2:").encode("ascii")).decode("utf-8")
        except InvalidToken: pass
    raise KryptoFehler("Previous encryption identity required; stored data was not modified")


def maske(token: str) -> str:
    """Nur die letzten vier Zeichen — genug zum Wiedererkennen."""
    if not token:
        return "—"
    if len(token) <= 8:
        return "••••"
    return f"{token[:6]}…{token[-4:]}"
