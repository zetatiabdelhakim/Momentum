// A small stack of snapshots taken before each change. Kept in memory only.
const LIMIT = 20;
const stack = [];

export function pushUndo(entry) {
  stack.push(entry);
  if (stack.length > LIMIT) stack.shift();
}

export const popUndo = () => stack.pop() ?? null;
export const canUndo = () => stack.length > 0;
