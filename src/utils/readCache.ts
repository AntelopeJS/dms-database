import { TIMED_OUT, withDeadline } from "./deadline";

interface KeptAnswer<T> {
  value: T;
  expiresAt: number;
}

interface RunningRead<T> {
  answer: Promise<T>;
  startedAt: number;
}

/**
 * Answers kept for a while by key, where requests that ask for one at the same
 * time share a single read.
 */
export class ReadCache<T> {
  private readonly kept = new Map<string, KeptAnswer<T>>();
  private readonly running = new Map<string, RunningRead<T>>();

  /**
   * @param keptMs How long an answer is kept, from the start of its read
   * @param sharedMs How old a running read may be before another one starts beside it
   */
  constructor(
    private readonly keptMs: number,
    private readonly sharedMs: number,
  ) {}

  /**
   * The kept answer of a key, else the one of its running read, else a new
   * read's. A read that runs for longer than `sharedMs` holds nobody up: a new
   * one starts and the first of the two to answer is taken.
   *
   * @param key What is read
   * @param load Reads it
   * @returns The answer
   */
  async read(key: string, load: () => Promise<T>): Promise<T> {
    const kept = this.kept.get(key);
    if (kept && kept.expiresAt > Date.now()) return kept.value;
    const running = this.running.get(key);
    if (!running) return this.start(key, load);
    const left = running.startedAt + this.sharedMs - Date.now();
    const answer = await withDeadline(running.answer, Math.max(0, left));
    if (answer !== TIMED_OUT) return answer;
    const latest = this.running.get(key);
    return Promise.race([
      running.answer,
      latest && latest !== running ? latest.answer : this.start(key, load),
    ]);
  }

  private start(key: string, load: () => Promise<T>): Promise<T> {
    const startedAt = Date.now();
    const answer = load()
      .then((value) => {
        this.kept.set(key, { value, expiresAt: startedAt + this.keptMs });
        return value;
      })
      .finally(() => {
        if (this.running.get(key)?.answer === answer) this.running.delete(key);
      });
    this.running.set(key, { answer, startedAt });
    return answer;
  }
}
