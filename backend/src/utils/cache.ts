interface CacheEntry<T> {
  data: T;
  expiry: number;
}

class MemoryCache {
  private cache = new Map<string, CacheEntry<any>>();

  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      return null;
    }
    return entry.data;
  }

  set<T>(key: string, data: T, ttlSeconds: number = 30): void {
    this.cache.set(key, {
      data,
      expiry: Date.now() + ttlSeconds * 1000,
    });
  }

  del(prefixOrKey: string): void {
    for (const k of this.cache.keys()) {
      if (k === prefixOrKey || k.startsWith(prefixOrKey)) {
        this.cache.delete(k);
      }
    }
  }

  flush(): void {
    this.cache.clear();
  }
}

export const memoryCache = new MemoryCache();
