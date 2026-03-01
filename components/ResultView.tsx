'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Copy, Sparkles, Check, RefreshCw } from 'lucide-react';
import { marked } from 'marked';
import rehypeRaw from 'rehype-raw';
import remarkGfm from 'remark-gfm';

interface ResultViewProps {
  content: string;
  onReset: () => void;
}

export default function ResultView({ content, onReset }: ResultViewProps) {
  const [copiedType, setCopiedType] = useState<'rich' | null>(null);

  if (!content) return null;

  const copyRichText = async () => {
    try {
      // 1. STRIP WIDGETS: Remove Substack's complex widget blocks entirely
      const widgetRegex = /<(div|a|section)[^>]*?(class="[^"]*subscription-widget-wrap-editor[^"]*"|data-attrs=|data-component-name=)[\s\S]*?<!-- \[SUBSTACK_WIDGET_END\] -->/g;
      const cleanContent = content.replace(widgetRegex, '').trim();

      // 2. PARSE: Standard GFM parsing
      const html = await marked.parse(cleanContent, { gfm: true });

      // 3. PAYLOAD: Clean HTML fragment with UTF-8 and ProseMirror slice hint
      // This is the "faithfully paste" part.
      const finalHtml = `<meta charset="utf-8"><div data-pm-slice="1 1 []" class="article-body">${html.trim()}</div>`;

      const blob = new Blob([finalHtml], { type: 'text/html' });
      const textBlob = new Blob([cleanContent], { type: 'text/plain' });

      const data = [new ClipboardItem({
        'text/html': blob,
        'text/plain': textBlob
      })];

      await navigator.clipboard.write(data);
      setCopiedType('rich');
      setTimeout(() => setCopiedType(null), 2000);
    } catch (err) {
      console.error('Failed to copy rich text:', err);
      const widgetRegex = /<(div|a|section)[^>]*?(class="[^"]*subscription-widget-wrap-editor[^"]*"|data-attrs=|data-component-name=)[\s\S]*?<!-- \[SUBSTACK_WIDGET_END\] -->/g;
      await navigator.clipboard.writeText(content.replace(widgetRegex, '').trim());
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
      {/* Header with improved buttons */}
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

          <button
            onClick={copyRichText}
            className={`
              flex items-center gap-2 px-6 py-2 rounded-full text-sm font-medium transition-all duration-300
              ${copiedType === 'rich'
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                : 'bg-indigo-600 text-white shadow-lg shadow-indigo-200 hover:shadow-indigo-300 hover:-translate-y-0.5 active:scale-95'}
            `}
          >
            {copiedType === 'rich' ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy for Substack</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto p-10 bg-slate-50/30">
        <div className="max-w-3xl mx-auto bg-white p-8 sm:p-12 rounded-2xl shadow-sm border border-slate-100 min-h-full">
          <div className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:text-slate-900 prose-p:text-slate-700 prose-p:leading-relaxed prose-a:text-indigo-600 prose-a:font-medium prose-img:rounded-2xl">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeRaw]}
            >
              {content}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    </div>
  );
}
