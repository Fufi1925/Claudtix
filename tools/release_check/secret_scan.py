"""Read tracked text only; report credential-shaped findings WITHOUT values."""
from collections import Counter
import argparse
import json
from pathlib import Path
import re
import subprocess

ROOT=Path(__file__).resolve().parents[2]
RULES={
 'private_key':re.compile(r'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----'),
 'discord_token':re.compile(r'(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{23,28}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27,}(?![A-Za-z0-9_-])'),
 'discord_mfa':re.compile(r'mfa\.[A-Za-z0-9_-]{40,}'),
 'provider_key':re.compile(r'(?:gsk_[A-Za-z0-9]{35,}|sk-(?:proj-)?[A-Za-z0-9_-]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[A-Z0-9]{16})'),
 'credential_uri':re.compile(r'(?:postgres(?:ql)?|mysql|redis)://[^\s:@/]+:[^\s@/]+@[^\s"\x27<>]+'),
 'webhook_secret':re.compile(r'https://(?:canary\.|ptb\.)?discord(?:app)?\.com/api/webhooks/\d+/[A-Za-z0-9_-]{25,}'),
}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=ROOT/'analysis/railway_deployment/secret-scan.json')
    args=parser.parse_args()
    paths=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0')
    added=set(subprocess.check_output(['git','diff','--name-only','origin/main','-z'],cwd=ROOT).decode().split('\0'))
    findings=[];scanned=0;forbidden=[]
    for name in paths:
        path=ROOT/name
        if not name or not path.is_file() or path.is_symlink():continue
        if (path.name.startswith('.env') and path.name != '.env.example') or path.suffix in ('.key','.p12','.pfx','.db','.sqlite','.sqlite3'):forbidden.append(name)
        try:text=path.read_text()
        except (UnicodeError,OSError):continue
        scanned+=1
        for rule,pattern in RULES.items():
            for match in pattern.finditer(text):
                findings.append({'file':name,'line':text.count('\n',0,match.start())+1,'rule':rule,'changed_in_release':name in added,'test_or_example':any(part in path.parts for part in ('tests','integration_tests')) or path.name.startswith('test_') or path.name.endswith('_test.go') or 'example' in path.name.lower()})
    result={'boundary':'tracked text and known forbidden tracked filename checks; findings never contain matched secret values','files_scanned':scanned,'forbidden_tracked_files':forbidden,'candidate_count':len(findings),'by_rule':dict(Counter(x['rule'] for x in findings)),'findings':findings,'warning':'heuristic scan, not proof that every possible secret format is absent; fixture candidates require manual review'}
    output=args.output;output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result))

if __name__=='__main__':main()
