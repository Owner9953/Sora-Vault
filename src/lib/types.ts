export interface VaultImage {
  id: string;
  url: string;
  fullUrl: string;
  provider: string;
  tags: string[];
  source: string | null;
  width: number | null;
  height: number | null;
  animated: boolean;
  nsfw: boolean;
  color: string | null;
  fav: boolean;
  note?: string;
}

export interface ProviderStats {
  req: number;
  err: number;
}

export interface Provider {
  id: string;
  name: string;
  limit: number;
  window: number;
  categories: { image: string[]; gif: string[] };
  fetch: (prov: Provider, opts: FetchOpts) => Promise<VaultImage[]>;
  needsProxy: boolean;
  enabled: boolean;
  rl: RateLimiter;
  stats: ProviderStats;
}

export interface FetchOpts {
  category: string;
  count: number;
  nsfw: boolean;
  animated: boolean;
  orientation: string;
  search: string;
}

export class RateLimiter {
  limit: number;
  windowMs: number;
  tokens: number;
  last: number;
  queue: Array<() => void>;
  cooldownUntil: number;
  timer: ReturnType<typeof setInterval> | null = null;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.tokens = limit;
    this.last = Date.now();
    this.queue = [];
    this.cooldownUntil = 0;
  }

  refill() {
    const now = Date.now();
    const elapsed = now - this.last;
    this.tokens = Math.min(this.limit, this.tokens + elapsed * (this.limit / this.windowMs));
    this.last = now;
  }

  async acquire(): Promise<void> {
    while (Date.now() < this.cooldownUntil) {
      await sleep(this.cooldownUntil - Date.now());
    }
    this.refill();
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }
    return new Promise((resolve) => {
      this.queue.push(resolve);
      this.schedule();
    });
  }

  schedule() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.refill();
      while (this.tokens >= 1 && this.queue.length) {
        this.tokens -= 1;
        const r = this.queue.shift();
        if (r) r();
      }
      if (!this.queue.length) {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
      }
    }, 60);
  }

  markLimited(ms: number) {
    this.cooldownUntil = Date.now() + (ms || this.windowMs);
    this.tokens = 0;
  }

  status() {
    this.refill();
    return { tokens: this.tokens, limit: this.limit, cooldown: this.cooldownUntil, queued: this.queue.length };
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
