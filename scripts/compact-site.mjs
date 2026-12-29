#!/usr/bin/env node

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WHITESPACE_SENSITIVE_MARKUP = /<(?:pre|textarea)\b/i;
const SCRIPT_OR_STYLE = /(<(script|style)\b[^>]*>[\s\S]*?<\/\2>)/gi;

export function compactJson(source) {
  return JSON.stringify(JSON.parse(source));
}

export function compactHtml(source) {
  if (WHITESPACE_SENSITIVE_MARKUP.test(source)) return source;
  return source
    .split(SCRIPT_OR_STYLE)
    .filter((_, index) => index % 3 !== 2)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(/\s*\n\s*/g, '\n')))
    .join('');
}

function compactFile(path, compact) {
  const source = readFileSync(path, 'utf8');
  const compacted = compact(source);
  if (compacted !== source) writeFileSync(path, compacted);
  return Buffer.byteLength(source) - Buffer.byteLength(compacted);
}

export function compactSite(outputDirectory) {
  let savedBytes = 0;
  let totalBytes = 0;
  for (const entry of readdirSync(outputDirectory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    if (entry.name.endsWith('.json')) savedBytes += compactFile(path, compactJson);
    if (entry.name.endsWith('.html')) savedBytes += compactFile(path, compactHtml);
    totalBytes += statSync(path).size;
  }
  return { savedBytes, totalBytes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { savedBytes, totalBytes } = compactSite(resolve(process.argv[2] || '_site'));
  const megabytes = (bytes) => (bytes / 1e6).toFixed(1);
  console.error(`  compact: ${megabytes(totalBytes)} MB, saved ${megabytes(savedBytes)} MB`);
}
