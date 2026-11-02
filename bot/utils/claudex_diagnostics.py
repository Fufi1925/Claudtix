"""Only bounded error codes/statuses are retained, never prompts or secrets."""
import time
import uuid
from utils import claudex_store as store

COPY = {
 'key_missing': ('Der Ticket-KI-Secret ist im Hauptbot nicht gesetzt.', 'The Ticket AI secret is missing on the main bot.', 'Den vorhandenen GROQ_TICKET_AI_KEY in der Hauptbot-Konfiguration prüfen und neu starten.', 'Check the existing GROQ_TICKET_AI_KEY in the main bot configuration and restart.'),
 'key_format': ('Der Ticket-KI-Secret hat ein ungültiges Format.', 'The Ticket AI secret has an invalid format.', 'Den bestehenden Groq-Schlüssel ohne Anführungszeichen oder Bot-Token eintragen; keinen separaten Chat-Key anlegen.', 'Use the existing Groq key without quotes or a bot token; do not create a separate chat key.'),
 'key_rejected': ('Der KI-Anbieter lehnt den Ticket-KI-Schlüssel ab.', 'The AI service rejected the Ticket AI key.', 'Den bestehenden Ticket-KI-Zugang prüfen; ein widerrufener oder falscher Schlüssel wird mit HTTP 401 abgelehnt.', 'Check the existing Ticket AI credential; revoked or incorrect keys are rejected with HTTP 401.'),
 'access_denied': ('Der KI-Anbieter verweigert den Zugriff.', 'The AI service denied access.', 'Kontozugriff, Organisationsregeln und Modellfreigaben beim Ticket-KI-Anbieter prüfen.', 'Check account access, organisation policies and model permissions with the Ticket AI provider.'),
 'rate_limited': ('Das Anfrage- oder Tokenlimit des KI-Anbieters ist erreicht.', 'The AI request or token rate limit has been reached.', 'Die angezeigte Wartezeit beachten. Der Zugang wird mit der Ticket-KI geteilt; bei häufigen Limits Verlauf oder Wissen verkleinern.', 'Wait for the indicated retry interval. The credential is shared with Ticket AI; reduce history or knowledge if limits recur.'),
 'quota_exhausted': ('Das Kontingent des KI-Anbieters ist ausgeschöpft.', 'The AI service quota is exhausted.', 'Kontingent und Abrechnung des vorhandenen Ticket-KI-Zugangs prüfen. Zusätzliche Server-Credits beheben kein Anbieterlimit.', 'Check quota and billing for the existing Ticket AI credential. Extra server credits do not remove a provider limit.'),
 'model_unavailable': ('Keines der Ticket-KI-Modelle ist verfügbar.', 'None of the Ticket AI models is available.', 'GROQ_TICKET_AI_MODEL und Modellfreigaben prüfen. Die gemeinsamen Ausweichmodelle wurden bereits berücksichtigt.', 'Check GROQ_TICKET_AI_MODEL and model permissions. Shared fallback models have already been considered.'),
 'request_rejected': ('Der KI-Anbieter hat die Anfrage abgelehnt.', 'The AI service rejected the request.', 'Ticket-KI-Modell und dessen Anfragegrenzen prüfen. Eine Anfrage mit minimalen unterstützten Parametern wird ebenfalls versucht.', 'Check the Ticket AI model and request limits. A request with minimal supported parameters is also attempted.'),
 'context_limit': ('Der Gesprächskontext überschreitet das Anbieterlimit.', 'The conversation context exceeds the provider limit.', 'Gesprächsverlauf verkürzen und Wissensquellen verkleinern; anschließend erneut testen.', 'Reduce conversation history and knowledge sources, then retry.'),
 'timeout': ('Der KI-Anbieter hat nicht rechtzeitig geantwortet.', 'The AI service did not respond in time.', 'Netzwerkverbindung des Hauptbots prüfen und erneut testen.', 'Check the main bot network connection and retry.'),
 'connection_failed': ('Der Hauptbot erreicht den KI-Anbieter nicht.', 'The main bot cannot reach the AI service.', 'DNS, ausgehenden HTTPS-Zugriff und die Netzwerkregeln des Hauptservers prüfen.', 'Check DNS, outbound HTTPS access and the main server network rules.'),
 'tls_failed': ('Die sichere Verbindung zum KI-Anbieter konnte nicht geprüft werden.', 'The secure connection to the AI service could not be verified.', 'Systemzeit und vertrauenswürdige Zertifikate des Hauptservers prüfen; die TLS-Prüfung nicht deaktivieren.', 'Check system time and trusted certificates on the main server; keep TLS verification enabled.'),
 'empty_response': ('Der KI-Anbieter lieferte keinen sichtbaren Antworttext.', 'The AI service returned no visible answer.', 'Ticket-KI-Modell prüfen. Die gemeinsame Behandlung von Reasoning-Budget und Ausweichmodellen ist aktiv.', 'Check the Ticket AI model. Shared reasoning-budget handling and fallback models are enabled.'),
 'invalid_response': ('Der KI-Anbieter lieferte ein ungültiges Antwortformat.', 'The AI service returned an invalid response format.', 'Erneut testen und den Fehlercode dem Support nennen.', 'Retry and provide the error code to support.'),
 'upstream_unavailable': ('Der KI-Anbieter meldet eine Dienststörung.', 'The AI service reports an outage.', 'Später erneut testen; der HTTP-Status steht unten.', 'Retry later; the HTTP status is shown below.'),
 'unsafe_response': ('Die Testantwort wurde vom Claudex-Schutz verworfen.', 'Claudex safety checks rejected the test response.', 'Erneut testen. Vertrauliche oder nicht erlaubte Inhalte werden nicht angezeigt.', 'Retry. Confidential or disallowed content is never displayed.'),
 'test_cooldown': ('Bitte vor dem nächsten KI-Test kurz warten.', 'Please wait briefly before the next AI test.', 'Der Test kann nach Ablauf der Wartezeit erneut gestartet werden.', 'Retry the test after the wait interval.'),
 'busy': ('Es läuft bereits eine KI-Anfrage.', 'An AI request is already running.', 'Kurz warten und erneut testen.', 'Wait briefly and retry.'),
}


def detail(code, language='de', http_status=None, retry_after=None):
    code = code.removeprefix('ai_')
    if code not in COPY: code = 'upstream_unavailable'
    de, en, action_de, action_en = COPY[code]
    return {'ok':False,'code':'AI_'+code.upper(),'message':de if language=='de' else en,
        'action':action_de if language=='de' else action_en,'http_status':http_status,
        'retry_after':retry_after}


def public_message(code, language):
    code = code.removeprefix('ai_')
    if code not in COPY:return None
    # Do not expose provider names, environment variables or private details.
    messages = {
      'key_missing':('Der KI-Zugang ist nicht eingerichtet.','The AI credential is not configured.'),
      'key_format':('Der KI-Zugang ist falsch eingerichtet.','The AI credential is incorrectly configured.'),
      'key_rejected':('Der KI-Zugang wurde abgelehnt.','The AI credential was rejected.'),
      'access_denied':('Der KI-Zugang hat keine Freigabe.','The AI credential does not have access.'),
      'rate_limited':('Das Anfragelimit des KI-Zugangs ist erreicht. Bitte kurz warten.','The AI request limit has been reached. Please wait.'),
      'quota_exhausted':('Das Kontingent des KI-Zugangs ist aufgebraucht.','The AI service quota is exhausted.'),
      'model_unavailable':('Die KI-Konfiguration ist derzeit nicht verfügbar.','The AI configuration is currently unavailable.'),
      'context_limit':('Der Gesprächsverlauf oder das Serverwissen ist zu groß.','The conversation or server knowledge is too large.'),
      'timeout':('Die KI-Antwort hat zu lange gedauert.','The AI response timed out.'),
      'connection_failed':('Die Verbindung zum KI-Dienst ist fehlgeschlagen.','The AI connection failed.'),
      'tls_failed':('Die sichere Verbindung zum KI-Dienst ist fehlgeschlagen.','The secure AI connection failed.'),
    }
    pair=messages.get(code,('Die KI-Anfrage konnte nicht abgeschlossen werden.','The AI request could not be completed.'))
    return ('Claudex KI: '+pair[0]+' Fehlercode: AI_'+code.upper()+'. Es wurde kein Credit verbraucht.' if language=='de' else
        'Claudex KI: '+pair[1]+' Error code: AI_'+code.upper()+'. No credit was charged.')


async def record(guild_id, code, http_status=None, retry_after=None):
    code=code.removeprefix('ai_')
    if code not in COPY:code='upstream_unavailable'
    reference=uuid.uuid4().hex[:12]
    async with store.connection() as db:
        await db.execute('INSERT INTO claudex_diagnostics VALUES(?,?,?,?,?,?)',
            (reference,guild_id,code,http_status,retry_after,time.time()))
        await db.execute('DELETE FROM claudex_diagnostics WHERE created_at<? OR reference NOT IN (SELECT reference FROM claudex_diagnostics ORDER BY created_at DESC LIMIT 200)',(time.time()-3*86400,))
        await db.commit()
    return reference


async def recent(language='de'):
    async with store.connection() as db:
        await db.execute('DELETE FROM claudex_diagnostics WHERE created_at<?',(time.time()-3*86400,))
        rows=await (await db.execute('SELECT * FROM claudex_diagnostics ORDER BY created_at DESC LIMIT 10')).fetchall()
        await db.commit()
    return [{**detail(row['code'],language,row['http_status'],row['retry_after']),
        'reference':row['reference'],'guild_id':str(row['guild_id']) if row['guild_id'] else None,
        'checked_at':row['created_at']} for row in rows]
