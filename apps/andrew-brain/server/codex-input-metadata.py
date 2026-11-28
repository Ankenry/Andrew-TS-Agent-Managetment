"""Private selected-session input metadata. No prompt/title/preview/history query."""
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import stat
import sys
import tomllib

class Denied(Exception):
    pass

def deny(code):
    raise Denied(code)

def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()

def regular(path, limit, owner):
    try:
        before = path.lstat()
    except FileNotFoundError:
        return None, ['absent', str(path)]
    if not stat.S_ISREG(before.st_mode) or before.st_uid not in (0, owner) or before.st_size > limit:
        deny('input_metadata_file_unqualified')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        opened = os.fstat(fd)
        if (opened.st_dev, opened.st_ino) != (before.st_dev, before.st_ino):
            deny('input_metadata_source_changed')
        data = b''
        while len(data) <= limit:
            chunk = os.read(fd, min(65536, limit + 1 - len(data)))
            if not chunk:
                break
            data += chunk
        after = os.fstat(fd)
    finally:
        os.close(fd)
    named = path.lstat()
    stamp = lambda s: [s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns]
    if len(data) > limit or stamp(opened) != stamp(after) or stamp(named) != stamp(after):
        deny('input_metadata_source_changed')
    return data, [str(path), *stamp(after), hashlib.sha256(data).hexdigest()]

def read_metadata(q):
    root = Path(q['root']).resolve(strict=True)
    home = Path(q['codexHome']).resolve(strict=True)
    proc = Path(q.get('procRoot', '/proc')) / str(q['pid'])
    image = q['image']
    def process_fence():
        s = (proc / 'stat').read_text().rsplit(') ', 1)[1].split()
        exe = (proc / 'exe').stat()
        source = Path(q['filename']).lstat()
        if (proc.stat().st_uid != image['uid'] or s[19] != q['startTicks'] or
                str((proc / 'cwd').resolve()) != str(root) or
                [exe.st_dev, exe.st_ino] != [image['dev'], image['ino']] or
                not stat.S_ISREG(source.st_mode) or
                [source.st_dev, source.st_ino] != [q['dev'], q['ino']] or
                os.readlink(proc / 'fd' / str(q['fd'])) != q['filename']):
            deny('input_metadata_process_or_source_changed')
        args = (proc / 'cmdline').read_bytes()
        return [q['pid'], s[19], exe.st_dev, exe.st_ino, source.st_dev, source.st_ino,
                hashlib.sha256(args).hexdigest()], args.decode().split('\0')
    process, args = process_fence()
    uid = image['uid']
    files = []
    def config(path):
        data, fence = regular(path, 1024 * 1024, uid)
        files.append(fence)
        return tomllib.loads(data.decode()) if data is not None else {}
    system_dir = Path(q.get('systemConfigDir', '/etc/codex'))
    system = config(system_dir / 'config.toml')
    user = config(home / 'config.toml')
    profile = user.get('profile')
    overrides = {}
    for i, arg in enumerate(args):
        if arg in ('-p', '--profile') or arg.startswith('--profile='):
            deny('input_named_profile_unqualified')
        value = args[i + 1] if arg in ('-c', '--config') and i + 1 < len(args) else arg[9:] if arg.startswith('--config=') else None
        if value is None:
            continue
        key, sep, raw = value.partition('=')
        key = key.strip()
        if key == 'profile' or key.startswith('profiles.'):
            deny('input_named_profile_unqualified')
        if key.startswith('tui.'):
            if key not in ('tui.status_line', 'tui.status_line_use_colors') or not sep:
                deny('input_keymap_or_override_unqualified')
            overrides[key] = tomllib.loads('value = ' + raw)['value']
        elif key in ('project_root_markers', 'projects') or key.startswith('projects.'):
            deny('input_project_discovery_unqualified')
    if profile:
        deny('input_named_profile_unqualified')
    if user.get('project_root_markers', ['.git']) != ['.git'] or system.get('project_root_markers', ['.git']) != ['.git']:
        deny('input_project_discovery_unqualified')
    # Current qualified source: explicit local status_line. Lower-precedence
    # cloud/default-only profiles are not inferred from absence of a local key.
    effective = dict(system.get('tui', {}))
    effective.update(user.get('tui', {}))
    explicit_local_profile = 'status_line' in user.get('tui', {})
    if effective.get('keymap'):
        deny('input_keymap_unqualified')
    boundary = next((p for p in [root, *root.parents] if (p / '.git').exists()), None)
    if boundary is None:
        deny('input_project_boundary_unqualified')
    ancestors = []
    p = root
    while True:
        ancestors.append(p)
        if p == boundary:
            break
        p = p.parent
    for p in reversed(ancestors):
        project = config(p / '.codex' / 'config.toml')
        tui = project.get('tui', {})
        if not tui:
            continue
        trust = user.get('projects', {}).get(str(p), {}).get('trust_level')
        if trust is None:
            trust = user.get('projects', {}).get(str(boundary), {}).get('trust_level')
        if trust != 'trusted':
            deny('input_project_profile_trust_unqualified')
        if tui.get('keymap'):
            deny('input_keymap_unqualified')
        effective.update(tui)
        explicit_local_profile |= 'status_line' in tui
    # Legacy managed sources have higher precedence; qualify only absence or
    # a source without TUI/profile/discovery overrides. Never ignore a veto.
    for p in [system_dir / 'managed_config.toml', home / 'managed_config.toml']:
        managed = config(p)
        if managed.get('tui') or managed.get('profile') or managed.get('project_root_markers'):
            deny('input_managed_profile_unqualified')
    if 'tui.status_line' in overrides:
        effective['status_line'] = overrides['tui.status_line']
        explicit_local_profile = True
    items = effective.get('status_line')
    allowed = {'model-with-reasoning', 'model-name', 'current-dir', 'thread-name',
               'context-remaining', 'context-used', 'context-window-size', 'used-tokens', 'fast-mode'}
    if not explicit_local_profile:
        deny('input_profile_origin_unqualified')
    if not isinstance(items, list) or len(items) > 9 or any(not isinstance(x, str) or x not in allowed for x in items) or len(set(items)) != len(items):
        deny('input_status_profile_unqualified')
    wanted = ['cwd', 'rollout_path']
    if 'thread-name' in items:
        wanted.append('name')
    if any(x in items for x in ('model-with-reasoning', 'model-name')):
        wanted.append('model')
    if 'model-with-reasoning' in items:
        wanted.append('reasoning_effort')
    row = None
    database_identity = None
    databases = sorted(home.glob('state_*.sqlite'), reverse=True)
    if len(databases) > 8:
        deny('input_metadata_database_shape_unknown')
    for database in databases:
        s = database.lstat()
        if not stat.S_ISREG(s.st_mode) or s.st_uid != uid:
            deny('input_metadata_database_unqualified')
        connection = sqlite3.connect(database.as_uri() + '?mode=ro', uri=True, timeout=1)
        try:
            connection.execute('PRAGMA query_only=ON')
            columns = {x[1] for x in connection.execute('PRAGMA table_info(threads)')}
            if not set(wanted).issubset(columns):
                continue
            selected = connection.execute('SELECT ' + ','.join(wanted) + ' FROM threads WHERE id=?', (q['sessionId'],)).fetchone()
            if selected is None:
                continue
            row = dict(zip(wanted, selected))
        finally:
            connection.close()
        after = database.lstat()
        if (s.st_dev, s.st_ino) != (after.st_dev, after.st_ino):
            deny('input_metadata_database_changed')
        database_identity = [str(database), s.st_dev, s.st_ino]
        break
    if row is None or str(Path(row['cwd']).resolve()) != str(root) or str(Path(row['rollout_path']).resolve()) != q['filename']:
        deny('input_metadata_session_mismatch')
    labels = []
    if 'model' in wanted:
        data, fence = regular(home / 'models_cache.json', 4 * 1024 * 1024, uid)
        files.append(fence)
        if data is None:
            deny('input_model_catalog_unavailable')
        models = json.loads(data).get('models', [])
        model = next((m for m in models if m.get('slug') == row['model']), None)
        if not model or not isinstance(model.get('display_name'), str) or not model['display_name']:
            deny('input_model_catalog_unavailable')
        labels = list(dict.fromkeys([model['slug'], model['display_name']]))
        if 'model-with-reasoning' in items and row['reasoning_effort'] not in ('minimal', 'none', 'low', 'medium', 'high', 'xhigh', 'max'):
            deny('input_reasoning_metadata_unavailable')
    name = row.get('name')
    if name is not None and (not isinstance(name, str) or len(name) > 512 or any(ord(c) < 32 for c in name)):
        deny('input_thread_name_unqualified')
    context = {'profileItems': items, 'modelLabels': labels, 'cwdLabels': [str(root)],
               'reasoningEffort': row.get('reasoning_effort'), 'threadLabel': name.strip() if name else None,
               'hintKeys': {'agents': '←', 'shortcuts': '?', 'warnings': 'f2'}}
    user_home = Path(q['userHome']).resolve()
    if root.is_relative_to(user_home):
        context['cwdLabels'].append('~/' + str(root.relative_to(user_home)))
    if str(root) == str(user_home):
        context['cwdLabels'].append('~')
    end_process, _ = process_fence()
    if end_process != process:
        deny('input_metadata_process_or_source_changed')
    context['supported'] = True
    context['privateFence'] = digest([process, files, database_identity, row, context])
    context['authority'] = 'selected-session SQLite explicit metadata + qualified local profile; rendered sequence must corroborate'
    return context

try:
    print(json.dumps(read_metadata(json.load(sys.stdin))))
except Denied as error:
    print(json.dumps({'supported': False, 'reason': str(error)}))
except Exception:
    print(json.dumps({'supported': False, 'reason': 'input_metadata_unavailable'}))
