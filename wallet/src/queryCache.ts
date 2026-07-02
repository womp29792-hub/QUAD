type CacheEntry<T> = {
  expires: number;
  value?: T;
  promise?: Promise<T>;
};

const cache = new Map<string, CacheEntry<unknown>>();

export function readCached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const existing = cache.get(key) as CacheEntry<T> | undefined;

  if (existing?.value !== undefined && existing.expires > now) {
    return Promise.resolve(existing.value);
  }
  if (existing?.promise) return existing.promise;

  const promise = loader()
    .then((value) => {
      cache.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    })
    .catch((e) => {
      cache.delete(key);
      throw e;
    });

  cache.set(key, { promise, expires: now + ttlMs });
  return promise;
}
