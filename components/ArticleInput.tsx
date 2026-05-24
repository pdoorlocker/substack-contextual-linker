'use client';

import React from 'react';
import { FileText, Trash2, BookOpen } from 'lucide-react';
import TurndownService from 'turndown';

interface ArticleInputProps {
  value: string;
  onChange: (value: string) => void;
  isLoading: boolean;
}

const turndownService = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '*',
  codeBlockStyle: 'fenced'
});

// Rule to STRIP Substack widgets during import/paste
// This fulfills the "parse out the subscribe buttons" request at the point of entry
turndownService.addRule('stripWidgets', {
  filter: (node) => {
    const el = node as HTMLElement;
    const className = el.getAttribute('class') || '';
    const tag = el.tagName?.toLowerCase();
    const hasDataAttrs = el.hasAttribute('data-attrs') && tag !== 'a';
    const hasComponentName = el.hasAttribute('data-component-name') && tag !== 'a';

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

export default function ArticleInput({ value, onChange, isLoading }: ArticleInputProps) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const handlePaste = (e: React.ClipboardEvent) => {
    const html = e.clipboardData.getData('text/html');
    if (html) {
      e.preventDefault();
      try {
        // 1. Normalize ALL variations of smart quotes
        let cleanHtml = html
          .replace(/[\u201C\u201D\u201F\u2033\u2036]/g, '"')
          .replace(/[\u2018\u2019\u201B\u2032\u2035]/g, "'");

        // 2. Aggressively strip outer wrappers
        const wrapperRegex = /^<([a-z0-9]+)[\s\S]*?(available-content|available_content|article|post-content|article-body)[\s\S]*?>([\s\S]*?)<\/\1>$/i;
        const match = cleanHtml.trim().match(wrapperRegex);
        if (match) {
          cleanHtml = match[3].trim();
        } else {
          const firstTagRegex = /^<(div|article)[\s\S]*?(available-content|available_content|post-content|post|article|article-body)[\s\S]*?>/i;
          const firstMatch = cleanHtml.trim().match(firstTagRegex);
          if (firstMatch) {
            const tagName = firstMatch[1];
            cleanHtml = cleanHtml.trim().replace(firstTagRegex, '').trim();
            const closingTag = new RegExp(`</${tagName}>$`, 'i');
            cleanHtml = cleanHtml.replace(closingTag, '').trim();
          }
        }

        const markdown = turndownService.turndown(cleanHtml).trim();
        onChange(markdown);
      } catch (err) {
        console.error('Paste error:', err);
        const text = e.clipboardData.getData('text/plain');
        onChange(text.trim());
      }
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-800 tracking-tight uppercase">Source Material</h2>
        </div>
      </div>

      <div className="flex-1 relative flex flex-col p-6">
        <div className="flex items-center gap-2 mb-3 text-slate-400 font-medium text-xs uppercase tracking-widest pl-1">
          <FileText size={14} />
          <span>Article Content (Markdown)</span>
        </div>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={handlePaste}
          disabled={isLoading}
          placeholder="Paste your Substack article here (HTML or Text)..."
          className="flex-1 w-full p-6 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all duration-300 font-mono text-sm leading-relaxed text-slate-700 resize-none shadow-inner"
        />

        <div className="absolute bottom-10 right-10 flex gap-2">
          {value && (
            <button
              onClick={() => onChange('')}
              className="p-3 bg-white text-slate-400 hover:text-rose-500 rounded-xl shadow-lg border border-slate-100 transition-all hover:-translate-y-1 active:scale-95 group"
              title="Clear Content"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
