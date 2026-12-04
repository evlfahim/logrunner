/** Friendly error formatting for CLI entry points. */
export function friendlyError(err: unknown): string {
  const e = err as NodeJS.ErrnoException;
  if (e && e.code === 'ENOENT') {
    const target = e.path ?? '(unknown)';
    return `Error: file not found: ${target}`;
  }
  if (e && e.code === 'EISDIR') return `Error: expected a file but found a directory: ${e.path ?? '(unknown)'}`;
  if (e instanceof SyntaxError) return `Error: invalid JSON: ${e.message}`;
  if (e && e.message) return `Error: ${e.message}`;
  return `Error: ${String(err)}`;
}

export function exitWith(err: unknown): never {
  console.error(friendlyError(err));
  process.exit(1);
}
