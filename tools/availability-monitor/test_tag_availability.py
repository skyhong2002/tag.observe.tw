import errno
import importlib.util
import json
import os
from pathlib import Path
import pwd
import shutil
import stat
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('tag_availability', Path(__file__).with_name('tag_availability.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

HOME = Path(pwd.getpwuid(os.getuid()).pw_dir)


def ok_probe(name, _url):
    row = module.empty_row(name)
    row.update(http_status=200, elapsed_seconds=0.01, bytes=10, result='ok', response_complete=True)
    return row


class StatePathTests(unittest.TestCase):
    def test_state_lives_under_the_accounts_real_home(self):
        self.assertEqual(module.STATE, HOME / '.local' / 'state' / 'tag-availability-monitor')
        other = importlib.util.module_from_spec(spec)
        with patch.object(pwd, 'getpwuid', return_value=SimpleNamespace(pw_dir='/home/example')):
            spec.loader.exec_module(other)
        self.assertEqual(other.STATE, Path('/home/example/.local/state/tag-availability-monitor'))

    def test_probes_match_the_services_and_gateway_origin(self):
        runtime = Path(__file__).resolve().parents[2] / 'runtime'
        endpoints = dict(module.ENDPOINTS)
        for name, unit in [('web', 'tag-web'), ('gateway', 'tag-analysis')]:
            lines = (runtime / (unit + '.service')).read_text().splitlines()
            port = next(line.split('=', 2)[2] for line in lines if line.startswith('Environment=PORT='))
            self.assertEqual(endpoints[name], f'http://127.0.0.1:{port}/')
        gateway = (runtime / 'tag-analysis.service').read_text().splitlines()
        self.assertIn('Environment=UI_ORIGIN=' + endpoints['web'].rstrip('/'), gateway)


class StoreTraversalTests(unittest.TestCase):
    """Store only accepts /home paths, so fixtures live in a private directory under the real home."""

    def setUp(self):
        if not HOME.is_relative_to('/home') or HOME.is_symlink():
            self.skipTest('requires a real home directory under /home')
        self.base = Path(tempfile.mkdtemp(prefix='.tag-availability-test-', dir=HOME))
        self.real = self.base / 'real'
        self.real.mkdir()
        self.alias = self.base / 'alias'
        self.alias.symlink_to(self.real)

    def tearDown(self):
        shutil.rmtree(self.base)

    def test_intermediate_symlink_is_still_refused(self):
        # The original failure: a legacy alias in the middle of the configured path.
        with self.assertRaises(OSError) as raised:
            module.Store(self.alias / 'state')
        self.assertIn(raised.exception.errno, (errno.ENOTDIR, errno.ELOOP))
        self.assertFalse((self.real / 'state').exists())

    def test_real_directory_path_writes_fresh_bounded_state(self):
        store = module.Store(self.real / 'state')
        try:
            store.write(module.collect(run_probe=ok_probe))
        finally:
            store.close()
        state = self.real / 'state'
        self.assertEqual(stat.S_IMODE(state.stat().st_mode), 0o700)
        latest = state / 'latest.json'
        self.assertEqual(stat.S_IMODE(latest.stat().st_mode), 0o600)
        self.assertLessEqual(latest.stat().st_size, module.MAX_STATE)
        result = json.loads(latest.read_text())
        self.assertEqual(result['schema'], 'tag-availability-v1')
        self.assertTrue(module.is_fresh(result, module.datetime.now(module.timezone.utc)))
        self.assertEqual(len(list(state.glob('history-*.json'))), 1)

    def test_insecure_directory_and_symlinked_latest_are_refused(self):
        self.real.chmod(0o755)
        with self.assertRaisesRegex(ValueError, 'state_permissions'):
            module.Store(self.real)
        self.real.chmod(0o700)
        target = self.base / 'untouched'
        target.write_text('unchanged')
        (self.real / 'latest.json').symlink_to(target)
        store = module.Store(self.real)
        try:
            with self.assertRaisesRegex(ValueError, 'state_file_permissions'):
                store.write(module.collect(run_probe=ok_probe))
        finally:
            store.close()
        self.assertEqual(target.read_text(), 'unchanged')

    def test_relative_and_non_home_paths_are_rejected(self):
        for path in ('relative/state', '/tmp/tag-availability-state', str(self.real / '..' / 'state')):
            with self.assertRaises(ValueError):
                module.Store(path)


if __name__ == '__main__':
    unittest.main()
