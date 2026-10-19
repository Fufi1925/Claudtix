"""Build the credential-free source fixture bundle without importing bot state."""
from pathlib import Path
import runpy

root = Path(__file__).resolve().parents[1]
sources = runpy.run_path(str(root/'bot/utils/self_test_sources.py'))
sources['build'](root,root/'self-test-sources.zip')
