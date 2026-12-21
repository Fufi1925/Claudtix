"""Small local incident history. Never persist messages, request URLs or arguments."""
import logging
from logging.handlers import RotatingFileHandler
import time


class IncidentFormat(logging.Formatter):
    converter = time.gmtime

    def format(self, record):
        stamp = self.formatTime(record, "%Y-%m-%dT%H:%M:%SZ")
        if record.name == "cloudtix.gateway" and record.msg in (
            "starting", "ready", "disconnected", "resumed"
        ):
            return f"{stamp} gateway {record.msg}"
        if record.name == "cloudtix.gateway" and record.msg in ("api_probe", "bot_probe"):
            if isinstance(record.args, tuple) and len(record.args) == 3 and all(type(v) is int for v in record.args):
                total, firewall, limit = record.args
                return f"{stamp} {record.msg} total_ms={total} firewall_ms={firewall} limit_ms={limit}"
        error = record.exc_info[0].__name__ if record.exc_info and record.exc_info[0] else "-"
        return f"{stamp} {record.levelname} {record.module}:{record.lineno} {error}"


def slow_probe(api, total, firewall, limit):
    log = logging.getLogger("cloudtix.gateway")
    if log.handlers:
        log.warning("api_probe" if api else "bot_probe", total, firewall, limit)


def install(bot):
    root = logging.getLogger()
    log = logging.getLogger("cloudtix.gateway")
    if log.handlers:
        return
    try:
        sink = RotatingFileHandler("gateway-health.log", maxBytes=256*1024,
                                   backupCount=2, encoding="utf-8")
    except OSError:
        root.warning("Gateway diagnostics unavailable")
        return
    sink.setFormatter(IncidentFormat())
    sink.setLevel(logging.WARNING)
    root.addHandler(sink)
    log.propagate = False
    log.setLevel(logging.WARNING)
    log.addHandler(sink)

    async def ready():
        log.warning("ready")

    async def disconnected():
        log.warning("disconnected")

    async def resumed():
        log.warning("resumed")

    bot.add_listener(ready, "on_ready")
    bot.add_listener(disconnected, "on_disconnect")
    bot.add_listener(resumed, "on_resumed")
    log.warning("starting")
