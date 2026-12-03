import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {characterAppearancePath} from './paths.js';
import type {CharacterPackAppearance} from './character-pack.js';

export const characterAppearanceProtocol = 13;
export const noCharacterAccessory = 255;

export interface CharacterAppearance {
  palette: 'stable' | 'insiders';
  accessory: string | null;
}

export interface DeviceCharacterAppearance {
  palette: number;
  accessory: number;
}

export const defaultCharacterAppearance: CharacterAppearance = {
  palette: 'stable',
  accessory: null,
};

export function isCharacterAppearance(value: unknown): value is CharacterAppearance {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<CharacterAppearance>;
  return (candidate.palette === 'stable' || candidate.palette === 'insiders')
    && (candidate.accessory === null
      || typeof candidate.accessory === 'string'
        && /^[a-z0-9][a-z0-9-]{0,23}$/.test(candidate.accessory));
}

export function supportedCharacterAppearance(
    value: CharacterAppearance, pack: CharacterPackAppearance | undefined): boolean {
  return Boolean(pack && pack.palettes.some(palette => palette.id === value.palette)
    && (value.accessory === null
      || pack.accessories.some(accessory => accessory.id === value.accessory)));
}

export function deviceCharacterAppearance(
    value: CharacterAppearance, pack: CharacterPackAppearance | undefined): DeviceCharacterAppearance {
  if (!pack || !supportedCharacterAppearance(value, pack))
    throw new Error('That appearance is not available for Blobby.');
  const palette = pack.palettes.findIndex(item => item.id === value.palette);
  const accessory = value.accessory === null
    ? noCharacterAccessory
    : pack.accessories.findIndex(item => item.id === value.accessory);
  return {palette, accessory};
}

export function appearanceFromDevice(
    value: DeviceCharacterAppearance, pack: CharacterPackAppearance | undefined):
    CharacterAppearance | null {
  if (!pack || !pack.palettes[value.palette]) return null;
  if (value.accessory !== noCharacterAccessory && !pack.accessories[value.accessory]) return null;
  return {
    palette: pack.palettes[value.palette]!.id,
    accessory: value.accessory === noCharacterAccessory
      ? null : pack.accessories[value.accessory]!.id,
  };
}

export function characterAppearancePacket(value: DeviceCharacterAppearance): string {
  if (!Number.isInteger(value.palette) || value.palette < 0 || value.palette > 1
      || !Number.isInteger(value.accessory)
      || (value.accessory !== noCharacterAccessory && (value.accessory < 0 || value.accessory > 16)))
    throw new Error('Invalid character appearance.');
  return `~${value.palette},${value.accessory}\n`;
}

export function parseCharacterAppearanceLine(line: string): DeviceCharacterAppearance {
  const match = /^CHARACTER_APPEARANCE palette=(\d+) accessory=(\d+)$/.exec(line);
  if (!match) throw new Error('The device sent an invalid character appearance response.');
  return {
    palette: Number(match[1]),
    accessory: Number(match[2]),
  };
}

export async function loadCharacterAppearance(): Promise<CharacterAppearance> {
  try {
    const value = JSON.parse(await readFile(characterAppearancePath(), 'utf8')) as unknown;
    return isCharacterAppearance(value) ? value : defaultCharacterAppearance;
  } catch {
    return defaultCharacterAppearance;
  }
}

export async function saveCharacterAppearance(value: CharacterAppearance): Promise<void> {
  if (!isCharacterAppearance(value)) throw new Error('Invalid character appearance.');
  const path = characterAppearancePath();
  await mkdir(dirname(path), {recursive: true, mode: 0o700});
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {mode: 0o600});
  await rename(temporary, path);
}
