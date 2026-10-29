"""Strict JSON lists with a bounded non-executing reader for legacy role IDs."""
import ast
import json
import re


def parse_role_ids(raw):
    if raw is None or raw == '':
        return []
    if not isinstance(raw, str) or len(raw) > 4096:
        raise ValueError('Invalid stored role list')
    try:
        values = json.loads(raw)
    except (ValueError, RecursionError):
        if not re.fullmatch(r'[\s\[\](),0-9\x27\"]+', raw):
            raise ValueError('Invalid stored role list') from None
        try:
            values = ast.literal_eval(raw)
        except (ValueError, SyntaxError, RecursionError):
            raise ValueError('Invalid stored role list') from None
    if isinstance(values, (int, str)) and not isinstance(values, bool):
        values = [values]  # Legacy one-element CSV/list.
    if not isinstance(values, (list, tuple)) or len(values) > 100:
        raise ValueError('Invalid stored role list')
    result = []
    for value in values:
        if isinstance(value, bool) or not isinstance(value, (int, str)) or not re.fullmatch(r'[1-9][0-9]{0,19}', str(value)) or int(value) >= 2**64:
            raise ValueError('Invalid role ID')
        if int(value) not in result:
            result.append(int(value))
    return result
