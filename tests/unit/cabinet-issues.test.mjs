import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCabinet,layoutPaths,panelTarget} from '../../src/lib/furniture/cabinet.ts';
import {CABINET_PRESETS,cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {applyFix,issuesByPath} from '../../src/lib/furniture/issues.ts';

test('issues mirror every warning and blocking error for all presets', () => {
  for (const preset of CABINET_PRESETS) {
    const result = calculateCabinet(cabinetPreset(preset.id));
    const issues = result.issues ?? [];
    const warnings = result.warnings.filter(message => !message.startsWith('Proposed construction only.'));
    assert.deepEqual(issues.filter(issue => issue.severity === 'warning').map(issue => issue.message), warnings, preset.id);
    assert.deepEqual(issues.filter(issue => issue.severity === 'error').map(issue => issue.message), result.blockingErrors.map(error => error.message), preset.id);
  }
});

test('shelf sag targets its section and the split fix clears it', () => {
  const input = cabinetPreset('showcase');
  const sag = calculateCabinet(input).issues.find(issue => issue.fix === 'split-section');
  assert.ok(sag, 'showcase base shelves should sag');
  assert.equal(sag.target, 'layout/main/base');
  assert.ok(layoutPaths(input).has(sag.target));
  const fixed = applyFix(input, sag);
  const after = calculateCabinet(fixed);
  assert.equal(after.blockingErrors.length, 0);
  assert.ok(!(after.issues ?? []).some(issue => issue.target === 'layout/main/base' && issue.fix === 'split-section'));
  const base = fixed.compartments[0].sections.find(section => section.id === 'base');
  assert.equal(base.type, 'divider');
  assert.equal(base.children.length, 2);
});

test('carcass-level notes have no target', () => {
  const issues = calculateCabinet(cabinetPreset('wardrobe-2-door')).issues ?? [];
  const antiTip = issues.find(issue => issue.message.includes('anti-tip'));
  assert.ok(antiTip);
  assert.equal(antiTip.target, undefined);
});

test('undermount with thick drawer sides offers the side-mount fix', () => {
  const input = {...cabinetPreset('wardrobe-2-door'), slideSystem: 'undermount'};
  const issue = calculateCabinet(input).issues.find(item => item.fix === 'side-mount');
  assert.ok(issue);
  assert.equal(applyFix(input, issue).slideSystem, undefined);
});

test('panelTarget maps panels to the nearest form card', () => {
  const input = cabinetPreset('wardrobe-3-door');
  const paths = layoutPaths(input);
  const result = calculateCabinet(input);
  const face = result.panels.find(panel => /\/drawer-1\/(face|left)$/.test(panel.panelId));
  assert.ok(face, 'a drawer panel exists');
  assert.match(panelTarget(face.panelId, paths), /\/drawer-1$/);
  assert.equal(panelTarget('cabinet/side-left', paths), undefined);
  const hang = result.panels.find(panel => panel.panelId.includes('/upper-hang/'));
  if (hang) assert.equal(panelTarget(hang.panelId, paths), 'layout/double-hang/upper-hang');
});

test('issuesByPath groups located issues only', () => {
  const map = issuesByPath([{severity: 'warning', message: 'a', target: 'layout/x'}, {severity: 'warning', message: 'b'}, {severity: 'error', message: 'c', target: 'layout/x'}]);
  assert.equal(map.size, 1);
  assert.equal(map.get('layout/x').length, 2);
});
