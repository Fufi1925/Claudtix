"""Allowlisted storage diagnostics. Never return driver text or connection values."""
from __future__ import annotations

import errno
import socket
import sqlite3
import ssl


def storage_diagnostic(error: Exception) -> str:
    # Driver messages may contain passwords, URLs, SQL and user data. Inspect
    # them only for classification; every returned character is fixed here.
    detail = str(error).casefold()
    state = getattr(error, 'sqlstate', None)
    if isinstance(error, OSError) and error.errno in {errno.ENOSPC, errno.EDQUOT}:
        return 'LOCAL_SPACE: Zu wenig Speicherplatz. Auf Windows und im WSL-Dateisystem Platz freigeben und erneut starten.'
    if isinstance(error, OSError) and error.errno in {errno.EACCES, errno.EPERM}:
        return 'LOCAL_ACCESS: Kein Zugriff auf lokale Speicherdateien. Alle CloudTIX-Starter schließen und unter demselben Windows-Konto erneut öffnen. Datenverzeichnis nicht löschen.'
    if isinstance(error, sqlite3.Error):
        if 'locked' in detail or 'busy' in detail:
            return 'LOCAL_LOCKED: Lokale Datenbank ist belegt. Andere CloudTIX-Starter und Bot-Prozesse beenden und erneut starten. Keine Datenbankdateien löschen.'
        return 'LOCAL_DATABASE: Lokale Datenbank kann nicht gelesen oder geöffnet werden. Speicherplatz und Zugriffsrechte im WSL-Datenverzeichnis prüfen. Daten nicht löschen.'
    if state in {'28P01', '28000'} or 'password authentication failed' in detail:
        return 'AIVEN_AUTH: PostgreSQL lehnt die Anmeldung ab. Vollständigen ENV-Block mit der aktuellen AIVEN_DATABASE_URL und AIVEN_CA_CERT desselben Aiven-Dienstes erneut importieren.'
    if isinstance(error, ssl.SSLError) or any(word in detail for word in ('certificate verify failed', 'root certificate', 'does not match host name', 'certificate verification failed')):
        return 'AIVEN_TLS: Zertifikatsprüfung fehlgeschlagen. AIVEN_CA_CERT vollständig einschließlich BEGIN/END CERTIFICATE und die zugehörige AIVEN_DATABASE_URL neu importieren. TLS-Prüfung eingeschaltet lassen.'
    if isinstance(error, socket.gaierror) or any(word in detail for word in ('could not translate host name', 'name or service not known', 'temporary failure in name resolution', 'failed to resolve host')):
        return 'AIVEN_DNS: Datenbankadresse kann nicht aufgelöst werden. Internet/DNS in Windows und WSL sowie die aktuelle Aiven-Service-URI prüfen.'
    if state == '42501':
        return 'AIVEN_PERMISSION: Datenbankkonto darf die vorhandenen CloudTIX-Daten nicht lesen. Berechtigungen des ursprünglichen Aiven-Kontos prüfen; keinen leeren Ersatzbestand anlegen.'
    if state in {'42P01', '3F000', '3D000'}:
        return 'AIVEN_DATABASE: Erwartete Datenbank oder CloudTIX-Tabellen fehlen. ENV-Block des ursprünglichen Dienstes verwenden; keine neue Datenbank als Ersatz anlegen.'
    if state == '57014':
        return 'AIVEN_QUERY_TIMEOUT: Aiven hat die Datenabfrage wegen Zeitüberschreitung beendet. Dienstzustand und Auslastung in Aiven prüfen und erneut starten.'
    if (state and state.startswith('08')) or any(word in detail for word in ('connection refused', 'connection timed out', 'connection timeout', 'timeout expired', 'network is unreachable', 'no route to host', 'server closed the connection')):
        return 'AIVEN_CONNECTION: PostgreSQL ist nicht erreichbar oder hat die Verbindung beendet. In Aiven Status Running, Service-URI und Netzwerkfreigabe für diesen PC prüfen. Danach erneut starten.'
    return 'STORAGE_UNKNOWN: Speicherprüfung fehlgeschlagen. Aiven-Dienstzustand, vollständigen ENV-Block sowie lokalen Speicherplatz prüfen. Bereinigtes Host-Protokoll zur weiteren Diagnose verwenden; keine Secrets weitergeben.'
