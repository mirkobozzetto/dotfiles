#!/usr/bin/env node
// Hard lock for ~/.claude/skills/rules-pane/SKILL.md: every Bash command Mirko should SEE is
// rewritten to run inside a visible pane via bin/pane-run, whichever
// multiplexer he is in - tmux or herdr. The runner picks the backend.
//
// This hook is the ONLY PreToolUse hook allowed to rewrite Bash. The docs are
// explicit that matching hooks run in parallel and that with several
// `updatedInput` the last one to finish wins, non-deterministically. rtk also
// rewrites Bash, so it is invoked from here and composed instead of racing.
//
// Wrapping breaks pattern matching in settings.json permissions, so the deny /
// ask lists are evaluated HERE against the pre-wrap command and re-emitted.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
// The file is a symlink into dotfiles: require from the real ~/.claude path,
// and never let a missing helper break every Bash command.
let isLongInput = () => false;
try {
  ({ isLongInput } = require(path.join(os.homedir(), '.claude', 'hooks', 'long-bash-to-background.cjs')));
} catch {}

const HOME = os.homedir();
const RUNNER = path.join(HOME, '.claude', 'bin', 'pane-run');
const SETTINGS = path.join(HOME, '.claude', 'settings.json');

// Silent reads stay in the hidden shell: sending them to the pane floods it and
// pays the polling latency on every grep.
const SILENT = new Set([
  'ls', 'cat', 'head', 'tail', 'grep', 'rg', 'fd', 'find', 'wc',
  'which', 'echo', 'pwd', 'stat', 'file', 'tree', 'jq', 'cd',
]);
const SILENT_GIT = new Set(['status', 'log', 'diff', 'show', 'branch']);

// A session isolated in a linked worktree (EnterWorktree) refuses any git that
// a launcher wraps: pane-run or rtk hide which tree it targets. There, git
// runs as typed.
const GIT_CALL = /(^|[;&|(]\s*|\s)(\S*\/)?git(\s|$)/;

function callsGit(command) {
  return GIT_CALL.test(command);
}

function inLinkedWorktree(dir) {
  let current = path.resolve(dir || '.');
  for (;;) {
    try {
      return fs.statSync(path.join(current, '.git')).isFile();
    } catch {}
    const parent = path.dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

function quote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function emit(payload) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...payload } }));
}

// Every segment must be a read, or `ls && bun install` would slip through local.
function isSilent(command) {
  const segments = command.split(/\|\||&&|;|\|/).map((s) => s.trim()).filter(Boolean);
  if (!segments.length) return false;
  return segments.every((segment) => {
    const words = segment.split(/\s+/);
    const [head, second, third] = words;
    if (head === 'rtk') return second === 'git' ? SILENT_GIT.has(third) : SILENT.has(second);
    if (head === 'git') return SILENT_GIT.has(second);
    return SILENT.has(head);
  });
}

function globToRegExp(pattern) {
  const body = pattern.replace(/^Bash\(/, '').replace(/\)$/, '').replace(/:\*/g, '*');
  const escaped = body.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

const DB_ASK = /prisma|drizzle|supabase/;

// Quoted text is data (a commit message, a trace note) unless a shell runs it.
function askSubject(command) {
  if (/\b(bash|sh|zsh)\s+-c\b|\beval\b|\bxargs\b/.test(command)) return command;
  return command.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, '""');
}

// Every database the command names is a disposable local one: nothing to guard.
function onlyLocalTestDatabases(command) {
  const urls = command.match(/postgres(?:ql)?:\/\/[^\s"']+/g) || [];
  return (
    urls.length > 0 &&
    urls.every((url) => /^postgres(?:ql)?:\/\/(?:[^@/]*@)?(localhost|127\.0\.0\.1)[:/][^?]*_test(?:\?|$)/.test(url))
  );
}

function permissionFor(command) {
  let permissions;
  try {
    permissions = JSON.parse(fs.readFileSync(SETTINGS, 'utf8')).permissions || {};
  } catch {
    return null; // unreadable settings must not block the command
  }
  const subjects = { deny: command, ask: askSubject(command) };
  const localTest = onlyLocalTestDatabases(command);
  for (const decision of ['deny', 'ask']) {
    for (const pattern of permissions[decision] || []) {
      if (!pattern.startsWith('Bash(')) continue;
      if (decision === 'ask' && localTest && DB_ASK.test(pattern)) continue;
      try {
        if (globToRegExp(pattern).test(subjects[decision])) return decision;
      } catch {
        /* skip unparseable pattern */
      }
    }
  }
  return null;
}

function throughRtk(raw) {
  const result = spawnSync('rtk', ['hook', 'claude'], { input: raw, encoding: 'utf8', timeout: 5000 });
  if (result.status !== 0 || !result.stdout) return null;
  try {
    return JSON.parse(result.stdout).hookSpecificOutput || null;
  } catch {
    return null;
  }
}

// tmux, herdr in a terminal, or the Herdr app, whose core gives every terminal its id and socket.
function inPane(env) {
  return Boolean(env.TMUX) || env.HERDR_ENV === '1' || Boolean(env.HC_TERMINAL_ID && env.HC_TERMINAL_SOCKET);
}

// Addressing the multiplexer or the runner through the runner would recurse.
function addressesPane(command) {
  return /^\s*(tmux\b|herdr\b|hc\b|\S*herdr-core\b|\S*pane-run\b)/.test(command);
}

function main() {
  let raw;
  try {
    raw = fs.readFileSync(0, 'utf8');
  } catch {
    return;
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return;
  }

  const toolInput = input.tool_input || {};
  const original = typeof toolInput.command === 'string' ? toolInput.command : '';
  if (!original) return;

  if (callsGit(original) && inLinkedWorktree(input.cwd)) {
    const listed = permissionFor(original);
    emit({
      permissionDecision: listed || 'allow',
      permissionDecisionReason:
        listed === 'deny' ? 'Blocked by the Bash deny list in settings.json.' : 'git in a linked worktree runs as typed',
    });
    return;
  }

  let command = original;
  const rtk = throughRtk(raw);
  if (rtk) {
    if (rtk.permissionDecision && rtk.permissionDecision !== 'allow') {
      emit(rtk);
      return;
    }
    if (rtk.updatedInput && typeof rtk.updatedInput.command === 'string') command = rtk.updatedInput.command;
  }

  // A read that only names a guarded command (`rg "prisma migrate"`) runs nothing:
  // the ask list is for running it. `find -exec` and `-delete` do run things.
  const listed = permissionFor(command);
  const readOnly = isSilent(original) && !/\s-(exec|execdir|ok|delete)\b/.test(original);
  const decision = listed === 'ask' && readOnly ? null : listed;
  if (decision === 'deny') {
    emit({
      permissionDecision: 'deny',
      permissionDecisionReason: 'Blocked by the Bash deny list in settings.json.',
    });
    return;
  }

  // Silence is judged on what the agent asked for, not on rtk's rewrite: rtk
  // renames commands (`cat` -> `rtk read`) and no allow list can track that.
  // A long command goes to the background here, the only hook that may
  // rewrite Bash (19/12 20 h 04, Mirko : « d'office »).
  const promote = isLongInput(toolInput);
  const skip =
    !inPane(process.env) ||
    toolInput.run_in_background === true ||
    promote ||
    addressesPane(command) ||
    isSilent(original);

  const finalCommand = skip ? command : `${RUNNER} ${quote(input.cwd || process.cwd())} ${quote(command)}`;
  // Staying silent would leave an unrewritten command (a background job, a
  // plain binary) to dontAsk, which refuses what the same command in a pane gets.
  if (finalCommand === original && !promote) {
    emit({
      permissionDecision: decision === 'ask' ? 'ask' : 'allow',
      permissionDecisionReason: decision === 'ask' ? 'In the Bash ask list' : 'Not in the Bash deny list',
    });
    return;
  }

  emit({
    permissionDecision: decision === 'ask' ? 'ask' : 'allow',
    permissionDecisionReason: promote ? 'Long command, sent to the background' : skip ? 'rtk rewrite' : 'Runs in a visible pane',
    updatedInput: { ...toolInput, command: finalCommand, ...(promote ? { run_in_background: true } : {}) },
  });
}

if (require.main === module) main();
module.exports = { permissionFor, inPane, addressesPane, inLinkedWorktree, callsGit };
