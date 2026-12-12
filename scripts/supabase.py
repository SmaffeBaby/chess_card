#!/usr/bin/env python3
"""Pinned official self-hosted Supabase; secrets stay in ignored runtime files."""
import concurrent.futures
import json
import os
import shutil
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / 'infra/supabase/runtime'
REF = 'self-hosted/v0.8.6'
BASE = f'https://raw.githubusercontent.com/supabase/supabase/{REF}/docker/'


def run(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def read_env(path):
    return dict(line.split('=', 1) for line in path.read_text().splitlines() if line and not line.startswith('#') and '=' in line)


def update_env(path, updates):
    lines = path.read_text().splitlines()
    seen = set()
    for i, line in enumerate(lines):
        key = line.split('=', 1)[0]
        if key in updates:
            lines[i] = f'{key}={updates[key]}'
            seen.add(key)
    lines.extend(f'{k}={v}' for k, v in updates.items() if k not in seen)
    path.write_text('\n'.join(lines) + '\n')
    path.chmod(0o600)


def compose(*args):
    run(['docker', 'compose', '--project-name', 'chess-supabase', *args], cwd=RUNTIME)


def write_local_override():
    # Give first-run migrations time on memory-constrained Docker Desktop hosts.
    services = ('studio', 'api-gw', 'auth', 'rest', 'realtime', 'storage', 'imgproxy', 'meta', 'functions', 'db', 'supavisor')
    override = 'services:\n' + ''.join(f'  {name}:\n    healthcheck:\n      start_period: 120s\n' for name in services)
    (RUNTIME / 'docker-compose.local.yml').write_text(override)


def init():
    for tool in ('curl', 'openssl', 'jq'):
        if shutil.which(tool) is None:
            sys.exit(f'Для инициализации требуется {tool}')
    if (RUNTIME / '.env').exists():
        sys.exit('Supabase уже настроен. Существующие секреты и данные сохранены.')
    RUNTIME.mkdir(parents=True, exist_ok=True)
    tree = RUNTIME / '.upstream-tree.json'
    run(['curl', '-fsSL', '--retry', '2', '--max-time', '90', f'https://api.github.com/repos/supabase/supabase/git/trees/{REF}:docker?recursive=1', '-o', str(tree)])
    entries = json.loads(tree.read_text())
    if entries.get('truncated'):
        sys.exit('GitHub returned a truncated tree; initialization stopped.')
    paths = [item['path'] for item in entries['tree'] if item['type'] == 'blob']
    def download(name):
        target = RUNTIME / name
        target.parent.mkdir(parents=True, exist_ok=True)
        run(['curl', '-fsSL', '--retry', '3', '--max-time', '90', BASE + name, '-o', str(target)])
        target.chmod(0o755 if target.suffix == '.sh' else 0o644)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(download, paths))
    for directory in RUNTIME.rglob('*'):
        if directory.is_dir():
            directory.chmod(0o755)
    # Official key scripts print secrets; capture output rather than writing to terminal/logs.
    envfile = RUNTIME / '.env'
    envfile.write_text((RUNTIME / '.env.example').read_text())
    envfile.chmod(0o600)
    for script in ('generate-keys.sh', 'add-new-auth-keys.sh'):
        result = subprocess.run(['sh', f'utils/{script}', '--update-env'], cwd=RUNTIME, capture_output=True)
        if result.returncode:
            sys.exit(f'Ошибка {script}; проверьте наличие openssl и jq. Секреты не выводятся.')
    backup = RUNTIME / '.env.old'
    if backup.exists():
        backup.unlink()
    update_env(envfile, {
        'COMPOSE_FILE': 'docker-compose.yml:docker-compose.local.yml:../auth.compose.yml:../storage.compose.yml',
        'SITE_URL': 'https://localhost:3443',
        'API_EXTERNAL_URL': 'https://localhost:8443',
        'SUPABASE_PUBLIC_URL': 'https://localhost:8443',
        'ADDITIONAL_REDIRECT_URLS': 'https://localhost:3443/**',
        'POOLER_TENANT_ID': 'chess-platform',
        'STUDIO_DEFAULT_ORGANIZATION': 'Chess Platform',
        'STUDIO_DEFAULT_PROJECT': 'Local',
    })
    # Isolate upstream fixed container names and publish every port only to loopback.
    # Apply directly to the pinned upstream file; no compose interpolation of secrets in scripts.
    p = RUNTIME / 'docker-compose.yml'
    lines = p.read_text().splitlines()
    import re
    for i, line in enumerate(lines):
        if re.match(r'\s+container_name:', line):
            lines[i] = line.replace('container_name: ', 'container_name: chess-')
        if re.match(r'\s+- ["\']?\$\{(?:API_GW_HTTP_PORT|PROXY_HTTP_PORT|PROXY_HTTPS_PORT|POSTGRES_PORT|POOLER_PROXY_PORT_TRANSACTION)', line):
            lines[i] = line.replace('- ${', '- 127.0.0.1:${').replace('- "${', '- "127.0.0.1:${')
    p.write_text('\n'.join(lines) + '\n')
    write_local_override()
    (RUNTIME / '.supabase-version').write_text(f'ref={REF}\n')
    values = read_env(envfile)
    web_env = ROOT / 'apps/web/.env'
    if not web_env.exists():
        web_env.write_text('')
    update_env(web_env, {'VITE_SUPABASE_URL': 'https://localhost:8443', 'VITE_SUPABASE_PUBLISHABLE_KEY': values['SUPABASE_PUBLISHABLE_KEY']})
    if not (ROOT / '.env').exists():
        (ROOT / '.env').write_text((ROOT / '.env.example').read_text())
    update_env(ROOT / '.env', {
        'DATABASE_URL': f"postgresql://postgres.chess-platform:{values['POSTGRES_PASSWORD']}@host.docker.internal:5432/postgres",
        'SUPABASE_JWT_SECRET': values['JWT_SECRET'],
        'SUPABASE_JWT_ISSUER': 'https://localhost:8443',
    })
    print(f'Supabase {REF} настроен. Секреты: infra/supabase/runtime/.env (не коммитить).')


def migrate():
    # SQL is applied atomically with a history table, so repeated runs are safe.
    migrations = Path(os.environ.get('CHESS_MIGRATIONS_DIR', ROOT / 'supabase/migrations'))
    if not migrations.is_dir():
        sys.exit(f'Каталог миграций не найден: {migrations}')
    compose('exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c',
            'CREATE SCHEMA IF NOT EXISTS chess_migrations; CREATE TABLE IF NOT EXISTS chess_migrations.applied(version text PRIMARY KEY);')
    for path in sorted(migrations.glob('*.sql')):
        version = path.stem
        result = subprocess.check_output(['docker', 'compose', '--project-name', 'chess-supabase', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', 'postgres', '-At', '-c', f"SELECT count(*) FROM chess_migrations.applied WHERE version='{version}'"], cwd=RUNTIME, text=True)
        if result.strip() == '1':
            continue
        sql = path.read_text().strip()
        if not sql.lower().startswith('begin;') or not sql.lower().endswith('commit;'):
            sys.exit(f'{path.name}: migration must use begin/commit')
        sql = sql[:-len('commit;')] + f"INSERT INTO chess_migrations.applied VALUES ('{version}');\ncommit;\n"
        run(['docker', 'compose', '--project-name', 'chess-supabase', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], cwd=RUNTIME, input=sql, text=True)
        print(f'Применена {path.name}')


def configure_mail():
    from email.utils import parseaddr
    values = read_env(ROOT / '.env')
    required = ('SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM')
    if any(not values.get(key) for key in required):
        sys.exit('Заполните серверные SMTP_* в корневом .env')
    sender_name, sender_email = parseaddr(values['SMTP_FROM'])
    if not sender_email or '@' not in sender_email:
        sys.exit('Некорректный SMTP_FROM')
    if values.get('SMTP_SECURE', 'true') == 'true' and values['SMTP_PORT'] != '465':
        sys.exit('Для implicit TLS в Supabase Auth используйте SMTP_PORT=465')
    runtime_env = RUNTIME / '.env'
    files = read_env(runtime_env).get('COMPOSE_FILE', 'docker-compose.yml:docker-compose.local.yml')
    if '../auth.compose.yml' not in files.split(':'):
        files += ':../auth.compose.yml'
    update_env(runtime_env, {
        **{key: values[key] for key in ('SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS')},
        'SMTP_ADMIN_EMAIL': sender_email,
        'SMTP_SENDER_NAME': sender_name or 'Chess-Card',
        'ENABLE_EMAIL_SIGNUP': 'true', 'ENABLE_EMAIL_AUTOCONFIRM': 'false',
        'DISABLE_SIGNUP': 'false', 'COMPOSE_FILE': files,
    })
    print('SMTP и подтверждение почты настроены. Секреты не выводятся.')


if __name__ == '__main__':
    os.umask(0o077)
    action = sys.argv[1] if len(sys.argv) > 1 else 'help'
    if action == 'init':
        init()
    elif action in ('up', 'down', 'migrate', 'configure-mail'):
        if not (RUNTIME / '.env').exists():
            sys.exit('Сначала выполните make supabase-init')
        if action == 'up':
            compose('up', '-d', '--quiet-pull', '--wait', '--wait-timeout', '300')
        elif action == 'down':
            compose('down')
        elif action == 'configure-mail':
            configure_mail()
        else:
            migrate()
    else:
        sys.exit('Usage: python3 scripts/supabase.py init|up|down|migrate|configure-mail')
