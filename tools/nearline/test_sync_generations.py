import unittest
import importlib.util
from pathlib import Path
from integrate import needs_processing

spec=importlib.util.spec_from_file_location('sync_generations',Path(__file__).with_name('sync-generations.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class ContinuousPolicyTest(unittest.TestCase):
    def test_replay_targets_only_collision_receipts_until_reviewed(self):
        previous={'mapping_sha256':'mapped','allow_recent':True,'quarantine_reasons':{'input_identity_collision':7}}
        self.assertTrue(needs_processing(previous,True,'mapped','binary-equivalent-v1'))
        self.assertFalse(needs_processing(previous|{'identity_policy':'binary-equivalent-v1'},True,'mapped','binary-equivalent-v1'))
        self.assertFalse(needs_processing(previous|{'quarantine_reasons':{'existing_identity_or_metadata_conflict':7}},True,'mapped','binary-equivalent-v1'))

    def test_continuous_import_waits_for_completed_article_tables(self):
        plan={'mappingSha256':'mapped','tables':[{'table':'tag_a','action':'import_articles'},{'table':'tag_b','action':'import_articles'},{'table':'show_cache','action':'nearline_only'}]}
        source={'tables':{'tag_a':{'status':'complete','chunks':[{'sha256':'hash'}]},'tag_b':{'status':'running','chunks':[{'sha256':'hash2'}]},'show_cache':{'status':'complete','chunks':[{'sha256':'hash3'}]}}}
        self.assertEqual(module.pending_chunks(plan,{'completed':{}},source,'binary-equivalent-v1'),[('tag_a',0)])


import fcntl
import json
import subprocess
import sys
import tempfile
import threading
import time
from unittest import mock


class InventoryFailureTest(unittest.TestCase):
    def test_listing_failure_finishes_receipt_without_exposing_diagnostics(self):
        pipeline = mock.Mock()
        pipeline.rclone.side_effect = RuntimeError('private diagnostic')
        saved = []
        config = {'baseline_plan': 'fixture', 'backup_config': 'fixture'}
        with mock.patch.object(module.subprocess, 'run', return_value=mock.Mock(stdout='inactive')), \
                mock.patch.object(module.shutil, 'disk_usage', return_value=mock.Mock(free=2**50)), \
                mock.patch.object(Path, 'read_text', return_value='{}'), \
                mock.patch.object(module, 'Pipeline', return_value=pipeline), \
                mock.patch.object(module, 'write_json', side_effect=lambda _, value: saved.append(value.copy())), \
                self.assertRaisesRegex(RuntimeError, 'private diagnostic'):
            module._synchronize_locked(config, 'sync', Path('.'), Path('fixture'))
        self.assertEqual([s['status'] for s in saved], ['running', 'failed'])
        self.assertIn('updated_at', saved[-1])
        self.assertNotIn('private diagnostic', json.dumps(saved))


class LockContentionTest(unittest.TestCase):
    """Colliding sync/replay invocations: keep mutual exclusion, never crash, never report skipped work as success."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.config = {'sync_state_dir': str(self.root), 'lock_wait_seconds': 0.3}
        self.held = []

    def tearDown(self):
        for handle in self.held:
            handle.close()
        self.tmp.cleanup()

    def hold(self, name):
        handle = (self.root / name).open('a')
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        self.held.append(handle)
        return handle

    def backup_running(self):
        # Proves the lock was acquired: the first step after locking is the backup check.
        return mock.patch.object(module.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, stdout='active\n'))

    def test_contended_shared_lock_writes_fresh_deferred_receipt_instead_of_raising(self):
        self.hold('lock')
        (self.root / 'status-replay.json').write_text(json.dumps({'status': 'replay_complete', 'updated_at': 'old'}))
        with self.backup_running() as run:
            status = module.synchronize(self.config, 'replay')
        run.assert_not_called()
        self.assertEqual(status['status'], 'deferred')
        self.assertEqual(status['reason'], 'shared_lock_busy')
        receipt = json.loads((self.root / 'status-replay.json').read_text())
        self.assertEqual(receipt['status'], 'deferred')
        self.assertNotEqual(receipt['updated_at'], 'old')

    def test_waits_for_a_short_overlapping_run_then_proceeds(self):
        handle = self.hold('lock')
        threading.Timer(0.2, handle.close).start()
        with self.backup_running() as run:
            status = module.synchronize(self.config | {'lock_wait_seconds': 5}, 'sync')
        run.assert_called_once()
        self.assertEqual(status['status'], 'waiting_for_verified_backup')

    def test_same_mode_collision_leaves_the_running_receipt_untouched(self):
        self.hold('lock-sync')
        (self.root / 'status-sync.json').write_text('{"status": "running"}')
        status = module.synchronize(self.config, 'sync')
        self.assertEqual((status['status'], status['reason']), ('deferred', 'same_mode_running'))
        self.assertEqual(json.loads((self.root / 'status-sync.json').read_text()), {'status': 'running'})

    def test_cli_exits_tempfail_for_deferred_work(self):
        self.hold('lock')
        config = self.root / 'config.json'
        config.write_text(json.dumps(self.config))
        result = subprocess.run([sys.executable, str(Path(module.__file__)), '--config', str(config), '--mode', 'replay'],
                                capture_output=True, text=True, cwd=Path(module.__file__).parent, timeout=30)
        self.assertEqual(result.returncode, module.DEFERRED_EXIT, result.stderr)
        self.assertNotIn('BlockingIOError', result.stderr)
        self.assertEqual(json.loads(result.stdout)['status'], 'deferred')

    def test_wait_for_lock_is_bounded(self):
        self.hold('lock')
        with (self.root / 'lock').open('a') as other:
            start = time.monotonic()
            self.assertFalse(module.wait_for_lock(other, 0.2))
            self.assertLess(time.monotonic() - start, 2)


class ReconcileBacklogTest(unittest.TestCase):
    """#31: integration finished but reconciliation lagged; keep reconciling instead of reporting caught_up."""

    def setUp(self):
        import hashlib
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        repo = Path(__file__).resolve().parents[2]
        mapping = hashlib.sha256((repo / 'app/data/legacy-media-mapping.json').read_bytes()).hexdigest()
        baseline = {'generation': '20261001T000000Z-aaaaaaaa', 'mappingSha256': mapping,
                    'tables': [{'table': 'tag_a', 'action': 'import_articles'}]}
        (root / 'baseline.json').write_text(json.dumps(baseline))
        (root / 'backup.json').write_text('{}')
        self.config = {'sync_state_dir': str(root / 'sync'), 'baseline_plan': str(root / 'baseline.json'),
                       'backup_config': str(root / 'backup.json'), 'env_file': '/dev/null', 'lock_wait_seconds': 0}
        self.gen = root / 'sync' / 'generations' / '20261102T000000Z-bbbbbbbb'
        self.gen.mkdir(parents=True)
        done = {'audit': 'nas:a', 'counts': {'already_imported': 1}, 'quarantine_reasons': {}, 'mapping_sha256': mapping,
                'allow_recent': True, 'identity_policy': 'binary-equivalent-v1', 'table': 'tag_a'}
        (self.gen / 'state.json').write_text(json.dumps({'completed': {'tag_a/h1': done, 'tag_a/h2': done | {'audit': 'nas:b'}}}))
        (self.gen / 'reconciliation.json').write_text(json.dumps({'chunks': {'tag_a/h1': {'audit': 'nas:a'}}}))
        pipeline = mock.MagicMock()
        pipeline.rclone.return_value = subprocess.CompletedProcess([], 0, stdout=b'20261102T000000Z-bbbbbbbb/\n')
        pipeline.load_manifest.return_value = {'tables': {'tag_a': {'status': 'complete', 'chunks': [{'sha256': 'h1'}, {'sha256': 'h2'}]}}}
        self.patches = [mock.patch.object(module, 'Pipeline', return_value=pipeline),
                        mock.patch.object(module.shutil, 'disk_usage', return_value=mock.Mock(free=2**50)),
                        mock.patch.object(module, 'catalog', return_value={'summary': {}})]
        for p in self.patches:
            p.start()
        self.reconciles = 0

    def tearDown(self):
        for p in self.patches:
            p.stop()
        self.tmp.cleanup()

    def run_cmd(self, args, **_):
        if args[0] == 'systemctl':
            return subprocess.CompletedProcess(args, 0, stdout='inactive\n')
        self.assertTrue(args[1].endswith('tools/nearline/reconcile.py'))
        self.reconciles += 1
        (self.gen / 'reconciliation.json').write_text(json.dumps({'chunks': {'tag_a/h1': {'audit': 'nas:a'}, 'tag_a/h2': {'audit': 'nas:b'}}}))
        return subprocess.CompletedProcess(args, 0)

    def test_reconciles_backlog_after_integration_then_reports_caught_up(self):
        with mock.patch.object(module.subprocess, 'run', side_effect=self.run_cmd), mock.patch.object(module, 'integrate') as integrate:
            first = module.synchronize(self.config, 'sync')
            second = module.synchronize(self.config, 'sync')
        integrate.assert_not_called()
        self.assertEqual(self.reconciles, 1)
        self.assertEqual(first['status'], 'reconcile_batch_complete')
        self.assertEqual((first['remaining_chunks'], first['unreconciled_chunks']), (0, 0))
        self.assertEqual(second['status'], 'caught_up')

    def test_unreconciled_chunks_compares_the_current_audit(self):
        state = {'completed': {'t/a': {'audit': 'x'}, 't/b': {'audit': 'y'}, 't/c': {'audit': 'new'}}}
        (self.gen / 'reconciliation.json').write_text(json.dumps({'chunks': {'t/a': {'audit': 'x'}, 't/c': {'audit': 'old'}}}))
        self.assertEqual(module.unreconciled_chunks(state, self.gen), ['t/b', 't/c'])


class DeferredExitUnitTest(unittest.TestCase):
    def test_both_units_treat_a_deferred_run_as_success(self):
        runtime = Path(__file__).resolve().parents[2] / 'runtime'
        for name in ('tag-legacy-continuous.service', 'tag-legacy-quarantine.service'):
            lines = (runtime / name).read_text().splitlines()
            self.assertIn('SuccessExitStatus=' + str(module.DEFERRED_EXIT), lines, name)
