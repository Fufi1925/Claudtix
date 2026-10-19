"""Contracts for current UI entry points; no dependency on historical CSS tokens."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def assert_contracts(cases):
    errors = []
    for path, required, forbidden in cases:
        source = (ROOT / path).read_text(encoding='utf-8')
        for term in required:
            if term not in source:
                errors.append(f'{path}: required contract missing: {term}')
        for term in forbidden:
            if term in source:
                errors.append(f'{path}: forbidden behavior remains: {term}')
    assert not errors, '\n'.join(errors)
