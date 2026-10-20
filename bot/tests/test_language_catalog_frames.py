"""Authored status alternatives are catalogued without evaluating runtime data."""
import ast
from pathlib import Path
import runpy


def test_static_status_choices_are_expanded_while_names_remain_opaque():
    catalog = runpy.run_path(str(Path(__file__).resolve().parents[2]/'tools/build_language_catalog.py'))
    tree = ast.parse('f"{actor} changed {name}: {\'enabled\' if active else \'disabled\'}"', mode='eval')
    assert catalog['conditional_frames'](tree.body) == ['{0} changed {1}: enabled','{0} changed {1}: disabled']
    tree = ast.parse('f"VC is now {\'🔒 locked\' if locked else \'🔓 unlocked\'}!"', mode='eval')
    assert catalog['conditional_frames'](tree.body) == ['VC is now 🔒 locked!','VC is now 🔓 unlocked!']
    # Never execute attribute lookups, formatters, calls, or conditional names.
    tree = ast.parse('f"Reason: {message.content if allowed else private.reason}"', mode='eval')
    assert catalog['conditional_frames'](tree.body) == []
