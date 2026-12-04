#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { auditFile, writeAuditFile, formatAuditSummary } from '../audit/audit';
import type { Rule } from '../engine';

function usage(): never {
  console.error('Usage: audit <logfile.jsonl> [--rules rules.json] [--nodes a,b,c] [--doors id:node,...] [--out audit.jsonl]');
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length) usage();
  const file = args[0];
  let rules: Rule[] = [];
  let nodes: string[] | undefined;
  let doors: { id: string; nodeId: string }[] | undefined;
  let out: string | undefined;

  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--rules') {
      rules = JSON.parse(await readFile(args[++i], 'utf8')) as Rule[];
    } else if (args[i] === '--nodes') {
      nodes = args[++i].split(',').map(s => s.trim()).filter(Boolean);
    } else if (args[i] === '--doors') {
      doors = args[++i].split(',').map(s => {
        const [id, nodeId] = s.split(':');
        return { id: id.trim(), nodeId: (nodeId ?? 'start').trim() };
      }).filter(d => d.id);
    } else if (args[i] === '--out') {
      out = args[++i];
    } else usage();
  }
  if (!nodes || !nodes.length) usage();

  const { entries, summary } = await auditFile(file, { rules, nodes, doors });
  if (out) await writeAuditFile(out, entries);
  console.log(formatAuditSummary(summary));
  if (out) console.log(`\naudit written to ${out}`);
}

main().catch(err => { console.error(err); process.exit(1); });
