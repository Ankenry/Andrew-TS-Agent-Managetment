import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

export const defaultOrcaShim = path.join(os.homedir(), '.config/orca/linux-orca-cli-shim/orca');
const require = createRequire(import.meta.url);
const failure = code => Object.assign(new Error(code), {code});
const inside = (root, file) => file.startsWith(root + path.sep);

async function identity(file, root, directory = false) {
  const real = await fs.realpath(file);
  if (root && !inside(root, real)) throw failure('ORCA_RUNTIME_PATH_ESCAPE');
  const stat = await fs.stat(real, {bigint: true});
  if (directory ? !stat.isDirectory() : !stat.isFile()) throw failure('ORCA_RUNTIME_FILE_TYPE');
  return {real, uid:Number(stat.uid), mode:Number(stat.mode), expectedStamp:[stat.dev,stat.ino,stat.size,stat.mtimeNs/1000000000n,stat.ctimeNs/1000000000n].join(':'), stamp: [real, stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':')};
}

export async function readOrcaInstallation(shim = defaultOrcaShim, {forExec=false} = {}) {
  const shimFile = await identity(shim);
  const text = await fs.readFile(shimFile.real, 'utf8');
  const launcherPath = /^launcher='([^']+)'/m.exec(text)?.[1];
  const rootPath = /^runtime_root='([^']+)'/m.exec(text)?.[1];
  if (!launcherPath || !rootPath || !path.isAbsolute(launcherPath) || !path.isAbsolute(rootPath)) {
    throw failure('ORCA_RUNTIME_SHIM_INVALID');
  }
  const root = await identity(rootPath, null, true);
  const launcher = await identity(launcherPath, root.real);
  const cli = forExec?null:await identity(path.resolve(path.dirname(launcher.real), '../app.asar.unpacked/out/cli'), root.real, true);
  const expectedRoot=/^expected_runtime_identity='([^']+)'/m.exec(text)?.[1];
  const expectedLauncher=/^expected_launcher_identity='([^']+)'/m.exec(text)?.[1];
  if ((expectedRoot && expectedRoot!==root.expectedStamp)||(expectedLauncher && expectedLauncher!==launcher.expectedStamp)) throw failure('ORCA_SHIM_IDENTITY_MISMATCH');
  if(forExec && (!expectedRoot||!expectedLauncher||shimFile.uid!==process.getuid()||(shimFile.mode&0o022)!==0||(shimFile.mode&0o111)===0||(launcher.mode&0o111)===0)) throw failure('ORCA_SHIM_UNVERIFIED');
  const key=createHash('sha256').update(JSON.stringify({text,stamps:[shimFile,root,launcher,...(cli?[cli]:[])].map(x=>x.stamp)})).digest('hex');
  return {key,shimFile,root,launcher,cli,text};
}
async function describe(shim) {
  const {shimFile,root,launcher,cli,text}=await readOrcaInstallation(shim);
  const legacy = path.join(cli.real, 'runtime-client.js');
  // Only absence of the entry selects the new layout. A broken symlink,
  // missing transitive dependency, or invalid export must never fall through.
  let layout = 'legacy';
  try { await fs.lstat(legacy); }
  catch (error) { if (error.code !== 'ENOENT') throw error; layout = 'split'; }
  const client = await identity(layout === 'legacy' ? legacy : path.join(cli.real, 'runtime/client.js'), cli.real);
  let metadata=client;
  if(layout!=='legacy'){const flat=path.join(cli.real,'runtime/metadata.js');let missing=false;try{await fs.lstat(flat);}catch(e){if(e.code!=='ENOENT')throw e;missing=true;}metadata=await identity(missing?path.join(cli.real,'runtime/profile/metadata.js'):flat,cli.real);if(missing)layout='split-profile';}
  const version = await identity(path.join(cli.real, 'cli-version.js'), cli.real);
  const key = createHash('sha256').update(JSON.stringify({
    text, layout, stamps: [shimFile, root, launcher, cli, client, metadata, version].map(x => x.stamp)
  })).digest('hex');
  return {key, layout, cliDir: cli.real, client, metadata, version};
}

// Compatibility boundary for the shipped Orca package, not a public stable SDK.
// Each resolver serializes discovery; each read rechecks the current shim/files.
export function createOrcaRuntimeResolver({shim = defaultOrcaShim} = {}) {
  let cache, inFlight;
  async function load() {
    const before = await describe(shim);
    if (cache?.identity === before.key) return cache;
    // CJS also caches modules by path. A same-path replacement must not reuse
    // old exports/dependencies. This affects only this Andrew Brain process.
    for (const file of Object.keys(require.cache)) {
      if (inside(before.cliDir, file) || (cache && inside(cache.cliDir, file))) delete require.cache[file];
    }
    const {RuntimeClient} = require(before.client.real);
    const {getDefaultUserDataPath} = require(before.metadata.real);
    const {readOrcaCliVersion} = require(before.version.real);
    if (typeof RuntimeClient !== 'function' || typeof RuntimeClient.prototype?.call !== 'function' ||
        typeof RuntimeClient.prototype?.getCliStatus !== 'function' || typeof getDefaultUserDataPath !== 'function' ||
        typeof readOrcaCliVersion !== 'function') throw failure('ORCA_RUNTIME_EXPORTS_INVALID');
    const after = await describe(shim);
    if (before.key !== after.key) throw failure('ORCA_RUNTIME_CHANGED');
    cache = Object.freeze({identity: before.key, layout: before.layout, cliDir: before.cliDir,
      RuntimeClient, getDefaultUserDataPath, readOrcaCliVersion});
    return cache;
  }
  return function resolveRuntime() {
    if (!inFlight) inFlight = load().finally(() => { inFlight = null; });
    return inFlight;
  };
}
