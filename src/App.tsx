import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildProviders,
  loadImnbPool,
  refillImnbPool,
} from './lib/providers';
import { idbGetImages, idbSetImages } from './lib/storage';
import type { VaultImage, Provider, FetchOpts } from './lib/types';

interface Settings {
  theme: string;
  layout: string;
  autoLoad: boolean;
  useProxy: boolean;
  rateMode: string;
  maxConc: number;
  nsfwConsent: boolean;
  customProviders: string;
}

const defaultSettings: Settings = {
  theme: 'dark',
  layout: 'dynamic',
  autoLoad: true,
  useProxy: true,
  rateMode: 'smart',
  maxConc: 12,
  nsfwConsent: false,
  customProviders: '',
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem('sv_settings');
    if (raw) return { ...defaultSettings, ...JSON.parse(raw) };
  } catch {}
  return { ...defaultSettings };
}

function saveSettings(s: Settings) {
  localStorage.setItem('sv_settings', JSON.stringify(s));
}

function providerName(providers: Provider[], id: string) {
  const p = providers.find((x) => x.id === id);
  return p ? p.name : id;
}

function escapeHtml(s: string) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [currentImages, setCurrentImages] = useState<VaultImage[]>([]);
  const imagesRef = useRef<VaultImage[]>([]);
  useEffect(() => {
    imagesRef.current = currentImages;
  }, [currentImages]);
  const [favorites, setFavorites] = useState<VaultImage[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('sv_favorites') || '[]');
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('sv_favorites', JSON.stringify(favorites));
    } catch {}
  }, [favorites]);
  const favSet = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);
  const [selectedProvider, setSelectedProvider] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [viewMode, setViewMode] = useState<'all' | 'vault'>('all');
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('new');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [waveBars] = useState<number[]>(() => Array.from({ length: 24 }, () => Math.random() * 0.3 + 0.1));
  const [nsfwToggle, setNsfwToggle] = useState(false);
  const [animatedToggle, setAnimatedToggle] = useState(false);
  const [orientation, setOrientation] = useState('');
  const [count, setCount] = useState(12);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterProvider, setFilterProvider] = useState('');
  const [filterSize, setFilterSize] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('sv_notes') || '{}');
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('sv_notes', JSON.stringify(notes));
    } catch {}
  }, [notes]);

  const shuffledOrderRef = useRef<number[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setLightboxOpen(false);
      setSettingsOpen(false);
      setDashboardOpen(false);
      setDrawerOpen(false);
      setSelectionMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    loadImnbPool();
    const ps = buildProviders(settings);
    setProviders(ps);
    // restore cached images
    idbGetImages().then((cached) => {
      if (Array.isArray(cached) && cached.length) setCurrentImages(cached);
    });
    const imnbProv = ps.find((p) => p.id === 'imnb');
    if (imnbProv) refillImnbPool(imnbProv, 8).catch(() => {});
    if (settings.autoLoad) {
      // defer generate until providers set
    }
  }, []);

  // rebuild providers when settings change saved
  const rebuildProviders = useCallback(() => {
    setProviders(buildProviders(settings));
  }, [settings]);

  const getSortedImages = useCallback(
    (list: VaultImage[]) => {
      const src = list.slice();
      if (sort === 'random') {
        if (!shuffledOrderRef.current || shuffledOrderRef.current.length !== src.length) {
          const idx = src.map((_, i) => i);
          for (let i = idx.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [idx[i], idx[j]] = [idx[j], idx[i]];
          }
          shuffledOrderRef.current = idx;
        }
        return shuffledOrderRef.current.map((i) => src[i]);
      }
      if (sort === 'new') {
        if (viewMode === 'vault') return src;
        return src.reverse();
      }
      if (sort === 'fav') {
        return src.sort((a, b) => (favSet.has(b.id) ? 1 : 0) - (favSet.has(a.id) ? 1 : 0));
      }
      return src;
    },
    [sort, viewMode, favSet]
  );

  const displayImages = useMemo(() => {
    const applyFilters = (list: VaultImage[]) => {
      let out = list;
      const q = search.trim().toLowerCase();
      if (q) out = out.filter((img) => (img.tags || []).some((t) => String(t).toLowerCase().includes(q)) || providerName(providers, img.provider).toLowerCase().includes(q));
      if (filterProvider) out = out.filter((img) => img.provider === filterProvider);
      if (filterSize === 'large') out = out.filter((img) => (img.width || 0) >= 1200 || (img.height || 0) >= 1200);
      if (filterSize === 'medium') out = out.filter((img) => (img.width || 0) >= 600 && (img.width || 0) < 1200);
      if (filterSize === 'small') out = out.filter((img) => (img.width || 0) > 0 && (img.width || 0) < 600);
      return out;
    };
    if (viewMode === 'vault') {
      return getSortedImages(applyFilters(favorites));
    }
    return getSortedImages(applyFilters(currentImages));
  }, [viewMode, favorites, search, currentImages, providers, getSortedImages, filterProvider, filterSize]);
  const selectionModeRef = useRef(selectionMode);
  useEffect(() => {
    selectionModeRef.current = selectionMode;
  }, [selectionMode]);
  const displayImagesRef = useRef(displayImages);
  useEffect(() => {
    displayImagesRef.current = displayImages;
  }, [displayImages]);

  const toggleFav = useCallback(
    (img: VaultImage) => {
      if (favSet.has(img.id)) {
        setFavorites((prev) => prev.filter((f) => f.id !== img.id));
      } else {
        setFavorites((prev) => [{ ...img, fav: true }, ...prev]);
      }
    },
    [favSet, favorites]
  );

  const generate = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    setStatus('Generating...');
    const opts: FetchOpts = {
      category: selectedCategory,
      count,
      nsfw: nsfwToggle,
      animated: animatedToggle,
      orientation,
      search: search.trim(),
    };
    if (opts.search) opts.category = opts.search;
    const targets = selectedProvider ? providers.filter((p) => p.id === selectedProvider && p.enabled) : providers.filter((p) => p.enabled);
    if (settings.rateMode === 'smart') {
      targets.sort((a, b) => b.rl.status().tokens - a.rl.status().tokens);
    }
    const maxConc = settings.maxConc || 4;
    const batches: Promise<{ p: Provider; imgs: VaultImage[]; err: string | null }>[] = targets.map((p) =>
      (async () => {
        try {
          const imgs = await p.fetch(p, opts);
          return { p, imgs, err: null };
        } catch (e: any) {
          return { p, imgs: [], err: e?.message || String(e) };
        }
      })()
    );
    const results: { p: Provider; imgs: VaultImage[]; err: string | null }[] = [];
    for (let i = 0; i < batches.length; i += maxConc) {
      const chunk = batches.slice(i, i + maxConc);
      results.push(...(await Promise.all(chunk)));
    }
    const prev = imagesRef.current;
    const seen = new Set(prev.map((x) => x.url));
    const nextImages = [...prev];
    let addedCount = 0;
    for (const r of results) {
      if (r.err) {
        console.error(r.p.name, r.err);
        continue;
      }
      const filtered = r.imgs.filter((img) => {
        if (opts.nsfw === false && img.nsfw) return false;
        if (opts.animated && !img.animated) return false;
        if (opts.orientation && img.width && img.height) {
          const ratio = img.width / img.height;
          if (opts.orientation === 'portrait' && ratio > 0.9) return false;
          if (opts.orientation === 'landscape' && ratio < 1.1) return false;
          if (opts.orientation === 'square' && (ratio < 0.9 || ratio > 1.1)) return false;
        }
        return !!img.url;
      });
      filtered.forEach((img) => {
        if (!seen.has(img.url)) {
          seen.add(img.url);
          nextImages.push(img);
          addedCount++;
        }
      });
    }
    setCurrentImages(nextImages);
    imagesRef.current = nextImages;
    idbSetImages(nextImages);
    setLoading(false);
    shuffledOrderRef.current = null;
    setStatus(`+${addedCount} images · ${nextImages.length} total`);
  }, [loading, selectedCategory, count, nsfwToggle, animatedToggle, orientation, search, selectedProvider, providers, settings]);

  // auto load on init
  const didInit = useRef(false);
  useEffect(() => {
    if (didInit.current) return;
    if (!providers.length) return;
    didInit.current = true;
    if (settings.autoLoad) {
      generate();
    }
  }, [providers, settings.autoLoad, generate]);

  const openLightbox = useCallback((i: number) => {
    setLightboxIndex(i);
    setLightboxOpen(true);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    setLightboxIndex(-1);
  }, []);

  const downloadImg = useCallback((img: VaultImage) => {
    const url = img.fullUrl || img.url;
    const ext = (url.match(/\.(png|jpe?g|gif|webp|avif)(\?|$)/i) || [])[1] || 'jpg';
    const filename = `sora-${img.id}.${ext.toLowerCase() === 'jpeg' ? 'jpg' : ext.toLowerCase()}`;
    const saveBlob = (b: Blob) => {
      const u = URL.createObjectURL(new Blob([b]));
      const a = document.createElement('a');
      a.href = u;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(u);
    };
    (async () => {
      try {
        const r = await fetch(`https://proxy.cors.dev/${url}`, { mode: 'cors' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        saveBlob(await r.blob());
      } catch {
        try {
          const r = await fetch(url, { mode: 'cors' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          saveBlob(await r.blob());
        } catch {
          try {
            window.open(url, '_blank');
          } catch {}
        }
      }
    })();
  }, []);

  const saveSettingsNow = useCallback(() => {
    saveSettings(settings);
    rebuildProviders();
    setSettingsOpen(false);
  }, [settings, rebuildProviders]);

  const currentList = viewMode === 'vault' ? favorites : currentImages;
  const lbImg = lightboxIndex >= 0 ? (displayImages.length ? displayImages : currentList)[lightboxIndex] : null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="logo">
            <div className="orb"></div> Sora Vault
          </div>
          <div className="searchbox">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tags... (Enter)" />
            <button onClick={() => { setSearch(''); }} style={{ background: 'transparent', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: '1.1rem', padding: '0 4px' }} title="Clear">
              ×
            </button>
          </div>
          <div className="actions">
            <button className="btn ghost" onClick={() => setViewMode(viewMode === 'vault' ? 'all' : 'vault')}>
              Vault <span id="vaultCount">{favorites.length}</span>
            </button>
            <button className="btn ghost" onClick={() => { const p = document.getElementById('pulsePanel'); if (p) p.style.display = p.style.display === 'none' ? 'flex' : 'none'; }}>
              Pulse
            </button>
            <button className="btn ghost" onClick={() => setDashboardOpen(true)}>
              Dashboard
            </button>
            <button className="btn" onClick={() => setDrawerOpen(true)}>
              Menu
            </button>
          </div>
        </div>
      </header>
      <main className="main">
        <div className="toolbar">
          <div className="left">
            <select value={sort} onChange={(e) => { setSort(e.target.value); shuffledOrderRef.current = null; }}>
              <option value="new">Newest</option>
              <option value="fav">Favorited</option>
              <option value="random">Shuffle</option>
            </select>
            <div className={`chip ${viewMode === 'all' ? 'active' : ''}`} onClick={() => setViewMode('all')}>
              All
            </div>
            <div className={`chip ${viewMode === 'vault' ? 'active' : ''}`} onClick={() => setViewMode('vault')}>
              Vault
            </div>
            <select value={filterProvider} onChange={(e) => setFilterProvider(e.target.value)} title="Filter by provider">
              <option value="">All providers</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select value={filterSize} onChange={(e) => setFilterSize(e.target.value)} title="Filter by size">
              <option value="">Any size</option>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </div>
          <div className="right">
            <span style={{ fontSize: '.8rem', color: 'var(--muted)' }}>{status}</span>
            <button className={`btn ghost ${selectionMode ? 'active' : ''}`} onClick={() => { setSelectionMode((v) => !v); setSelectedIds(new Set()); }}>
              {selectionMode ? 'Done selecting' : 'Select'}
            </button>
            {selectionMode && selectedIds.size > 0 && (
              <>
                <button className="btn ghost" onClick={() => {
                  displayImages.filter((img) => selectedIds.has(img.id)).forEach((img) => {
                    if (!favSet.has(img.id)) toggleFav(img);
                  });
                }}>
                  Favorite {selectedIds.size}
                </button>
                <button className="btn ghost" onClick={() => {
                  displayImages.filter((img) => selectedIds.has(img.id)).forEach((img) => downloadImg(img));
                }}>
                  Download {selectedIds.size}
                </button>
                <button className="btn ghost" onClick={() => setSelectedIds(new Set())}>
                  Clear
                </button>
              </>
            )}
            <button className="btn ghost" onClick={generate}>
              Load more
            </button>
            <button className="btn" onClick={generate}>
              Generate
            </button>
          </div>
        </div>
        <div className="grid" id="grid">
          {viewMode === 'vault' && favorites.length === 0 && (
            <div className="empty">
              <div className="big">💎</div>
              <p>Your vault is empty. Favorite images to save them here.</p>
            </div>
          )}
          {viewMode !== 'vault' && currentImages.length === 0 && !loading && (
            <div className="empty">
              <div className="big">🌌</div>
              <p>Press Generate to fill the vault.</p>
            </div>
          )}
          {displayImages.map((img, i) => (
            <article
              key={img.id + i}
              className={`imgcard${selectedIds.has(img.id) ? ' is-selected' : ''}`}
              style={{ aspectRatio: img.width && img.height ? `${img.width}/${img.height}` : '16/9' }}
              role="button"
              tabIndex={0}
              aria-label={(img.tags || []).join(' ') || 'Image'}
              aria-pressed={selectedIds.has(img.id)}
              onClick={() => {
                if (selectionModeRef.current) {
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(img.id)) next.delete(img.id);
                    else next.add(img.id);
                    return next;
                  });
                } else {
                  openLightbox(i);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (selectionModeRef.current) {
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(img.id)) next.delete(img.id);
                      else next.add(img.id);
                      return next;
                    });
                  } else {
                    openLightbox(i);
                  }
                }
              }}
            >
              <div className="imgcard-media">
                <img
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  src={img.url}
                  alt={(img.tags || []).join(' ')}
                  style={{ opacity: 0, transition: 'opacity .35s ease' }}
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    if (!img.width || !img.height) {
                      if (el.naturalWidth && el.naturalHeight) {
                        img.width = el.naturalWidth;
                        img.height = el.naturalHeight;
                      }
                    }
                    el.style.opacity = '1';
                  }}
                  onError={(e) => {
                    const el = e.currentTarget;
                    if (!el.src.startsWith('https://proxy.cors.dev/')) {
                      el.src = `https://proxy.cors.dev/${img.url}`;
                      return;
                    }
                    el.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='300'%3E%3Crect width='200' height='300' fill='%231a1d3a'/%3E%3Ctext x='100' y='150' fill='%239aa3d6' text-anchor='middle'%3E%E2%9A%A0%3C/text%3E%3C/svg%3E";
                  }}
                />
                <div className="imgcard-chrome">
                  <span className="provider-badge">{escapeHtml(providerName(providers, img.provider))}</span>
                  <span className="size-badge" title="Original size">
                    {img.width && img.height ? `${img.width}×${img.height}` : '?'}
                  </span>
                  <div className="imgcard-actions">
                    <button
                      type="button"
                      className="iconbtn favbtn"
                      title="Favorite"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFav(img);
                      }}
                    >
                      {favSet.has(img.id) ? '❤' : '♡'}
                    </button>
                    <button
                      type="button"
                      className="iconbtn dlbtn"
                      title="Download"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadImg(img);
                      }}
                    >
                      ⬇
                    </button>
                    <button
                      type="button"
                      className="iconbtn openbtn"
                      title="Open"
                      onClick={(e) => {
                        e.stopPropagation();
                        openLightbox(i);
                      }}
                    >
                      ⤢
                    </button>
                  </div>
                </div>
                <div className="imgcard-overlay">
                  <div className="imgcard-tags">
                    {(img.tags || []).slice(0, 4).map((t, idx) => (
                      <span className="tag" key={idx}>
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
          {loading && Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton"></div>)}
        </div>
      </main>

      {/* Drawer */}
      <div className={`drawer ${drawerOpen ? 'open' : ''}`} id="drawer">
        <div className="section">
          <h3>Providers</h3>
          <div className="provider-list">
            {providers.map((p) => {
              const st = p.rl.status();
              const cooldown = st.cooldown > Date.now();
              const dotClass = cooldown ? 'cooling' : p.stats.err > p.stats.req * 0.5 && p.stats.req > 3 ? 'down' : '';
              const pct = Math.round((st.tokens / st.limit) * 100);
              return (
                <div
                  key={p.id}
                  className={`provider ${p.enabled ? '' : 'disabled'} ${selectedProvider === p.id ? 'sel' : ''}`}
                  onClick={() => {
                    setSelectedProvider(selectedProvider === p.id ? null : p.id);
                  }}
                >
                  <input
                    type="checkbox"
                    checked={p.enabled}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      p.enabled = e.target.checked;
                      setProviders([...providers]);
                    }}
                    aria-label={`Enable ${p.name}`}
                  />
                  <div className={`dot ${dotClass}`}></div>
                  <div className="info">
                    <div className="name">{p.name}</div>
                    <div className="meta">
                      <span>{p.stats.req} req</span>
                      <span>{p.stats.err} err</span>
                      <span>{st.queued} q</span>
                    </div>
                  </div>
                  <div className="ring">
                    <svg width="26" height="26" viewBox="0 0 26 26">
                      <circle className="bg" cx="13" cy="13" r="10"></circle>
                      <circle className="fg" cx="13" cy="13" r="10" strokeDasharray="62.83" strokeDashoffset={62.83 * (1 - pct / 100)}></circle>
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="section">
          <h3>Category</h3>
          <select style={{ width: '100%' }} value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
            <option value="">Any / random</option>
            {[...new Set(providers.filter((p) => (selectedProvider ? p.id === selectedProvider : p.enabled)).flatMap((p) => p.categories.image || []))].sort().map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="section">
          <h3>Filters</h3>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <input type="checkbox" checked={nsfwToggle} onChange={(e) => setNsfwToggle(e.target.checked)} /> NSFW (18+)
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <input type="checkbox" checked={animatedToggle} onChange={(e) => setAnimatedToggle(e.target.checked)} /> Animated only
          </label>
          <label style={{ display: 'block', marginBottom: 4, fontSize: '.8rem', color: 'var(--muted)' }}>Orientation</label>
          <select style={{ width: '100%', marginBottom: 8 }} value={orientation} onChange={(e) => setOrientation(e.target.value)}>
            <option value="">Any</option>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
            <option value="square">Square</option>
          </select>
          <label style={{ display: 'block', marginBottom: 4, fontSize: '.8rem', color: 'var(--muted)' }}>Count per load</label>
          <input type="number" value={count} min={1} max={40} style={{ width: '100%' }} onChange={(e) => setCount(parseInt(e.target.value) || 12)} />
        </div>
        <div className="section">
          <h3>Quick tags</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {['waifu', 'neko', 'catgirl', 'foxgirl', 'maid', 'uniform', 'Genshin Impact', 'Vocaloid', 'naruto', 'demon-slayer'].map((t) => (
              <div key={t} className="chip" onClick={() => { setSearch(t); generate(); }}>
                {t}
              </div>
            ))}
          </div>
        </div>
        <div className="section">
          <h3>Provider health</h3>
          <button className="btn ghost" style={{ width: '100%' }} onClick={() => { setProviders(buildProviders(settings)); setStatus('Providers reset'); }}>
            Retry all providers
          </button>
        </div>
        <div className="section">
          <h3>Advanced</h3>
          <button className="btn ghost" style={{ width: '100%' }} onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
        </div>
      </div>

      {/* Lightbox */}
      {lightboxOpen && lbImg && (
        <div className="modal-backdrop open" id="lightboxBackdrop" role="dialog" aria-modal="true" aria-label="Image lightbox" onClick={(e) => { if (e.target && (e.target as HTMLElement).id === 'lightboxBackdrop') closeLightbox(); }}>
          <div className="modal">
            <section className="lightbox" aria-label="Image preview">
              <figure className="imgwrap">
                <img id="lbImg" src={lbImg.fullUrl || lbImg.url} alt="" style={{ opacity: 1 }} onClick={() => (document.getElementById('lbImg') as HTMLElement)?.classList.toggle('zoomed')} />
              </figure>
              <aside className="info">
                <header className="lightbox-header">
                  <h2>{(lbImg.tags && lbImg.tags[0]) || 'Image'}</h2>
                  <button type="button" className="iconbtn closebtn" onClick={closeLightbox} aria-label="Close preview">✕</button>
                </header>
                <dl className="meta-list">
                  <div className="row">
                    <dt className="label">Provider</dt>
                    <dd>{providerName(providers, lbImg.provider)}</dd>
                  </div>
                  <div className="row">
                    <dt className="label">Size</dt>
                    <dd id="lbSize">{lbImg.width && lbImg.height ? `${lbImg.width}×${lbImg.height}` : '—'}</dd>
                  </div>
                  <div className="row">
                    <dt className="label">Tags</dt>
                    <dd id="lbTags">
                      {(lbImg.tags || []).length ? (
                        (lbImg.tags || []).map((t, idx) => (
                          <span className="tag" key={idx}>
                            {t}
                          </span>
                        ))
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div className="row">
                    <dt className="label">Source</dt>
                    <dd>
                      {lbImg.source ? (
                        <a href={lbImg.source} target="_blank" rel="noreferrer">
                          {lbImg.source}
                        </a>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div className="row notes-row">
                    <dt className="label">Notes</dt>
                    <dd>
                      <textarea
                        value={notes[lbImg.id] || ''}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [lbImg.id]: e.target.value }))}
                        placeholder="Add a note"
                        style={{ minHeight: 60 }}
                      />
                    </dd>
                  </div>
                </dl>
                <div className="lightbox-actions">
                  <button className="btn ghost" onClick={() => { toggleFav(lbImg); }}>
                    {favSet.has(lbImg.id) ? '❤ Favorited' : '♡ Favorite'}
                  </button>
                  <button className="btn ghost" onClick={() => downloadImg(lbImg)}>
                    Download
                  </button>
                  <button className="btn ghost" onClick={() => { navigator.clipboard.writeText(lbImg.fullUrl || lbImg.url); }}>
                    Copy
                  </button>
                  <button className="btn ghost" onClick={() => window.open(lbImg.fullUrl || lbImg.url, '_blank')}>
                    Open full
                  </button>
                </div>
                <div className="lightbox-nav">
                  <button className="btn ghost" onClick={() => { const list = displayImages.length ? displayImages : currentList; const idx = (lightboxIndex - 1 + list.length) % list.length; setLightboxIndex(idx); }}>
                    Prev
                  </button>
                  <button className="btn ghost" onClick={() => { const list = displayImages.length ? displayImages : currentList; const idx = (lightboxIndex + 1) % list.length; setLightboxIndex(idx); }}>
                    Next
                  </button>
                </div>
              </aside>
            </section>
          </div>
        </div>
      )}

      {/* Settings modal */}
      {settingsOpen && (
        <div className="modal-backdrop open" id="settingsBackdrop" role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => { if ((e.target as HTMLElement).id === 'settingsBackdrop') setSettingsOpen(false); }}>
                     <div className="modal" id="settingsModal">
            <div className="settings-grid">
              <label>
                Theme
                <select id="setTheme" value={settings.theme} onChange={(e) => setSettings({ ...settings, theme: e.target.value })}>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <label>
                Auto load
                <select id="setAuto" value={String(settings.autoLoad)} onChange={(e) => setSettings({ ...settings, autoLoad: e.target.value === 'true' })}>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </label>
              <label>
                Use proxy
                <select id="setProxy" value={String(settings.useProxy)} onChange={(e) => setSettings({ ...settings, useProxy: e.target.value === 'true' })}>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </label>
              <label>
                Rate mode
                <select id="setRateMode" value={settings.rateMode} onChange={(e) => setSettings({ ...settings, rateMode: e.target.value })}>
                  <option value="smart">Smart</option>
                </select>
              </label>
              <label>
                Max concurrency
                <input id="setMaxConc" type="number" value={settings.maxConc} onChange={(e) => setSettings({ ...settings, maxConc: parseInt(e.target.value) || 4 })} />
              </label>
              <label className="full">
                Custom providers (JSON)
                <textarea id="setCustomProviders" value={settings.customProviders} onChange={(e) => setSettings({ ...settings, customProviders: e.target.value })} />
              </label>
              <label>
                NSFW consent
                <select id="setAge" value={String(settings.nsfwConsent)} onChange={(e) => setSettings({ ...settings, nsfwConsent: e.target.value === 'true' })}>
                  <option value="false">No</option>
                  <option value="true">Yes</option>
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
              <button className="btn ghost" onClick={() => {
                const data = { version: 1, favorites, notes, exportedAt: new Date().toISOString() };
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'sora-vault.json';
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
              }}>
                Export vault
              </button>
              <button className="btn ghost" onClick={() => fileInputRef.current?.click()}>
                Import vault
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files && e.target.files[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    try {
                      const data = JSON.parse(String(reader.result || '{}'));
                      if (Array.isArray(data.favorites)) setFavorites(data.favorites);
                      if (data.notes && typeof data.notes === 'object') setNotes(data.notes);
                      setStatus('Vault imported');
                    } catch {
                      setStatus('Import failed');
                    }
                  };
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
              <button className="btn" onClick={saveSettingsNow}>
                Save
              </button>
              <button className="btn ghost" onClick={() => setSettingsOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dashboard modal */}
      {dashboardOpen && (
        <div className="modal-backdrop open" id="dashboardBackdrop" role="dialog" aria-modal="true" aria-label="Dashboard" onClick={(e) => { if ((e.target as HTMLElement).id === 'dashboardBackdrop') setDashboardOpen(false); }}>
                     <div className="modal" id="dashboardModal">
            <h2>Dashboard</h2>
            <div className="dash-stats">
              <div className="dash-stat">
                <div className="label">Total images</div>
                <div className="value">{currentImages.length}</div>
              </div>
              <div className="dash-stat">
                <div className="label">Favorites</div>
                <div className="value">{favorites.length}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
              <button className="btn ghost" onClick={() => setDashboardOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pulse panel */}
      <div className="pulse-panel" id="pulsePanel" style={{ display: 'none' }}>
        <h3 style={{ margin: 0, fontSize: '.9rem' }}>Pulse</h3>
        <div className="waveform" id="waveform">
          {waveBars.map((v, i) => (
            <span key={i} style={{ height: v * 100 + '%' }}></span>
          ))}
        </div>
        <div id="pulseRows"></div>
      </div>

      {/* Age gate */}
      <div className="agegate" id="ageGate">
        <div className="box">
          <h2>Age Verification</h2>
          <p style={{ color: 'var(--muted)' }}>NSFW content may appear. Confirm 18+.</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12 }}>
            <button className="btn" onClick={() => { setSettings({ ...settings, nsfwConsent: true }); saveSettings({ ...settings, nsfwConsent: true }); }}>
              I am 18+
            </button>
            <button className="btn ghost" onClick={() => setNsfwToggle(false)}>
              Under 18
            </button>
          </div>
        </div>
      </div>

      <div className={`loading-bar ${loading ? 'active' : ''}`} id="loadingBar">
        <span></span>
      </div>
      <div className="toast-container" id="toasts"></div>
    </div>
  );
}
