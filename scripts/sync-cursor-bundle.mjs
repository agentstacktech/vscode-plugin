#!/usr/bin/env node
/** Copy cursor-plugin subset into vscode-plugin/bundled/ for Cursor bridge. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.resolve(ROOT, '../cursor-plugin');
const DEST = path.join(ROOT, 'bundled', 'cursor-plugin');

const SKIP_DIR = new Set(['node_modules', '.git']);

function shouldCopy(relPath) {
  const parts = relPath.split(/[/\\]/);
  return !parts.some((p) => SKIP_DIR.has(p));
}

function rmDestWithRetry(dest, attempts = 5) {
  if (!fs.existsSync(dest)) return;
  for (let i = 0; i < attempts; i += 1) {
    try {
      fs.rmSync(dest, { recursive: true, force: true, maxRetries: 3, retryDelay: 80 });
      return;
    } catch (err) {
      if (i === attempts - 1) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150 * (i + 1));
    }
  }
}

function cpWithRetry(src, dest, attempts = 5) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      fs.cpSync(src, dest, {
        recursive: true,
        force: true,
        errorOnExist: false,
        filter: (source) => {
          const rel = path.relative(src, source);
          if (!rel || rel === '.') return true;
          return shouldCopy(rel);
        },
      });
      return;
    } catch (err) {
      const retryable =
        err &&
        (err.code === 'EBUSY' ||
          err.code === 'EPERM' ||
          err.code === 'UNKNOWN' ||
          err.code === 'EACCES');
      if (!retryable || i === attempts - 1) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200 * (i + 1));
      try {
        rmDestWithRetry(dest, 2);
      } catch {
        /* best effort */
      }
    }
  }
}

if (!fs.existsSync(SRC)) {
  console.error('cursor-plugin source missing');
  process.exit(1);
}

rmDestWithRetry(DEST);
cpWithRetry(SRC, DEST);
console.log('OK bundled cursor-plugin → vscode-plugin/bundled/');
