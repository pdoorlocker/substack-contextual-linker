'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Copy, Sparkles, Check, RefreshCw, ExternalLink, ChevronDown } from 'lucide-react';
import { marked } from 'marked';
import rehypeRaw from 'rehype-raw';
import remarkGfm from 'remark-gfm';

interface ResultViewProps {
  content: string;
  onReset: () => void;
  dashboardUrl?: string;
}

interface TextSection {
  type: 'text';
  content: string;
}

interface ImageSection {
  type: 'image';
  src: string;
  alt: string;
}

type Section = TextSection | ImageSection;

const WIDGET_REGEX = /<(div|a|section)[^>]*?(class="[^"]*subscription-widget-wrap-editor[^"]*"|data-attrs=|data-component-name=)[\s\S]*?<!-- \[SUBSTACK_WIDGET_END\] -->/g;

// Match linked images  [\n![alt](src "title")\n](href)  or simple images  ![alt](src)
const IMAGE_RE = /\[\s*!\[[^\]]*\]\([^)]+\)\s*\]\([^)]+\)|!\[[^\]]*\]\([^)]+\)/gs;

function splitAtImages(content: string): Section[] {
  const sections: Section[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(IMAGE_RE.source, IMAGE_RE.flags);

  while ((match = re.exec(content)) !== null) {
    const textBefore = content.slice(lastIndex, match.index).trim();
    if (textBefore) sections.push({ type: 'text', content: textBefore });

    // Extract image src — stop before any space/quote (handles  url "title"  form)
    const srcMatch = match[0].match(/!\[[^\]]*\]\(([^)\s"']+)/);
    const src = srcMatch?.[1] ?? '';
    const altMatch = match[0].match(/!\[([^\]]*)\]/);
    const alt = altMatch?.[1] ?? '';

    if (src) sections.push({ type: 'image', src, alt });
    lastIndex = match.index + match[0].length;
  }

  const remaining = content.slice(lastIndex).trim();
  if (remaining) sections.push({ type: 'text', content: remaining });

  return sections;
}

async function buildCopyHtml(markdownContent: string): Promise<{ html: string; plain: string }> {
  const plain = markdownContent.replace(WIDGET_REGEX, '').trim();
  const parsed = await marked.parse(plain, { gfm: true });
  // Strip any stray image tags — text sections are image-free by definition
  const noImages = parsed
    .replace(/<figure[\s\S]*?<\/figure>/gi, '')
    .replace(/<img[^>]*\/?>/gi, '');
  const html = `<meta charset="utf-8"><div data-pm-slice="1 1 []" class="article-body">${noImages.trim()}</div>`;
  return { html, plain };
}

const PROSE = 'prose prose-slate max-w-none prose-headings:font-bold prose-headings:text-slate-900 prose-p:text-slate-700 prose-p:leading-relaxed prose-a:text-indigo-600 prose-a:font-medium';

export default function ResultView({ content, onReset, dashboardUrl }: ResultViewProps) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  if (!content) return null;

  const sections = splitAtImages(content);
  const hasImages = sections.some(s => s.type === 'image');
  const imageCount = sections.filter(s => s.type === 'image').length;

  const doCopy = async (markdownContent: string, idx: number) => {
    try {
      const { html, plain } = await buildCopyHtml(markdownContent);
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      })]);
    } catch {
      const plain = markdownContent.replace(WIDGET_REGEX, '').trim();
      await navigator.clipboard.writeText(plain);
    }
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-600 shadow-lg shadow-indigo-200">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <h2 className="text-sm font-semibold text-slate-800 tracking-tight uppercase">Processed Content</h2>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onReset}
            className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium text-slate-600 border border-slate-200 hover:bg-white hover:border-slate-300 transition-all active:scale-95"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Reset</span>
          </button>

          {dashboardUrl && (
            <a
              href={dashboardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium text-indigo-600 border border-indigo-200 hover:bg-indigo-50 hover:border-indigo-300 transition-all active:scale-95"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open in Substack</span>
            </a>
          )}

          {/* Single copy button only when there are no images */}
          {!hasImages && (
            <button
              onClick={() => doCopy(content, -1)}
              className={`
                flex items-center gap-2 px-6 py-2 rounded-full text-sm font-medium transition-all duration-300
                ${copiedIndex === -1
                  ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                  : 'bg-indigo-600 text-white shadow-lg shadow-indigo-200 hover:shadow-indigo-300 hover:-translate-y-0.5 active:scale-95'}
              `}
            >
              {copiedIndex === -1 ? (
                <><Check className="w-4 h-4" /><span>Copied!</span></>
              ) : (
                <><Copy className="w-4 h-4" /><span>Copy for Substack</span></>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto p-6 bg-slate-50/30">
        {hasImages ? (
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="flex items-center gap-2 px-4 py-3 bg-indigo-50 border border-indigo-100 rounded-xl text-xs text-indigo-700">
              <span>
                This article has <strong>{imageCount} image{imageCount > 1 ? 's' : ''}</strong>.
                Copy each section into Substack in order, re-inserting images between them.
              </span>
            </div>

            {sections.map((section, i) => {
              if (section.type === 'image') {
                return (
                  <div key={i} className="flex flex-col items-center gap-3 py-4 px-6 bg-amber-50 border border-dashed border-amber-300 rounded-2xl">
                    <p className="text-xs font-semibold text-amber-600 uppercase tracking-wider">Re-insert image here in Substack</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={section.src}
                      alt={section.alt}
                      className="max-h-48 max-w-full rounded-lg object-contain"
                    />
                    {section.alt && (
                      <p className="text-xs text-amber-500 italic truncate max-w-full">{section.alt}</p>
                    )}
                  </div>
                );
              }

              const sectionNumber = sections.slice(0, i + 1).filter(s => s.type === 'text').length;
              const totalTextSections = sections.filter(s => s.type === 'text').length;
              const isCopied = copiedIndex === i;
              const nextTextIdx = sections.findIndex((s, j) => j > i && s.type === 'text');

              return (
                <div key={i} className="flex items-stretch gap-3">
                  <div id={`result-section-${i}`} className="flex-1 min-w-0 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-3 bg-slate-50 border-b border-slate-100">
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        Section {sectionNumber} of {totalTextSections}
                      </span>
                      <button
                        onClick={() => doCopy((section as TextSection).content, i)}
                        className={`
                          flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-300
                          ${isCopied
                            ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                            : 'bg-indigo-600 text-white shadow-md shadow-indigo-200 hover:-translate-y-0.5 active:scale-95'}
                        `}
                      >
                        {isCopied ? (
                          <><Check className="w-3 h-3" /><span>Copied!</span></>
                        ) : (
                          <><Copy className="w-3 h-3" /><span>Copy for Substack</span></>
                        )}
                      </button>
                    </div>
                    <div className={`p-6 ${PROSE}`}>
                      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
                        {(section as TextSection).content}
                      </ReactMarkdown>
                    </div>
                  </div>

                  {/* Side column — spacer pushes button to bottom so sticky top engages while scrolling */}
                  <div className="w-8 flex-shrink-0 flex flex-col">
                    <div className="flex-1" />
                    {nextTextIdx !== -1 && (
                      <div className="sticky top-[calc(50vh_-_1rem)] mb-2">
                        <button
                          onClick={() => document.getElementById(`result-section-${nextTextIdx}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                          title="Jump to next section"
                          className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-full shadow-sm text-slate-400 hover:text-indigo-600 hover:border-indigo-300 hover:shadow-md transition-all active:scale-95"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* No images — original single-section layout */
          <div className="max-w-3xl mx-auto bg-white p-8 sm:p-12 rounded-2xl shadow-sm border border-slate-100 min-h-full">
            <div className={`${PROSE} prose-img:rounded-2xl`}>
              <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
                {content}
              </ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
