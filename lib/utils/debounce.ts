/**
 * Joins messages sent in quick succession, so "hi" + "how are you" gets one reply.
 *
 * add() resolves only after the reply has been handled. On a serverless host the caller
 * must keep the function alive until then, or the timer is frozen and the reply is lost.
 */
export function createDebouncer<Meta>(delayMs: number, handle: (texts: string[], meta: Meta) => Promise<void>) {
  const waiting = new Map<string, { texts: string[]; meta: Meta; timer: NodeJS.Timeout; done: Promise<void>; run: () => void }>();
  const busy = new Map<string, Promise<void>>();   // the turn in progress for each person
  const seen = new Set<string>();                  // Meta resends a message when a reply is slow

  return function add(key: string, text: string, meta: Meta, messageId?: string): Promise<void> {
    if (messageId) {
      if (seen.has(messageId)) return Promise.resolve();
      seen.add(messageId);
      if (seen.size > 1000) seen.delete(seen.values().next().value as string);
    }

    const open = waiting.get(key);
    if (open) {
      clearTimeout(open.timer);
      open.texts.push(text);
      open.timer = setTimeout(open.run, delayMs);
      return open.done;
    }

    let finish!: (turn: Promise<void>) => void;
    const done = new Promise<void>((resolve) => { finish = resolve; });
    const run = () => {
      const entry = waiting.get(key)!;
      waiting.delete(key);
      // One turn at a time per person, so replies can't overtake each other.
      const turn = (busy.get(key) ?? Promise.resolve()).then(() => handle(entry.texts, entry.meta)).catch(() => {});
      busy.set(key, turn);
      turn.then(() => { if (busy.get(key) === turn) busy.delete(key); });
      finish(turn);
    };
    waiting.set(key, { texts: [text], meta, timer: setTimeout(run, delayMs), done, run });
    return done;
  };
}
