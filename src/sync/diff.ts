/** Notes that changed between the local manifest and a remote tree (SPEC §6.3). */
export interface DiffResult {
  added: string[];
  modified: string[];
  removed: string[];
  unchanged: number;
  /** True when added + modified exceeds the limit: a full sync is cheaper. */
  needsFull: boolean;
}

/** How many added or modified notes an incremental sync handles before a full sync is used. */
export const INCREMENTAL_LIMIT = 40;

/**
 * Compares local blob SHAs with a remote tree, looking only at paths that pass the include
 * and exclude rules. Local notes that are no longer in the (filtered) tree are `removed`.
 */
export function diffTrees(
  local: ReadonlyMap<string, string>,
  remote: readonly { path: string; sha: string }[],
  include: readonly RegExp[],
  exclude: readonly RegExp[],
  limit: number = INCREMENTAL_LIMIT,
): DiffResult {
  const wanted = new Map<string, string>();
  for (const e of remote) {
    if (include.some((re) => re.test(e.path)) && !exclude.some((re) => re.test(e.path))) {
      wanted.set(e.path, e.sha);
    }
  }
  const added: string[] = [];
  const modified: string[] = [];
  let unchanged = 0;
  for (const [path, sha] of wanted) {
    const mine = local.get(path);
    if (mine === undefined) added.push(path);
    else if (mine !== sha) modified.push(path);
    else unchanged++;
  }
  const removed = [...local.keys()].filter((p) => !wanted.has(p));
  added.sort();
  modified.sort();
  removed.sort();
  return { added, modified, removed, unchanged, needsFull: added.length + modified.length > limit };
}
