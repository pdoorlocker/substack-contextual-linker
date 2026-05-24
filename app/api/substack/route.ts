import { NextResponse } from 'next/server';
import Parser from 'rss-parser';
import TurndownService from 'turndown';

const parser = new Parser();
const turndownService = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '*',
  codeBlockStyle: 'fenced'
});

// Rule to STRIP Substack widgets during import
turndownService.addRule('stripWidgets', {
  filter: (node) => {
    const el = node as HTMLElement;
    const className = el.getAttribute('class') || '';
    const tag = el.tagName?.toLowerCase();
    const imageTags = new Set(['a', 'img', 'figure', 'picture', 'source']);
    const hasDataAttrs = el.hasAttribute('data-attrs') && !imageTags.has(tag || '');
    const hasComponentName = el.hasAttribute('data-component-name') && !imageTags.has(tag || '');

    return (
      className.includes('subscribe') ||
      className.includes('button-wrapper') ||
      className.includes('subscription-widget') ||
      hasDataAttrs ||
      hasComponentName ||
      className.includes('post-footer') ||
      className.includes('comments-section') ||
      className.includes('post-header')
    );
  },
  replacement: () => ''
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const domain = searchParams.get('domain');
  const mode = searchParams.get('mode') || 'list'; // 'list' or 'content'
  const url = searchParams.get('url');

  if (!domain && mode === 'list') {
    return NextResponse.json({ error: 'Domain is required' }, { status: 400 });
  }

  if (mode === 'content' && !url) {
    return NextResponse.json({ error: 'URL is required' }, { status: 400 });
  }

  // Clean domain: remove https://, http://, and trailing slashes
  let cleanDomain = domain?.replace(/^https?:\/\//, '').replace(/\/$/, '') || '';
  if (cleanDomain && !cleanDomain.includes('.')) {
    cleanDomain = `${cleanDomain}.substack.com`;
  }

  if (mode === 'content' && url) {
    try {
      const response = await fetch(url);
      const html = await response.text();

      // Substack usually puts the main content in a div with class "available-content" or "body"
      const startMarkers = [
        /<div[^>]*class="[^"]*available-content[^"]*"[^>]*>/i,
        /<div[^>]*class="[^"]*body[^"]*body-content[^"]*"[^>]*>/i,
        /<article[^>]*>/i
      ];

      let rawContent = html;
      let foundStart = false;
      let startIndex = 0;

      for (const marker of startMarkers) {
        const match = html.match(marker);
        if (match) {
          startIndex = match.index!;
          rawContent = html.substring(startIndex);
          foundStart = true;
          break;
        }
      }

      // If we found a start, find a reasonable end marker
      if (foundStart) {
        const endMarkers = [
          /<div[^>]*class="[^"]*post-footer[^"]*"/i,
          /<section[^>]*class="[^"]*comments[^"]*"/i,
          /<div[^>]*class="[^"]*comments-section[^"]*"/i,
          /<\/article>/i
        ];

        let minEndIndex = html.length;

        for (const marker of endMarkers) {
          const match = html.substring(startIndex).match(marker);
          if (match && (startIndex + match.index!) < minEndIndex) {
            minEndIndex = startIndex + match.index!;
          }
        }

        rawContent = html.substring(startIndex, minEndIndex);
      }

      // 1. NORMALIZE: Do this first to ensure straight quotes for all regex matching
      rawContent = rawContent
        .replace(/[\u201C\u201D\u201F\u2033\u2036]/g, '"') // Double smart quotes
        .replace(/[\u2018\u2019\u201B\u2032\u2035]/g, "'") // Single smart quotes
        .trim();

      // 2. STRIP WRAPPER: Remove the opening class="available-content" or article tag
      // Use [\s\S]*? to handle any potential newlines within the tag itself
      const wrapperRegex = /^<([a-z0-9]+)[\s\S]*?(available-content|available_content|post-content|post|article)[\s\S]*?>/i;
      const match = rawContent.match(wrapperRegex);
      if (match) {
        const fullTag = match[0];
        const tagName = match[1];
        rawContent = rawContent.substring(fullTag.length).trim();

        // Remove the corresponding closing tag at the very end
        const closingTag = `</${tagName}>`;
        if (rawContent.toLowerCase().endsWith(closingTag)) {
          rawContent = rawContent.slice(0, -closingTag.length).trim();
        }
      }

      // 3. CONVERT: Use Turndown
      let content = turndownService.turndown(rawContent);

      // 4. CLEANUP: Surgical whitespace
      const lines = content.split('\n');
      const cleanedLines = lines.map(line => {
        const trimmed = line.trim();
        // Skip lines that look like HTML tags or components
        if (trimmed.startsWith('<') || trimmed.includes('data-attrs') || trimmed.includes('data-component')) {
          return line;
        }
        return line.replace(/[ \t]+/g, ' ');
      });

      content = cleanedLines.join('\n');
      content = content.replace(/\n{3,}/g, '\n\n').trim();

      return NextResponse.json({ content });
    } catch (error: any) {
      return NextResponse.json({ error: `Failed to fetch content: ${error.message}` }, { status: 500 });
    }
  }

  // mode === 'list'
  try {
    // We try to fetch from the archive API which allows more items
    // Substack's internal API: /api/v1/archive?sort=new&search=&offset=0&limit=100
    let allArticles: any[] = [];
    let offset = 0;
    const limit = 100;
    const maxPosts = 500; // Safety limit to avoid infinite loops or massive payloads

    while (allArticles.length < maxPosts) {
      // Substack API often defaults to 20 items if limit is not specified or too high
      // We'll use a smaller limit to be safe and reliable with pagination
      const currentLimit = 20;
      const archiveUrl = `https://${cleanDomain}/api/v1/archive?sort=new&search=&offset=${offset}&limit=${currentLimit}`;
      const response = await fetch(archiveUrl);

      if (!response.ok) break;

      const text = await response.text();
      if (!text) break;

      let posts;
      try {
        posts = JSON.parse(text);
      } catch (e) {
        console.error('Failed to parse archive JSON', e);
        break;
      }

      if (!posts || !Array.isArray(posts) || posts.length === 0) break;

      const mapped = posts.map((item: any) => ({
        id: item.id?.toString() || item.uuid,
        title: item.title || 'Untitled',
        url: item.canonical_url || '',
        content: item.description || item.subtitle || item.post_excerpt || '',
        pubDate: item.post_date || item.published_at || '',
      }));

      allArticles = [...allArticles, ...mapped];

      // Increment offset by the actual number of posts received
      offset += posts.length;

      // If we got fewer than we asked for, we've reached the end
      if (posts.length < currentLimit) break;
    }

    if (allArticles.length > 0) {
      return NextResponse.json({
        title: cleanDomain,
        articles: allArticles,
      });
    }

    // Fallback to RSS if API fails or returns nothing
    const rssUrl = `https://${cleanDomain}/feed`;
    const feed = await parser.parseURL(rssUrl);
    const articles = feed.items.map((item) => ({
      id: item.guid || item.link || Math.random().toString(36).substring(7),
      title: item.title || 'Untitled',
      url: item.link || '',
      content: item.contentSnippet || item.content || '',
      pubDate: item.pubDate || '',
    }));

    return NextResponse.json({
      title: feed.title,
      articles,
    });
  } catch (error: any) {
    console.error('Substack Fetch Error:', error);
    return NextResponse.json(
      { error: `Failed to fetch Substack archive: ${error.message}` },
      { status: 500 }
    );
  }
}
