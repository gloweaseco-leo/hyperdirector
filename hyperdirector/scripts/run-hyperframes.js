#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const baseline = require('../runtime-baseline.json');

function versionAtLeast(actual, minimum) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(actual);
  const n = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(minimum);
  if (!m || !n) return false;
  for (let i = 1; i <= 3; i++) {
    if (+m[i] !== +n[i]) return +m[i] > +n[i];
  }
  return true;
}
function inside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
}
function resolveEntry({ env = process.env, cwd = process.cwd(), home = os.homedir() } = {}) {
  const prefix = env.HYPERDIRECTOR_RUNTIME_DIR || path.join(home, '.hyperdirector', 'runtime');
  if (!path.isAbsolute(prefix)) throw new Error('HYPERDIRECTOR_RUNTIME_DIR must be an absolute, trusted tool directory');
  const packageDir = path.join(prefix, 'node_modules', baseline.hyperframes.package);
  const root = fs.realpathSync(cwd);
  const realPackage = fs.realpathSync(packageDir);
  if (inside(root, realPackage)) throw new Error('Runtime must be installed outside the video project');
  const manifest = JSON.parse(fs.readFileSync(path.join(realPackage, 'package.json'), 'utf8'));
  if (manifest.name !== baseline.hyperframes.package || manifest.version !== baseline.hyperframes.version) {
    throw new Error('Runtime package/version mismatch; expected ' + baseline.hyperframes.package + '@' + baseline.hyperframes.version);
  }
  const entry = fs.realpathSync(path.join(realPackage, 'bin', 'hyperframes.mjs'));
  if (!inside(realPackage, entry) || !fs.statSync(entry).isFile()) throw new Error('Invalid CLI entry');
  return entry;
}
function doctorOK(report) {
  return report?.ok === true && Array.isArray(report.checks) &&
    ['FFmpeg', 'FFprobe', 'Chrome'].every(name =>
      report.checks.filter(check => check?.name === name).length === 1 &&
      report.checks.some(check => check?.name === name && check.ok === true));
}
function checkOK(report) {
  return report?.ok === true && report.browserSkipped === false;
}
function parseReport(stdout, predicate, label) {
  let report;
  try { report = JSON.parse(stdout); }
  catch { throw new Error(label + ' returned invalid JSON; cannot verify success'); }
  if (!predicate(report)) throw new Error(label + ' did not pass its required checks');
  return report;
}
function commandArgs(command, args) {
  if (command === 'doctor' && args.length === 0) return ['doctor', '--json'];
  if (command === 'lint' && args.length === 0) return ['lint', '--json'];
  if (command === 'check' && args.length === 0) return ['check', '--json'];
  if (command === 'snapshot' && args.length === 0) return ['snapshot', '--review'];
  if (command === 'timeline' && args.length === 0) return ['timeline', '--json'];
  if (command === 'render' && args.length === 1 && ['draft', 'final'].includes(args[0])) {
    return ['render', '--quality', args[0] === 'draft' ? 'draft' : 'delivery', '-o', args[0] + '.mp4'];
  }
  throw new Error('Usage: node run-hyperframes.js doctor|lint|check|snapshot|timeline|render draft|render final (run from video project)');
}
function cliEnv(env = process.env) {
  const result = Object.fromEntries(Object.entries(env).filter(([name]) =>
    !/^npm_config_/i.test(name) && !['NODE_OPTIONS', 'NODE_PATH', 'HYPERFRAMES_PLUGIN_CWD'].includes(name.toUpperCase())));
  return { ...result, HYPERFRAMES_SKIP_SKILLS: '1', HYPERFRAMES_NO_UPDATE_CHECK: '1',
    HYPERFRAMES_SKILL_PKG_VERSION: baseline.hyperframes.version };
}
function invoke(entry, args, cwd, { capture = false, timeout = 300000 } = {}) {
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd, env: cliEnv(), encoding: 'utf8', windowsHide: true, shell: false,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    maxBuffer: 32 * 1024 * 1024, timeout
  });
  if (capture) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('HyperFrames ' + args[0] + ' failed (exit ' + result.status + ')');
  return result.stdout;
}
function main(argv = process.argv.slice(2)) {
  const [command, ...args] = argv;
  const cliArgs = commandArgs(command, args);
  if (!versionAtLeast(process.versions.node, baseline.node_minimum)) {
    throw new Error('Node ' + baseline.node_minimum + '+ required; actual ' + process.versions.node);
  }
  const cwd = process.cwd();
  const entry = resolveEntry({ cwd });
  const managed = require('./managed-build.js');
  const build = command !== 'doctor' && managed.isManaged(cwd) ? managed.snapshotBuild(cwd) : null;
  // No npx/npm or installation here. The operator explicitly provisions a trusted runtime.
  if (command === 'doctor') {
    parseReport(invoke(entry, cliArgs, cwd, { capture: true, timeout: 90000 }), doctorOK, 'doctor');
    return;
  }
  if (command === 'check') {
    parseReport(invoke(entry, cliArgs, cwd, { capture: true }), checkOK, 'check');
    return;
  }
  if (command === 'render') {
    const output = path.join(cwd, args[0] + '.mp4');
    if (fs.lstatSync(output, { throwIfNoEntry: false })) throw new Error('Output already exists; archive it before rendering');
    if (build && fs.lstatSync(path.join(cwd,managed.proofName(args[0])),{throwIfNoEntry:false})) throw new Error('Render proof already exists; use a fresh build');
    const check = parseReport(invoke(entry, ['check', '--json'], cwd, { capture: true }), checkOK, 'pre-render check');
    if (build && managed.snapshotBuild(cwd).build_sha256 !== build.build_sha256) throw new Error('Build changed during browser check');
    invoke(entry, cliArgs, cwd, { timeout: 1200000 });
    const stat = fs.lstatSync(output, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size === 0) throw new Error('Render exited without a nonempty regular output file');
    if (build) managed.recordRender(fs.realpathSync(cwd),args[0],build,check);
    console.log('RENDER_FILE_PRESENT: ' + output + ' (decoded-media and creative QA still required)');
    return;
  }
  invoke(entry, cliArgs, cwd);
}
if (require.main === module) {
  try { main(); } catch (error) { console.error('BLOCKED: ' + error.message); process.exitCode = 1; }
}
module.exports = { versionAtLeast, resolveEntry, doctorOK, checkOK, parseReport, commandArgs, cliEnv, main };
