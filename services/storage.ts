import { migrate, prune, schema, type State } from "../core/model";
export async function read() {
  return migrate((await chrome.storage.local.get("state")).state);
}
let tail = Promise.resolve();
export function transaction<T>(fn: (state: State) => T) {
  const job = tail.then(async () => {
    const raw = await chrome.storage.local.get("state");
    const state = migrate(raw.state);
    const old = JSON.stringify(state);
    const result = fn(state);
    prune(state);
    if (
      old !== JSON.stringify(state) ||
      (raw.state as { version?: number } | undefined)?.version !== state.version
    )
      await chrome.storage.local.set({ state: schema.parse(state) });
    return result;
  });
  tail = job.then(
    () => {},
    () => {},
  );
  return job;
}
