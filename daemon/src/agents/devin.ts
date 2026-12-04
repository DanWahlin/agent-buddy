import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {applyEdits, modify, parse, printParseErrorCode, type ParseError} from 'jsonc-parser';
import type {HookPayload} from '../protocol.js';
import {claudeAdapter} from './claude.js';
import {hasCommand, isCompanionCli, powershellHookCommand, shellHookCommand, versionOf} from './commands.js';
import {isRecord, readText, writeTextAtomically} from './file-utils.js';
import {hookHealth, parseHookCommand, removeOurHooks, withOurHooks, type FoundHook} from './hook-config.js';
import {canonicalEvent, isTool, normalized} from './normalize.js';
import type {AgentAdapter, AgentContext} from './types.js';

const events = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse',
  'PermissionRequest', 'Stop', 'SessionEnd'];

export const devinAdapter: AgentAdapter = {
  id: 'devin',
  name: 'Devin',
  clients: 'Local Devin CLI',
  hint: status => status === 'missing' ? 'Install hooks and restart Devin CLI. Use /hooks to check them.' : undefined,
  note(ctx) {
    const config = readConfig(ctx);
    if (isRecord(config.read_config_from) && config.read_config_from.claude === false) return undefined;
    const claude = claudeAdapter.hookStatus(ctx);
    if (claude === 'missing' || claude === 'unsupported') return undefined;
    return 'Devin imports Claude hooks by default and may report activity twice. If that happens, set '
      + 'read_config_from.claude to false in Devin’s config and restart Devin. This also disables its other Claude imports.';
  },
  detect(ctx) {
    const configPath = devinConfigPath(ctx);
    return {installed: hasCommand('devin', ctx), version: versionOf('devin', ctx), configPath};
  },
  hookStatus(ctx) {
    const {hooks} = readConfig(ctx);
    const found: FoundHook[] = [];
    for (const [event, groups] of Object.entries(isRecord(hooks) ? hooks : {})) {
      for (const group of Array.isArray(groups) ? groups : []) {
        for (const hook of isRecord(group) && Array.isArray(group.hooks) ? group.hooks : []) {
          const parsed = ownedHook(hook, ctx);
          if (!parsed) continue;
          if (parsed.event !== event || hook.command !== hookCommand(ctx, event)) return 'outdated';
          found.push(parsed);
        }
      }
    }
    return hookHealth(found, events, ctx);
  },
  async install(ctx) {
    const path = devinConfigPath(ctx);
    await updateConfig(path, config => withOurHooks(config, path, events,
      hook => Boolean(ownedHook(hook, ctx)),
      event => ({hooks: [{type: 'command', command: hookCommand(ctx, event), timeout: 2}]})));
  },
  async uninstall(ctx) {
    await updateConfig(devinConfigPath(ctx), config => removeOurHooks(config, hook => Boolean(ownedHook(hook, ctx))),
                       false);
  },
  normalize(nativeEvent, payload, receiptTime) {
    const event = canonicalEvent(nativeEvent, payload);
    const sessionId = payload.session_id ?? payload.sessionId;
    if (typeof sessionId !== 'string' || !sessionId) return [];
    const fields: HookPayload = {sessionId};
    const toolName = payload.tool_name ?? payload.toolName;
    if (typeof toolName === 'string') fields.toolName = toolName;
    if (event === 'notification' || (event === 'preToolUse' && isTool(fields, 'ask_user_question', 'exit_plan_mode'))) {
      return normalized('devin', 'notification', {
        ...fields,
        notification_type: 'permission_prompt',
        ...(fields.toolName ? {waitingOn: [fields.toolName]} : {}),
      }, receiptTime);
    }
    if (event === 'userPromptSubmitted') fields.countPromptAsWork = true;
    return normalized('devin', event, fields, receiptTime);
  },
};

export function devinConfigPath(ctx: AgentContext): string {
  const directory = ctx.platform === 'win32'
    ? ctx.env.APPDATA || join(ctx.home, 'AppData', 'Roaming')
    : join(ctx.home, '.config');
  return join(directory, 'devin', 'config.json');
}

function readConfig(ctx: AgentContext): Record<string, unknown> {
  try {
    return parseConfig(readFileSync(devinConfigPath(ctx), 'utf8'), devinConfigPath(ctx));
  } catch {
    return {};
  }
}

function parseConfig(text: string, path: string): Record<string, unknown> {
  if (!text.trim()) return {};
  const errors: ParseError[] = [];
  const config: unknown = parse(text, errors, {allowTrailingComma: true});
  if (errors.length) {
    throw new Error(`Couldn't parse ${path}, so it was left unchanged: ${printParseErrorCode(errors[0]!.error)}`);
  }
  if (!isRecord(config)) throw new Error(`${path} doesn't contain a JSON object, so it was left unchanged.`);
  return config;
}

async function updateConfig(path: string, update: (config: Record<string, unknown>) => Record<string, unknown>,
                            create = true): Promise<void> {
  const text = await readText(path);
  if (text === null && !create) return;
  const config = parseConfig(text ?? '', path);
  const before = JSON.stringify(config.hooks);
  const next = update(config);
  if (JSON.stringify(next.hooks) === before) return;
  const source = text?.trim() ? text : '{}\n';
  const edits = modify(source, ['hooks'], next.hooks,
                       {formattingOptions: {insertSpaces: true, tabSize: 2, eol: source.includes('\r\n') ? '\r\n' : '\n'}});
  await writeTextAtomically(path, applyEdits(source, edits));
}

function hookCommand(ctx: AgentContext, event: string): string {
  return ctx.platform === 'win32' ? powershellHookCommand(ctx, 'devin', event) : shellHookCommand(ctx, 'devin', event);
}

function ownedHook(hook: unknown, ctx: AgentContext): FoundHook | undefined {
  if (!isRecord(hook) || hook.type !== 'command' || typeof hook.command !== 'string') return undefined;
  const parsed = parseHookCommand(hook.command, 'devin');
  return parsed && isCompanionCli(parsed.cli, ctx) ? parsed : undefined;
}
