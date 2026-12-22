// Stockage local (IndexedDB), avec repli en mémoire si le navigateur le refuse.
// Magasins : songs (morceaux scannés ou modifiés), blobs (samples, photos de signes), kv (réglages).

const DB_NAME = 'prb-batucada';
const DB_VERSION = 1;
let dbp = null;
const mem = { songs: new Map(), blobs: new Map(), kv: new Map() };

function open() {
  if (dbp) return dbp;
  dbp = new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of ['songs', 'blobs', 'kv']) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  if (!db) return fn(null, mem[store]);
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const os = t.objectStore(store);
    let out;
    Promise.resolve(fn(os)).then(r => (out = r));
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
  });
}

const req2p = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const db = {
  async get(store, key) {
    return tx(store, 'readonly', (os, m) => (m ? m.get(key) : req2p(os.get(key))));
  },
  async put(store, key, val) {
    return tx(store, 'readwrite', (os, m) => (m ? m.set(key, val) : req2p(os.put(val, key))));
  },
  async del(store, key) {
    return tx(store, 'readwrite', (os, m) => (m ? m.delete(key) : req2p(os.delete(key))));
  },
  async all(store) {
    return tx(store, 'readonly', async (os, m) => {
      if (m) return [...m.entries()];
      const [keys, vals] = await Promise.all([req2p(os.getAllKeys()), req2p(os.getAll())]);
      return keys.map((k, i) => [k, vals[i]]);
    });
  },
};

export const settings = {
  cache: {},
  async load() {
    this.cache = (await db.get('kv', 'settings').catch(() => null)) || {};
    return this.cache;
  },
  get(k, d) { return k in this.cache ? this.cache[k] : d; },
  async set(k, v) {
    this.cache[k] = v;
    await db.put('kv', 'settings', this.cache).catch(() => {});
  },
};
