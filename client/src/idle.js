// US-27: the server already ends the session after 30 minutes without a
// request (US-22). This watcher makes the page notice it by itself, so the
// last screen doesn't stay open on an empty counter.

export const IDLE_MS = 30 * 60 * 1000;

export class IdleWatch {
  constructor(idleMs = IDLE_MS, clock = () => Date.now()) {
    this.idleMs = idleMs;
    this.clock = clock;
    this.last = clock();
  }

  // called on every API request, like the rolling session cookie on the server
  touch() {
    this.last = this.clock();
  }

  msLeft() {
    return Math.max(0, this.last + this.idleMs - this.clock());
  }

  isIdle() {
    return this.msLeft() === 0;
  }
}

// one watcher for the whole page; api.js touches it
export const idleWatch = new IdleWatch();

// checks every few seconds and calls onIdle once when the time is over
export function startIdleTimer(onIdle, watch = idleWatch, everyMs = 5000) {
  watch.touch();
  const t = setInterval(() => {
    if (watch.isIdle()) {
      clearInterval(t);
      onIdle();
    }
  }, everyMs);
  return () => clearInterval(t);
}
