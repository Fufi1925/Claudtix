"""Combine a verified personal TLS starter and a private purpose-key registry."""
import argparse
import base64
import importlib.util
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def prepare(starter, secrets_file, output):
    source = Path(starter).read_text()
    if source.count('    cpu_apply_update(project)\n') != 1 or source.count('    subprocess.run([sys.executable,str(starter),\'--install\'], check=True)\n') != 1:
        raise ValueError('Expected verified Infynix security starter; no output created')
    bundled = 'SECURITY_BUNDLE' in source
    if bundled and (source.count("SECURITY_BUNDLE = ''") != 1 or
                    source.count('    pending_security = prepare_security_environment(project)\n') != 1 or
                    source.count('    activate_security_environment(project, pending_security)\n') != 1):
        raise ValueError('Starter is already personalized; existing file retained')
    spec = importlib.util.spec_from_file_location('starter_security_module', ROOT / 'hosting/cpu_fix/security_bootstrap.py')
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    registry = json.loads(Path(secrets_file).read_text())
    if set(registry) != set(module.SECURITY_KEYS):
        raise ValueError('Private purpose-key registry is incomplete')
    spec = importlib.util.spec_from_file_location('starter_validate_keys', ROOT / 'bot/utils/security_keys.py')
    validator = importlib.util.module_from_spec(spec); spec.loader.exec_module(validator)
    validator.validate_values(registry, list(module.SECURITY_KEYS))
    bundle = base64.b64encode(json.dumps(registry, sort_keys=True).encode()).decode()
    if bundled:
        source = source.replace("SECURITY_BUNDLE = ''", 'SECURITY_BUNDLE = ' + repr(bundle))
    else:
        # Compatibility with verified starters produced before registry restore
        # became part of every generic update starter.
        bootstrap = (ROOT / 'hosting/cpu_fix/security_bootstrap.py').read_text()
        bootstrap = bootstrap.replace("SECURITY_BUNDLE = ''", 'SECURITY_BUNDLE = ' + repr(bundle))
        source = source.replace('    cpu_apply_update(project)\n', '    pending_security = prepare_security_environment(project)\n    cpu_apply_update(project)\n')
        install = "    subprocess.run([sys.executable,str(starter),'--install'], check=True)\n"
        source = source.replace(install, install + '    activate_security_environment(project, pending_security)\n')
        source = bootstrap + '\n\n' + source
    compile(source, 'start.py', 'exec')
    target = Path(output)
    if target.exists() or target.is_symlink():
        raise ValueError('Output already exists; no private starter overwritten')
    descriptor = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, 'w') as handle:
        handle.write(source)
    return {'starter_bytes': target.stat().st_size, 'private': True, 'old_keys_preserved_on_host': True}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--starter', type=Path, required=True)
    parser.add_argument('--secrets-file', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(prepare(args.starter, args.secrets_file, args.output)))
