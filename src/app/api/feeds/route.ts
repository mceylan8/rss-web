/* eslint-disable @typescript-eslint/no-explicit-any */
import 'server-only';
import { NextResponse } from 'next/server';
import Parser from 'rss-parser';

export const runtime = 'nodejs';
export const revalidate = 60;

type Item = {
  id: string;
  title: string;
  link: string;
  isoDate?: string;
  pubDate?: string;
  source: string;
  image?: string | null;
  content?: string;
  summary?: string; // <- neu: plain text
};

const FEEDS: { url: string; name: string }[] = [
  { url: 'https://mashable.com/feed/', name: 'Mashable' },
  { url: 'https://www.theverge.com/rss/index.xml', name: 'The Verge' },
  { url: 'https://www.reddit.com/r/programming/.rss', name: 'r/programming' },
  // …kannst du beliebig erweitern (nimm nach Möglichkeit https)
];

const parser = new Parser<any, any>({ timeout: 15000 });

/* ---- Utils ---- */
function firstImgFromHtml(html?: string): string | null {
  if (!html) return null;
  const m = html.match(/<img[^>]+src=["']([^"'>]+)["']/i);
  return m ? m[1] : null;
}

// manche Feeds liefern media:thumbnail / media:content
function extractImageFromItem(it: any): string | null {
  // enclosure
  const enc = it.enclosure?.url || it.enclosure?.url?.href;
  if (enc) return enc;

  // media:content
  const mc = it['media:content'];
  if (mc) {
    if (Array.isArray(mc)) {
      const url = mc[0]?.$?.url || mc[0]?.url;
      if (url) return url;
    } else {
      const url = mc?.$?.url || mc?.url;
      if (url) return url;
    }
  }

  // media:thumbnail
  const mt = it['media:thumbnail'];
  if (mt) {
    if (Array.isArray(mt)) {
      const url = mt[0]?.$?.url || mt[0]?.url;
      if (url) return url;
    } else {
      const url = mt?.$?.url || mt?.url;
      if (url) return url;
    }
  }

  // content HTML / content:encoded
  const html = it['content:encoded'] || it.content || '';
  const fromHtml = firstImgFromHtml(html);
  if (fromHtml) return fromHtml;

  // summary HTML (Fallback)
  const fromSummary = firstImgFromHtml(it.summary);
  if (fromSummary) return fromSummary;

  return null;
}

function stripHtmlToText(html: string): string {
  if (!html) return '';
  const noTags = html.replace(/<[^>]*>/g, ' ');
  // mini-entity-decodes
  return noTags
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeSummary(it: any): string {
  const src =
    it.summary ||
    it.contentSnippet ||
    it['content:encoded'] ||
    it.content ||
    '';
  const text = stripHtmlToText(src);
  const max = 200;
  return text.length > max ? text.slice(0, max).trim() + '…' : text;
}

function normalize(items: any[], source: string): Item[] {
  return (items || [])
    .map((it: any) => {
      const image = extractImageFromItem(it);
      const html = it['content:encoded'] || it.content || '';
      return {
        id:
          it.guid ||
          it.id ||
          it.link ||
          `${source}-${it.title}-${it.isoDate || it.pubDate || ''}`,
        title: it.title ?? '(ohne Titel)',
        link: it.link,
        isoDate: it.isoDate,
        pubDate: it.pubDate,
        source,
        image,
        content: html,
        summary: makeSummary(it),
      } as Item;
    })
    .filter((x) => !!x.link);
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const feedsParam = url.searchParams.get('feeds');
    const feedList = feedsParam
      ? feedsParam
          .split(',')
          .map((u, i) => ({ url: u.trim(), name: `Feed ${i + 1}` }))
          .filter((f) => !!f.url)
      : FEEDS;

    const results = await Promise.allSettled(
      feedList.map(async (f) => {
        const res = await fetch(f.url, {
          cache: 'no-store',
          headers: {
            'User-Agent': 'RSS-Web-Reader (Node)',
            Accept:
              'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9,*/*;q=0.8',
          },
        });
        if (!res.ok) throw new Error(`${f.name}: HTTP ${res.status}`);
        const xml = await res.text();
        const feed = await parser.parseString(xml);
        return normalize(feed.items, f.name || feed.title || 'Unbekannt');
      })
    );

    const okLists = results
      .filter(r => r.status === 'fulfilled')
      .map((r: any) => r.value as Item[]);

    const flat = okLists.flat();

    // Dedupe by link
    const seen = new Set<string>();
    const deduped: Item[] = [];
    for (const it of flat) {
      if (!seen.has(it.link)) { seen.add(it.link); deduped.push(it); }
    }

    // Sort desc by date
    deduped.sort((a, b) => {
      const da = Date.parse(a.isoDate || a.pubDate || '') || 0;
      const db = Date.parse(b.isoDate || b.pubDate || '') || 0;
      return db - da;
    });

    return NextResponse.json({ items: deduped, count: deduped.length }, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' }
    });
  } catch (err: any) {
    console.error('API /api/feeds fatal:', err);
    return NextResponse.json({ error: err?.message ?? 'Feed-Parsing fehlgeschlagen' }, { status: 500 });
  }
}
