#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { replayFile, formatSummary, type ReplayOptions } from '../dry-run/replay';
import type { Rule } from '../engine';

function usage(): never {
  console.error('Usage: dry-run <logfile.jsonl> [--rules rules.json] [--nodes a,b,c] [--doors id:node,...]');
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length) usage();
  const file = args[0];
  let rules: Rule[] = [];
  let nodes: string[] | undefined;
  let doors: { id: string; nodeId: string }[] | undefined;

  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--rules') {
      const raw = await readFile(args[++i], 'utf8');
      rules = JSON.parse(raw) as Rule[];
    } else if (args[i] === '--nodes') {
      nodes = args[++i].split(',').map(s => s.trim()).filter(Boolean);
    } else if (args[i] === '--doors') {
      doors = args[++i].split(',').map(s => {
        const [id, nodeId] = s.split(':');
        return { id: id.trim(), nodeId: (nodeId ?? 'start').trim() };
      }).filter(d => d.id);
    } else usage();
  }

  const opts: ReplayOptions = { rules, nodes, doors };
  const result = await replayFile(file, opts);
  console.log(formatSummary(result));
}

main().catch(err => { console.error(err); process.exit(1); });
