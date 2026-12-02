import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import test from 'node:test';
import {
  addCharacterPack,
  characterRequestValue,
  keepInstalledPack,
  listCharacters,
  readCharacterThumbnail,
  readCharacterAccessoryThumbnail,
  removeCharacterPack,
  defaultCharacter,
  loadCharacterPreference,
  packNeedsFirmwareUpdate,
  parseCharacterPackHeader,
  readCharacterPack,
  resolveCharacterPack,
  saveCharacterPreference,
} from '../src/character-pack.js';

function pack(id = 'openclaw', name = 'OpenClaw', size = 512, thumbnail?: Buffer): Buffer {
  const data = Buffer.alloc(size);
  data.writeUInt32LE(size - 64, 140);
  if (thumbnail) {
    thumbnail.copy(data, 300);
    data.writeUInt32LE(300, 148);
    data.writeUInt32LE(thumbnail.length, 152);
  }
  data.write('ACPK', 0, 'ascii');
  data.writeUInt16LE(1, 4);
  data.writeUInt16LE(256, 6);
  data.writeUInt32LE(size, 8);
  data.write(id, 16, 'ascii');
  data.write(name, 32, 'ascii');
  return data;
}

function blobbyPack(): Buffer {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ids = [
    'cowboy-hat', 'top-hat-monocle', 'sailor-hat', 'dark-sailor-hat',
    'baseball-cap', 'party-hat', 'pink-party-hat', 'spinner-hat',
    'propeller-hat', 'construction-hard-hat', 'firefighter-helmet', 'crown',
    'artist-beret', 'bamboo-hat', 'straw-hat', 'white-chef-hat', 'wizard-hat',
  ];
  const headerBytes = 30;
  const tableOffset = headerBytes;
  const recordBytes = 260;
  const tableBytes = ids.length * recordBytes;
  const rigOffset = tableOffset + tableBytes;
  const rigBytes = 13 * 24 * 12;
  const thumbnailOffset = rigOffset + rigBytes;
  const extensionBytes = thumbnailOffset + png.length;
  const dataOffset = 256;
  const data = pack('blobby', 'Blobby', dataOffset + extensionBytes);
  const extension = Buffer.alloc(extensionBytes);
  extension.write('BLEX', 0, 'ascii');
  extension.writeUInt16LE(1, 4);
  extension.writeUInt16LE(ids.length, 6);
  extension.writeUInt16LE(2, 8);
  extension.writeUInt32LE(13 * 24, 10);
  extension.writeUInt32LE(tableOffset, 14);
  extension.writeUInt32LE(tableBytes, 18);
  extension.writeUInt32LE(rigOffset, 22);
  extension.writeUInt32LE(rigBytes, 26);
  for (const [index, id] of ids.entries()) {
    const record = tableOffset + index * recordBytes;
    extension.write(id, record, 'ascii');
    extension.write(`Accessory ${index + 1}`, record + 24, 'ascii');
    extension.writeUInt16LE(96, record + 56);
    extension.writeUInt32LE(thumbnailOffset, record + 60);
    extension.writeUInt32LE(png.length, record + 64);
  }
  png.copy(extension, thumbnailOffset);
  data.writeUInt32LE(dataOffset, 140);
  data.writeUInt32LE(extensionBytes, 144);
  data.write('ACAP', 192, 'ascii');
  data.writeUInt32LE(0, 196);
  data.writeUInt32LE(extensionBytes, 200);
  extension.copy(data, dataOffset);
  return data;
}

test('reads the id and display name from a pack header', () => {
  assert.deepEqual(parseCharacterPackHeader(pack()),
                   {id: 'openclaw', name: 'OpenClaw', thumbnail: null, maxPatchPixels: 0});
  assert.throws(() => parseCharacterPackHeader(Buffer.from('not a pack')), /version 1 character pack/);
  const truncated = pack();
  truncated.writeUInt32LE(1024, 8);
  assert.throws(() => parseCharacterPackHeader(truncated), /size does not match/);
  assert.throws(() => parseCharacterPackHeader(pack('Bad')), /id or name/);
});

test('Blobby exposes both palettes and all accessory thumbnails from its pack', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'agent-buddy-blobby-pack-'));
  const previous = [
    process.env.AGENT_COMPANION_CHARACTERS, process.env.AGENT_COMPANION_USER_CHARACTERS,
  ];
  process.env.AGENT_COMPANION_CHARACTERS = directory;
  process.env.AGENT_COMPANION_USER_CHARACTERS = join(directory, 'added');
  try {
    await writeFile(join(directory, 'blobby.acpk'), blobbyPack());
    const loaded = await readCharacterPack('blobby');
    assert.equal(loaded.appearance?.palettes.length, 2);
    assert.equal(loaded.appearance?.accessories.length, 17);
    const listed = (await listCharacters()).find(entry => entry.id === 'blobby');
    assert.equal(listed?.appearance?.palettes.length, 2);
    assert.equal(listed?.appearance?.accessories.length, 17);
    const image = await readCharacterAccessoryThumbnail('blobby', 'propeller-hat');
    assert.ok(image?.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])));
  } finally {
    const [characters, user] = previous;
    if (characters === undefined) delete process.env.AGENT_COMPANION_CHARACTERS;
    else process.env.AGENT_COMPANION_CHARACTERS = characters;
    if (user === undefined) delete process.env.AGENT_COMPANION_USER_CHARACTERS;
    else process.env.AGENT_COMPANION_USER_CHARACTERS = user;
  }
});

test('large blink patches need firmware that keeps internal RAM free for Wi-Fi', () => {
  const basePatch = (pixels: number) => {
    const data = pack('claude', 'Claude');
    data.writeUInt8(1, 12);
    data.writeUInt32LE(pixels, 68);
    return parseCharacterPackHeader(data);
  };
  const fullFrame = pack();
  fullFrame.writeUInt8(2, 12);
  fullFrame.writeUInt32LE(99_999, 68);
  assert.equal(basePatch(14_100).maxPatchPixels, 14_100);
  assert.equal(parseCharacterPackHeader(fullFrame).maxPatchPixels, 0);
  assert.equal(packNeedsFirmwareUpdate(basePatch(14_100), false), true);
  assert.equal(packNeedsFirmwareUpdate(basePatch(14_100), true), false);
  assert.equal(packNeedsFirmwareUpdate(basePatch(7_452), false), false);
  assert.equal(packNeedsFirmwareUpdate(parseCharacterPackHeader(fullFrame), false), false);
});

test('names select built-in packs and other values are absolute paths', () => {
  assert.equal(resolveCharacterPack('openclaw', '/packs'), join('/packs', 'openclaw.acpk'));
  assert.equal(resolveCharacterPack('/tmp/custom.acpk', '/packs'), '/tmp/custom.acpk');
  assert.throws(() => resolveCharacterPack('custom.acpk', '/packs'), /absolute/);
  assert.equal(resolveCharacterPack('OpenClaw', '/packs'), join('/packs', 'openclaw.acpk'));
  assert.equal(characterRequestValue('copilot', '/work'), 'copilot');
  assert.equal(characterRequestValue('Copilot', '/work'), 'copilot');
  assert.equal(characterRequestValue('Unknown Name', '/work'), 'unknown name');
  assert.equal(characterRequestValue('packs/custom.acpk', '/work'), resolve('/work', 'packs', 'custom.acpk'));
});

test('loads packs from disk with a build hint for missing built-ins', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'agent-companion-pack-'));
  const previous = process.env.AGENT_COMPANION_CHARACTERS;
  const previousUser = process.env.AGENT_COMPANION_USER_CHARACTERS;
  process.env.AGENT_COMPANION_CHARACTERS = directory;
  process.env.AGENT_COMPANION_USER_CHARACTERS = join(directory, 'added');
  try {
    await writeFile(join(directory, 'openclaw.acpk'), pack());
    const loaded = await readCharacterPack('openclaw');
    assert.equal(loaded.name, 'OpenClaw');
    assert.equal(loaded.data.length, 512);
    await assert.rejects(readCharacterPack('copilot'), /Unknown character "copilot". Available: openclaw/);
    assert.equal((await readCharacterPack('OPENCLAW')).id, 'openclaw');
    await assert.rejects(readCharacterPack('Unknown Name'), /Unknown character/);
    await assert.rejects(readCharacterPack(join(directory, 'missing.acpk')), /not found/);
  } finally {
    if (previous === undefined) delete process.env.AGENT_COMPANION_CHARACTERS;
    else process.env.AGENT_COMPANION_CHARACTERS = previous;
    if (previousUser === undefined) delete process.env.AGENT_COMPANION_USER_CHARACTERS;
    else process.env.AGENT_COMPANION_USER_CHARACTERS = previousUser;
  }
});

test('adds, lists, and removes packs uploaded from the settings page', async () => {
  const builtIn = await mkdtemp(join(tmpdir(), 'agent-companion-builtin-'));
  const added = join(builtIn, 'added');
  const previous = [process.env.AGENT_COMPANION_CHARACTERS, process.env.AGENT_COMPANION_USER_CHARACTERS];
  process.env.AGENT_COMPANION_CHARACTERS = builtIn;
  process.env.AGENT_COMPANION_USER_CHARACTERS = added;
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  try {
    await writeFile(join(builtIn, 'copilot.acpk'), pack('copilot', 'Copilot', 512, png));
    await assert.rejects(addCharacterPack(pack('copilot', 'Impostor'), builtIn, added), /built-in/);
    await assert.rejects(addCharacterPack(Buffer.from('nope'), builtIn, added), /version 1/);
    const entry = await addCharacterPack(pack('robot', 'Robot'), builtIn, added);
    assert.deepEqual(entry, {id: 'robot', name: 'Robot', builtIn: false, bytes: 512, thumbnail: false});
    assert.deepEqual((await listCharacters(builtIn, added)).map(item => [item.id, item.builtIn, item.thumbnail]),
      [['copilot', true, true], ['robot', false, false]]);
    assert.equal((await readCharacterPack('robot')).name, 'Robot');
    assert.deepEqual(await readCharacterThumbnail('copilot'), png);
    assert.equal(await readCharacterThumbnail('robot'), null);
    await assert.rejects(removeCharacterPack('copilot', added), /Only characters you added/);
    await removeCharacterPack('robot', added);
    assert.deepEqual((await listCharacters(builtIn, added)).map(item => item.id), ['copilot']);
  } finally {
    const [characters, user] = previous;
    if (characters === undefined) delete process.env.AGENT_COMPANION_CHARACTERS;
    else process.env.AGENT_COMPANION_CHARACTERS = characters;
    if (user === undefined) delete process.env.AGENT_COMPANION_USER_CHARACTERS;
    else process.env.AGENT_COMPANION_USER_CHARACTERS = user;
  }
});

test('keeps packs installed from a path so they can be shown and restored by id', async () => {
  const builtIn = await mkdtemp(join(tmpdir(), 'agent-companion-builtin-'));
  const added = join(builtIn, 'added');
  await writeFile(join(builtIn, 'copilot.acpk'), pack('copilot', 'Copilot'));
  const outside = join(await mkdtemp(join(tmpdir(), 'agent-companion-download-')), 'robot.acpk');
  const robot = pack('robot', 'Robot');
  await writeFile(outside, robot);
  const keep = (value: string, data: Buffer) =>
    keepInstalledPack(value, {...parseCharacterPackHeader(data), data}, builtIn, added);

  assert.equal(await keep(outside, robot), 'robot');
  assert.deepEqual(await readFile(join(added, 'robot.acpk')), robot);
  assert.deepEqual((await listCharacters(builtIn, added)).map(item => [item.id, item.builtIn]),
    [['copilot', true], ['robot', false]]);
  // Installing a newer copy from a path replaces the kept one.
  const newer = pack('robot', 'Robot 2');
  assert.equal(await keep(outside, newer), 'robot');
  assert.equal((await listCharacters(builtIn, added)).find(item => item.id === 'robot')?.name, 'Robot 2');
  // Names stay names, and a path pack that reuses a built-in id is remembered by its path.
  assert.equal(await keep('robot', robot), 'robot');
  const impostor = join(builtIn, 'elsewhere-copilot.acpk');
  assert.equal(await keep(impostor, pack('copilot', 'Impostor')), impostor);
  assert.deepEqual((await listCharacters(builtIn, added)).map(item => item.name), ['Copilot', 'Robot 2']);
});

test('remembers the chosen character privately', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'agent-companion-choice-'));
  const previous = process.env.AGENT_COMPANION_CHARACTER_CONFIG;
  process.env.AGENT_COMPANION_CHARACTER_CONFIG = join(directory, 'character.json');
  try {
    assert.equal(await loadCharacterPreference(), defaultCharacter);
    await saveCharacterPreference('openclaw');
    assert.equal(await loadCharacterPreference(), 'openclaw');
    await writeFile(join(directory, 'character.json'), '{"character":"relative/path"}');
    assert.equal(await loadCharacterPreference(), defaultCharacter);
  } finally {
    if (previous === undefined) delete process.env.AGENT_COMPANION_CHARACTER_CONFIG;
    else process.env.AGENT_COMPANION_CHARACTER_CONFIG = previous;
  }
});
