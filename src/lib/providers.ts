import { VaultImage, Provider, FetchOpts, RateLimiter } from './types';

export function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function normalize(o: Partial<VaultImage> & { provider: string }): VaultImage {
  return {
    id: o.id || uid(),
    url: o.url || '',
    fullUrl: o.fullUrl || o.url || '',
    provider: o.provider,
    tags: (o.tags || []).filter(Boolean),
    source: o.source || null,
    width: o.width || null,
    height: o.height || null,
    animated: !!o.animated,
    nsfw: !!o.nsfw,
    color: o.color || null,
    fav: false,
    note: o.note,
  };
}

async function fetchJSON(url: string, prov: Provider, needsProxy = false, asText = false): Promise<any> {
  await prov.rl.acquire();
  prov.stats.req++;
  const parseResponse = async (r: Response) => {
    if (asText) return await r.text();
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('json')) return r.json();
    const t = await r.text();
    try {
      return JSON.parse(t);
    } catch {
      return t;
    }
  };
  const markLimited = (r: Response) => {
    if (r.status === 429) prov.rl.markLimited(parseInt(r.headers.get('Retry-After') || '60') * 1000);
  };
  const direct = async () => {
    const r = await fetch(url);
    markLimited(r);
    if (r.status === 429) throw new Error('429');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return parseResponse(r);
  };
  const viaProxy = async (fn: (u: string) => string) => {
    const r = await fetch(fn(url));
    markLimited(r);
    if (r.status === 429) throw new Error('429');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return parseResponse(r);
  };
  const proxyFns = [(u: string) => `https://proxy.cors.dev/${u}`];
  if (needsProxy) {
    let lastErr: any = new Error('proxy fail');
    for (const fn of proxyFns) {
      try {
        return await viaProxy(fn);
      } catch (e) {
        lastErr = e;
      }
    }
    prov.stats.err++;
    throw lastErr;
  }
  try {
    return await direct();
  } catch (e) {
    let lastErr: any = e;
    for (const fn of proxyFns) {
      try {
        return await viaProxy(fn);
      } catch (e2) {
        lastErr = e2;
      }
    }
    prov.stats.err++;
    throw lastErr;
  }
}

const NEKOSBEST_CATS = ['neko', 'waifu', 'kitsune', 'husbando'].concat(['angry', 'baka', 'bite', 'blush', 'bonk', 'bored', 'carry', 'clap', 'confused', 'cry', 'cuddle', 'dance', 'facepalm', 'feed', 'handhold', 'happy', 'highfive', 'hug', 'kick', 'kiss', 'laugh', 'nod', 'nom', 'nya', 'pat', 'peck', 'poke', 'pout', 'punch', 'run', 'salute', 'shake', 'shoot', 'shocked', 'shrug', 'sip', 'slap', 'sleep', 'smile', 'smug', 'spin', 'stare', 'teehee', 'think', 'thumbsup', 'tickle', 'wag', 'wave', 'wink', 'yawn', 'yeet']);

export async function fetchNekosBest(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const cat = opts.category || 'neko';
  const amount = Math.min(20, opts.count || 12);
  const url = `https://nekos.best/api/v2/${encodeURIComponent(cat)}?amount=${amount}`;
  const d = await fetchJSON(url, prov);
  const res = d.results || [];
  return res.map((r: any) =>
    normalize({
      id: r.url,
      url: r.url,
      provider: prov.id,
      tags: [cat, r.anime_name, r.artist_name].filter(Boolean),
      width: r.dimensions && r.dimensions.width,
      height: r.dimensions && r.dimensions.height,
      source: r.source_url || r.artist_href,
      animated: (r.url || '').endsWith('.gif'),
    })
  );
}

export async function fetchNekosia(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const cat = opts.category || 'catgirl';
  const count = Math.min(20, opts.count || 12);
  const url = `https://api.nekosia.cat/api/v1/images/${encodeURIComponent(cat)}?count=${count}`;
  const d = await fetchJSON(url, prov);
  const imgs = d.images || [d.image].filter(Boolean);
  return imgs.map((r: any) =>
    normalize({
      id: r.id,
      url: r.image.original.url,
      provider: prov.id,
      tags: (r.metadata && r.metadata.tags ? r.metadata.tags : []).concat([cat]),
      width: r.metadata && r.metadata.dimensions && r.metadata.dimensions.width,
      height: r.metadata && r.metadata.dimensions && r.metadata.dimensions.height,
      source: r.metadata && r.metadata.source,
      animated: false,
      color: r.colors && r.colors.main,
    })
  );
}

export async function fetchNekosapi(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const limit = Math.min(20, opts.count || 12);
  const url = `https://api.nekosapi.com/v4/images/random?limit=${limit}`;
  const d = await fetchJSON(url, prov, true);
  const arr = Array.isArray(d) ? d : d.items || [];
  return arr.map((r: any) =>
    normalize({
      id: r.id,
      url: r.url,
      provider: prov.id,
      tags: r.tags || [],
      source: null,
      animated: (r.url || '').endsWith('.gif'),
      width: null,
      height: null,
      nsfw: r.rating !== 'safe',
    })
  );
}

export async function fetchMarek(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const limit = Math.min(30, opts.count || 12);
  const params = new URLSearchParams({ PageSize: String(limit), Page: '1' });
  if (opts.category) params.set('IncludedTags', opts.category);
  if (opts.nsfw) params.set('is_nsfw', 'true');
  else params.set('is_nsfw', 'false');
  const url = `https://api.marek-server.com/images?${params}`;
  const d = await fetchJSON(url, prov);
  const items = d.items || [];
  return items.map((r: any) =>
    normalize({
      id: r.id,
      url: r.url,
      provider: prov.id,
      tags: (r.tags || []).map((t: any) => t.name || t.slug || t),
      source: r.source,
      width: r.width,
      height: r.height,
      animated: r.isAnimated,
      nsfw: r.isNsfw,
    })
  );
}

export async function fetchAnimepixels(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const limit = Math.min(20, opts.count || 12);
  const calls = Array.from({ length: limit }, () => fetchJSON('https://animepixels-api.vercel.app/api/media/random/image', prov));
  const ds = await Promise.all(calls);
  return ds.map((d: any) =>
    normalize({
      id: d.id,
      url: d.url,
      provider: prov.id,
      tags: [d.category].filter(Boolean),
      source: null,
      animated: false,
    })
  );
}

let imnbPool: VaultImage[] = [];
const IMNB_POOL_KEY = 'sv_imnb_pool';
export function loadImnbPool() {
  try {
    const v = JSON.parse(localStorage.getItem(IMNB_POOL_KEY) || '[]');
    imnbPool = Array.isArray(v) ? v : [];
  } catch {
    imnbPool = [];
  }
}
export function saveImnbPool() {
  try {
    localStorage.setItem(IMNB_POOL_KEY, JSON.stringify(imnbPool.slice(-80)));
  } catch {}
}
let imnbRefilling = false;
export async function refillImnbPool(prov: Provider, n = 6) {
  if (imnbRefilling) return;
  imnbRefilling = true;
  try {
    const calls = Array.from({ length: n }, () => fetchJSON('https://waifu.imnb.cn:8443/api/open/image/random-info', prov, true).catch(() => null));
    const ds = await Promise.all(calls);
    const seen = new Set(imnbPool.map((x) => x.url));
    const fresh: VaultImage[] = [];
    for (const d of ds) {
      if (!d) continue;
      try {
        const info = d && d.data ? d.data : d;
        const img = normalize({
          id: info.imgurl || uid(),
          url: info.imgurl,
          provider: prov.id,
          tags: [info.category, info.device, info.domain].filter(Boolean),
          source: 'https://waifu.imnb.cn:8443',
          animated: false,
          width: info.width ? parseInt(info.width) : null,
          height: info.height ? parseInt(info.height) : null,
        });
        if (img.url && !seen.has(img.url)) {
          seen.add(img.url);
          fresh.push(img);
        }
      } catch {}
    }
    if (fresh.length) {
      imnbPool.push(...fresh);
      if (imnbPool.length > 100) imnbPool = imnbPool.slice(-100);
      saveImnbPool();
    }
  } finally {
    imnbRefilling = false;
  }
}

export async function fetchImnb(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const want = Math.min(12, parseInt(String(opts.count)) || 8);
  if (imnbPool.length >= 2) {
    const take = Math.min(want, imnbPool.length);
    const out = imnbPool.splice(0, take);
    saveImnbPool();
    refillImnbPool(prov, 6).catch(() => {});
    return out;
  }
  const need = Math.min(4, want);
  const calls = Array.from({ length: need }, () => fetchJSON('https://waifu.imnb.cn:8443/api/open/image/random-info', prov, true).catch(() => null));
  const ds = await Promise.all(calls);
  const fresh: VaultImage[] = [];
  const seen = new Set<string>();
  for (const d of ds) {
    if (!d) continue;
    try {
      const info = d && d.data ? d.data : d;
      const img = normalize({
        id: info.imgurl || uid(),
        url: info.imgurl,
        provider: prov.id,
        tags: [info.category, info.device, info.domain].filter(Boolean),
        source: 'https://waifu.imnb.cn:8443',
        animated: false,
        width: info.width ? parseInt(info.width) : null,
        height: info.height ? parseInt(info.height) : null,
      });
      if (img.url && !seen.has(img.url)) {
        seen.add(img.url);
        fresh.push(img);
      }
    } catch {}
  }
  refillImnbPool(prov, 6).catch(() => {});
  return fresh;
}

export function fetchPicre(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const count = Math.min(12, opts.count || 8);
  const items = Array.from({ length: count }, (_, i) =>
    normalize({
      id: 'picre-' + uid(),
      url: `https://pic.re/image?${Date.now()}+${i}`,
      provider: prov.id,
      tags: ['random'],
      source: null,
      animated: false,
    })
  );
  return Promise.resolve(items);
}

export async function fetchZerochan(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const limit = Math.min(20, opts.count || 12);
  let cat = opts.category;
  if (!cat) {
    const cats = (prov.categories && prov.categories.image) || [];
    cat = cats.length ? cats[Math.floor(Math.random() * cats.length)] : 'Hatsune Miku';
  }
  const tag = String(cat).replace(/ /g, '+');
  const base = `https://www.zerochan.net/${tag}?json`;
  const url = `${base}&l=${limit}`;
  await prov.rl.acquire();
  prov.stats.req++;
  try {
    const r = await fetch(`https://proxy.cors.dev/${url}`);
    if (r.status === 429) {
      prov.rl.markLimited(parseInt(r.headers.get('Retry-After') || '60') * 1000);
      throw new Error('429');
    }
    const txt = await r.text();
    if (!r.ok && !txt.includes('{')) throw new Error('HTTP ' + r.status);
    let start = txt.indexOf('{', txt.indexOf('{') + 1);
    let obj: any = null;
    if (start >= 0) {
      let depth = 0;
      let inStr = false;
      let esc = false;
      let end = -1;
      for (let i = start; i < txt.length; i++) {
        const c = txt[i];
        if (inStr) {
          if (esc) esc = false;
          else if (c === '\\') esc = true;
          else if (c === '"') inStr = false;
        } else {
          if (c === '"') inStr = true;
          else if (c === '{') depth++;
          else if (c === '}') {
            depth--;
            if (depth === 0) {
              end = i;
              break;
            }
          }
        }
      }
      const slice = end >= 0 ? txt.slice(start, end + 1) : txt.slice(start);
      obj = JSON.parse(slice);
    } else {
      obj = JSON.parse(txt);
    }
    const items = (obj && obj.items) || [];
    const tagToName = (t: string) => (t || '').trim().replace(/\s+/g, '.') || 'unknown';
    const fullCache: Record<string, string> = (() => {
      try {
        return JSON.parse(localStorage.getItem('sv_zerochan_full') || '{}');
      } catch {
        return {};
      }
    })();
    const saveFullCache = (id: string, url: string) => {
      fullCache[id] = url;
      try {
        localStorage.setItem('sv_zerochan_full', JSON.stringify(fullCache));
      } catch {}
    };
    const resolveFull = (r: any): Promise<string> => {
      if (fullCache[r.id]) return Promise.resolve(fullCache[r.id]);
      return fetch(`https://proxy.cors.dev/https://www.zerochan.net/${r.id}`)
        .then((resp) => resp.text())
        .then((html) => {
          const m = html.match(/fullsizeUrl\s*=\s*'([^']+)'/);
          const url = m ? m[1] : `https://static.zerochan.net/${tagToName(r.tag)}.full.${r.id}.jpg`;
          saveFullCache(r.id, url);
          return url;
        })
        .catch(() => {
          const url = `https://static.zerochan.net/${tagToName(r.tag)}.full.${r.id}.jpg`;
          saveFullCache(r.id, url);
          return url;
        });
    };
    const mapped = await Promise.all(
      items.map(async (r: any) => {
        const fullUrl = await resolveFull(r);
        return normalize({
          id: r.id,
          url: r.thumbnail || r.medium || r.large || r.full,
          fullUrl,
          provider: prov.id,
          tags: [r.tag].filter(Boolean),
          source: r.source,
          width: parseInt(r.width) || null,
          height: parseInt(r.height) || null,
          animated: false,
        });
      })
    );
    return mapped;
  } catch (e) {
    prov.stats.err++;
    throw e;
  }
}

export async function fetchAnibg(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const limit = Math.min(30, opts.count || 12);
  const url = `https://anibg.com/api/v1/search?limit=${limit}`;
  const d = await fetchJSON(url, prov);
  const items = d.results || [];
  return items.map((r: any) =>
    normalize({
      id: r.id,
      url: r.image && r.image.url,
      provider: prov.id,
      tags: [r.place_name || r.place, ...(r.tags || [])].filter(Boolean),
      source: r.page,
      animated: false,
      nsfw: false,
      width: r.image && r.image.width,
      height: r.image && r.image.height,
    })
  );
}

export async function fetchWaifuapi(prov: Provider, opts: FetchOpts): Promise<VaultImage[]> {
  const limit = Math.min(30, opts.count || 12);
  const params = new URLSearchParams({ PageSize: String(limit), Page: '1' });
  if (opts.nsfw) params.set('IsNsfw', 'True');
  else params.set('IsNsfw', 'False');
  const url = `https://waifu-api-031n.onrender.com/images?${params}`;
  const d = await fetchJSON(url, prov);
  const items = d.items || [];
  return items.map((r: any) =>
    normalize({
      id: r.id,
      url: r.url,
      provider: prov.id,
      tags: (r.tags || []).map((t: any) => t.name || t.slug || t),
      source: r.source,
      width: r.width,
      height: r.height,
      animated: !!r.isAnimated,
      nsfw: !!r.isNsfw,
    })
  );
}

export function buildProviders(settings: { customProviders: string }): Provider[] {
  const providers: Provider[] = [];
  const makeProvider = (p: Omit<Provider, 'rl' | 'enabled' | 'stats'> & { limit: number; window: number }) => {
    const prov = { ...p, rl: new RateLimiter(p.limit, p.window), enabled: true, stats: { req: 0, err: 0 } } as Provider;
    return prov;
  };
  const NEKOSBEST_CATS_LOCAL = NEKOSBEST_CATS;
  providers.push(makeProvider({ id: 'nekosbest', name: 'Nekos.best', limit: 200, window: 60000, categories: { image: NEKOSBEST_CATS_LOCAL, gif: [] }, fetch: fetchNekosBest, needsProxy: false }));
  providers.push(makeProvider({ id: 'nekosia', name: 'Nekosia', limit: 60, window: 60000, categories: { image: ['catgirl', 'foxgirl', 'wolfgirl', 'animal-ears', 'tail', 'cute', 'maid', 'vtuber', 'girl', 'blue-hair', 'blonde', 'long-hair'], gif: [] }, fetch: fetchNekosia, needsProxy: false }));
  providers.push(makeProvider({ id: 'nekosapi', name: 'Nekos API', limit: 60, window: 60000, categories: { image: ['safe'], gif: [] }, fetch: fetchNekosapi, needsProxy: true }));
  providers.push(makeProvider({ id: 'marek', name: 'Marek Waifu', limit: 120, window: 60000, categories: { image: ['waifu', 'neko', 'oppai', 'maid', 'uniform', 'selfies'], gif: [] }, fetch: fetchMarek, needsProxy: false }));
  providers.push(makeProvider({ id: 'animepixels', name: 'AnimePixels', limit: 60, window: 60000, categories: { image: ['naruto', 'onepiece', 'aot', 'demon-slayer', 'jujutsu-kaisen'], gif: [] }, fetch: fetchAnimepixels, needsProxy: false }));
  providers.push(makeProvider({ id: 'imnb', name: 'IMNB Vault', limit: 60, window: 60000, categories: { image: ['dm', 'fj'], gif: [] }, fetch: fetchImnb, needsProxy: true }));
  providers.push(makeProvider({ id: 'picre', name: 'Pic.re', limit: 9999, window: 60000, categories: { image: ['random'], gif: [] }, fetch: fetchPicre, needsProxy: false }));
  providers.push(makeProvider({ id: 'zerochan', name: 'Zerochan', limit: 60, window: 60000, categories: { image: ['Genshin Impact', 'Vocaloid', 'Sword Art Online', 'Fate'], gif: [] }, fetch: fetchZerochan, needsProxy: true }));
  providers.push(makeProvider({ id: 'anibg', name: 'AniBG', limit: 300, window: 60000, categories: { image: ['school', 'classroom', 'street', 'city', 'nature', 'anime'], gif: [] }, fetch: fetchAnibg, needsProxy: false }));
  providers.push(makeProvider({ id: 'waifuapi', name: 'Waifu API', limit: 120, window: 60000, categories: { image: ['Waifu'], gif: [] }, fetch: fetchWaifuapi, needsProxy: false }));
  try {
    const c = JSON.parse(settings.customProviders || '[]');
    c.forEach((cp: any) =>
      providers.push(
        makeProvider({
          id: cp.id || uid(),
          name: cp.name || 'Custom',
          limit: 60,
          window: 60000,
          categories: { image: [], gif: [] },
          fetch: async (prov: Provider, _opts: FetchOpts) => {
            const d = await fetchJSON(cp.url, prov);
            return [normalize({ id: uid(), url: d.url || d.image || cp.url, provider: prov.id, tags: ['custom'] })];
          },
          needsProxy: !!cp.proxy,
        })
      )
    );
  } catch {}
  return providers;
}
