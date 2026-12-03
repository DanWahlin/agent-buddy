import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {
  appearanceFromDevice, characterAppearancePacket, defaultCharacterAppearance,
  deviceCharacterAppearance, loadCharacterAppearance, parseCharacterAppearanceLine,
  saveCharacterAppearance,
} from '../src/character-appearance.js';

const pack = {
  palettes: [{id: 'stable', name: 'Stable'}, {id: 'insiders', name: 'Insiders'}] as const,
  accessories: [
    {id: 'cowboy-hat', name: 'Cowboy Hat', thumbnail: true},
    {id: 'top-hat-monocle', name: 'Grand Top Hat & Monocle', thumbnail: true},
    {id: 'propeller-hat', name: 'Propeller Hat', thumbnail: true},
  ] as const,
};

test('appearance packets round-trip palette and accessory indices', () => {
  const device = deviceCharacterAppearance(
    {palette: 'insiders', accessory: 'propeller-hat'},
    pack as never);
  assert.deepEqual(device, {palette: 1, accessory: 2});
  assert.equal(characterAppearancePacket(device), '~1,2\n');
  assert.deepEqual(parseCharacterAppearanceLine('CHARACTER_APPEARANCE palette=1 accessory=2'), device);
  assert.deepEqual(appearanceFromDevice(device, pack as never),
    {palette: 'insiders', accessory: 'propeller-hat'});
  assert.equal(characterAppearancePacket({palette: 0, accessory: 255}), '~0,255\n');
  assert.throws(() => characterAppearancePacket({palette: 2, accessory: 0}), /Invalid/);
});

test('appearance persists privately and malformed values fall back to the default', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'agent-buddy-appearance-'));
  const previous = process.env.AGENT_COMPANION_APPEARANCE_CONFIG;
  process.env.AGENT_COMPANION_APPEARANCE_CONFIG = join(directory, 'appearance.json');
  try {
    assert.deepEqual(await loadCharacterAppearance(), defaultCharacterAppearance);
    const appearance = {palette: 'insiders' as const, accessory: 'propeller-hat'};
    await saveCharacterAppearance(appearance);
    assert.deepEqual(await loadCharacterAppearance(), appearance);
  } finally {
    if (previous === undefined) delete process.env.AGENT_COMPANION_APPEARANCE_CONFIG;
    else process.env.AGENT_COMPANION_APPEARANCE_CONFIG = previous;
  }
});
