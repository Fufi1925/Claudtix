"""Rank authored public help, including current feature guides and short follow-ups."""
from __future__ import annotations

import re
from typing import Any

from utils import cloudy_navigation, ticket_ai


def destination(entry: dict[str, Any], by_id: dict[str, dict]) -> str | None:
    """Articles link to their existing parent page, never to invented routes."""
    key = entry.get("destination") or entry.get("id")
    target = by_id.get(key)
    return key if target and target.get("path") else None


def guide(entry: dict, en: bool, by_id: dict[str, dict], allowed: set[str]):
    text = entry["text"][1 if en else 0]
    target = destination(entry, by_id)
    links = [target] if target in allowed else ["support"]
    if "{guildId}" in by_id.get(target, {}).get("path", "") and target not in allowed:
        text = ("Choose a server you have access to first.\n\n" if en else "Wähle zuerst einen Server aus, auf den du Zugriff hast.\n\n") + text
        links = [next((key for key in ("guilds", "dashboard", "support") if key in allowed), "support")]
    return text, links


def select(message: str, previous: list[dict], entries: list[dict], area_id: str):
    by_id = {entry["id"]: entry for entry in entries}
    area = by_id.get(area_id, by_id.get("dashboard"))
    followup = len(message.split()) <= 10 and bool(re.search(
        r"\b(?:das|dort|hier|weiter|danach|dann|es|that|there|here|next|then|it|why|warum|wo genau|where exactly)\b",
        message, re.I))
    query = " ".join([message] + ([item["text"][:500] for item in previous[-4:] if item["role"] == "user"] if followup else []))
    query_terms = ticket_ai._words(message) - {"server", "dashboard", "cloudtix"}
    context_terms = ticket_ai._words(query) - {"server", "dashboard", "cloudtix"}
    normalized = cloudy_navigation._normalise(message)
    prior_sources = next((item.get("sources", []) for item in reversed(previous) if item["role"] == "assistant"), [])

    def hits(terms, names):
        return sum(any(ticket_ai._terms_related(term, source) for source in names) for term in terms)

    def score(entry):
        required = entry.get("requires_keywords", [])
        if required and not any(re.search(r"(?<!\w)" + re.escape(cloudy_navigation._normalise(alias)) + r"(?!\w)",
                cloudy_navigation._normalise(query)) for alias in required): return 0
        names = ticket_ai._words(" ".join(entry["title"]) + " " + entry["id"].replace("-", " "))
        direct = hits(query_terms, names)
        # A complete feature name outweighs generic setup words in other guides.
        aliases = entry.get("keywords", []) + [
            title for title in entry["title"] if len(cloudy_navigation._normalise(title).split()) > 1
        ]
        keyword_hits = max((hits(query_terms, ticket_ai._words(alias)) for alias in aliases), default=0)
        phrase = max((len(alias.split()) for alias in aliases if
            re.search(r"(?<!\w)" + re.escape(cloudy_navigation._normalise(alias)) + r"(?!\w)", normalized)), default=0)
        if entry.get("direct_answer") and not direct and keyword_hits < 2 and not phrase: return 0
        result = direct * 10 + keyword_hits * 5 + min(phrase, 5) * 8
        if followup:
            result += hits(context_terms, names)
            if entry["id"] in prior_sources: result += 8
        # A generic 'Tickets' question should select the main page before a FAQ.
        if result and entry.get("destination"): result -= 4
        return result

    topical = sorted((entry for entry in entries if score(entry) > 0), key=score, reverse=True)
    topic = topical[0] if topical else None
    if re.search(r"\b(?:hier|here|diese seite|this page)\b", message, re.I) and area:
        explicit = any(query_terms & ticket_ai._words(" ".join(entry["title"] + entry.get("keywords", []))) for entry in topical)
        if not explicit: topic = area
    selected = [entry for entry in entries if (not entry.get("requires_keywords") or score(entry) > 0) and ticket_ai.matching_context(query,
        " ".join(entry["title"] + entry.get("keywords", []) + entry["text"]), limit=1)]
    selected.sort(key=lambda entry: (-score(entry), entry["id"] != area_id))
    selected = selected[:4]
    if topic and topic not in selected: selected.insert(0, topic)
    if area and area not in selected: selected.append(area)
    return topic, selected[:5]


def direct_guide(entry: dict | None, message: str) -> bool:
    """Location/setup FAQs can be immediate; faults and inverse requests need context."""
    return bool(entry and entry.get("direct_answer") and not re.search(
        r"\b(?:nicht|kein\w*|aus|off|not|never|cannot|can t|doesn|isn|aren|disable\w*|deaktivier\w*|ausschalt\w*|fehler\w*|error\w*|problem\w*|fail\w*|broken)\b",
        cloudy_navigation._normalise(message)))
