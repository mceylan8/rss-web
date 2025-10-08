'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import React from 'react';
import './globals.css';

type Item = {
  id: string;
  title: string;
  link: string;
  isoDate?: string;
  pubDate?: string;
  source: string;
  image?: string | null;
  content?: string;
  summary?: string;
};

// 👉 Kategorien → Liste von Feed-URLs (HTTPS bevorzugt)
const CATEGORIES: Record<string, string[]> = {
  All: [
    'http://mashable.com/feed/',
    'https://www.theverge.com/rss/index.xml',
    'https://www.reddit.com/r/programming/.rss',
  ],
  News: [
    'https://rss.cnn.com/rss/cnn_topstories.rss',
    'https://feeds.bbci.co.uk/news/world/rss.xml',
    'https://www.vox.com/rss/index.xml',
    'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
  ],
  Sports: [
    'https://www.espn.com/espn/rss/news',
    'https://feeds.bbci.co.uk/sport/rss.xml?edition=int',
    'https://sports.yahoo.com/rss',
    'https://www.cbssports.com/rss/headlines/',
  ],
  Technology: [
    'https://techcrunch.com/feed/',
    'https://www.wired.com/feed/rss',
    'https://www.engadget.com/rss.xml',
    'https://gizmodo.com/rss',
    'https://lifehacker.com/rss',
  ],
  Business: [
    'https://fortune.com/feed',
    'https://feeds2.feedburner.com/businessinsider',
    'https://www.economist.com/latest/rss',
    'https://www.mckinsey.com/insights/rss.aspx',
  ],
  Politics: [
    'https://www.politico.com/rss/politics.xml',
    'https://rss.cnn.com/rss/cnn_allpolitics.rss',
    'https://feeds.foxnews.com/foxnews/politics',
    'https://www.thenation.com/feed/?post_type=article',
  ],
  Gaming: [
    'https://www.gamespot.com/feeds/mashup/',
    'https://www.polygon.com/rss/index.xml',
    'https://www.rockpapershotgun.com/feed',
    'https://kotaku.com/rss',
  ],
};

export default function Page() {
  const [items, setItems] = React.useState<Item[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [q, setQ] = React.useState('');
  const [source, setSource] = React.useState<string>('all');
  const [selectedCat, setSelectedCat] = React.useState<keyof typeof CATEGORIES>('All');
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  const load = React.useCallback(async (feeds?: string[]) => {
    setLoading(true);
    setError(null);
    try {
      const qs = feeds && feeds.length
        ? `?feeds=${encodeURIComponent(feeds.join(','))}`
        : '';
      const res = await fetch(`/api/feeds${qs}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setItems(data.items || []);
    } catch (e: any) {
      setError(e?.message || 'Fehler beim Laden');
    } finally {
      setLoading(false);
    }
  }, []);

  // initial
  React.useEffect(() => { load(CATEGORIES[selectedCat]); }, [load, selectedCat]);

  const sources = React.useMemo(() => {
    const s = new Set(items.map((i) => i.source));
    return ['all', ...Array.from(s)];
  }, [items]);

  const shown = items.filter((it) => {
    const matchesQ = !q
      || it.title.toLowerCase().includes(q.toLowerCase())
      || (it.summary ?? '').toLowerCase().includes(q.toLowerCase());
    const matchesSrc = source === 'all' || it.source === source;
    return matchesQ && matchesSrc;
  });

  // Fallback: Favicon aus Domain
  const faviconFromLink = (link?: string) => {
    try {
      if (!link) return null;
      const host = new URL(link).hostname;
      return `https://www.google.com/s2/favicons?domain=${host}&sz=128`;
    } catch { return null; }
  };

  const extractImage = (html?: string) => {
    if (!html) return null;
    const match = html.match(/<img[^>]+src=["']([^"'>]+)["']/i);
    return match ? match[1] : null;
  };

  const hostLabel = (it: Item) => {
    try {
      const host = new URL(it.link).hostname.replace(/^www\./, '');
      // Falls API "Feed 1/2" liefert, nimm Host als Label
      if (!it.source || it.source.startsWith('Feed ')) return host;
      return it.source;
    } catch {
      return it.source || 'Unbekannt';
    }
  };

  const onPickCategory = (cat: keyof typeof CATEGORIES) => {
    setExpandedId(null);
    setSelectedCat(cat);
    load(CATEGORIES[cat]);
  };

  const toggleExpanded = (id: string) => {
    setExpandedId((cur) => (cur === id ? null : id));
  };

  return (
    <main className="layout">
      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="sidebar-header">Kategorien</div>
        <nav className="sidebar-nav">
          {Object.keys(CATEGORIES).map((cat) => (
            <button
              key={cat}
              className={`side-link ${selectedCat === cat ? 'active' : ''}`}
              onClick={() => onPickCategory(cat as keyof typeof CATEGORIES)}
            >
              {cat}
            </button>
          ))}
        </nav>

        <div className="sidebar-sub">
          <div className="label">Quelle filtern</div>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="source-select"
          >
            {sources.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </aside>

      {/* CONTENT */}
      <section className="content">
        {/* Topbar mit Suche & Refresh */}
        <header className="topbar">
          <h1 className="app-title">RSS Web Reader - For easy Reading</h1>
          <input
            placeholder="Suche im Titel/Teaser…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="search"
          />
          <button onClick={() => load(CATEGORIES[selectedCat])} className="btn">
            Aktualisieren
          </button>
        </header>

        {loading && <p className="center">Lade Feeds…</p>}
        {error && <p className="center error">Fehler: {error}</p>}
        {!loading && !error && shown.length === 0 && (
          <p className="center">Keine Einträge gefunden.</p>
        )}

        <div className="cards-wrapper">
          {shown.map((it) => {
            const img =
              it.image ||
              extractImage(it.content) ||
              extractImage(it.summary) ||
              faviconFromLink(it.link) ||
              '/placeholder.jpg';

            const dateStr = new Date(
              it.isoDate || it.pubDate || Date.now()
            ).toLocaleDateString();

            const isOpen = expandedId === it.id;

            return (
              <div
                key={it.id}
                className={`card ${isOpen ? 'expanded' : ''}`}
                style={{ ['--bg-img' as any]: `url(${img})` }}
                role="button"
                tabIndex={0}
                onClick={() => toggleExpanded(it.id)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggleExpanded(it.id)}
                title="Klicken zum Aufklappen"
              >
                <div className="date">{dateStr}</div>

                <h1 className="title" title={it.title}>{it.title}</h1>

                {/* ausfahrendes Summary-Panel */}
                {it.summary && (
                  <div className="summary-panel" aria-hidden={!isOpen}>
                    <p>{it.summary}</p>
                    <a
                      className="open-btn"
                      href={it.link}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title="Artikel öffnen"
                    >
                      Lesen ↗
                    </a>
                  </div>
                )}

                {/* Tag unten links */}
                <div className="tags">
                  <div className="tag">{hostLabel(it)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
