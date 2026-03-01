'use client';

import React, { useState, useEffect } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import { Sparkles, Loader2, AlertCircle, Info, BookOpen, ArrowRight, Link as LinkIcon, ExternalLink } from 'lucide-react';
import { marked } from 'marked';
import ArticleInput from '@/components/ArticleInput';
import ReferenceList, { ReferenceArticle } from '@/components/ReferenceList';
import ResultView from '@/components/ResultView';
import DomainInput from '@/components/DomainInput';
import LinkReviewer, { LinkSuggestion } from '@/components/LinkReviewer';

const SYSTEM_INSTRUCTION = `You are a world-class Substack SEO and editorial expert. Your goal is to analyze a provided article and suggest internal links to other articles from the same Substack.

The article text contains existing links in Markdown format: [text](url). It may also contain raw HTML fragments.

TASKS:
1. SEO ANALYSIS: Briefly analyze the current internal linking strategy. Are the links relevant? Is the anchor text descriptive?
2. EXISTING LINKS: Identify and list all existing internal links.
3. SUGGESTIONS: Identify new phrases in the text that would make perfect anchor text for the reference articles provided.

RULES:
1. CONTEXTUAL RELEVANCE: Only suggest a link if it truly adds value or context to the reader.
2. NATURAL ANCHORS: Use existing phrases from the text.
3. SEO BEST PRACTICES: Ensure anchor text is descriptive.
4. LIMIT: Suggest 2-5 high-quality new links.
5. NO DUPLICATES: Do not suggest a link to an article that is already linked in the text.
6. NO HALLUCINATIONS: Only use the provided reference articles for suggestions.
7. NO SELF-LINKS: Do not suggest a link to the current article (URL: {currentUrl}). This is a critical rule.
8. LINK DENSITY: Consider the existing link density. If the article already has many internal links (more than 1 per 100 words), be extremely selective. If it has very few, you can be more generous.
9. PRESERVE HTML: Do not suggest links inside raw HTML tags. Only suggest links for plain text content.

OUTPUT FORMAT:
You must return a JSON object with:
- "seoAnalysis": a string summarizing the current linking strategy
- "existingLinks": an array of objects with { "text": string, "url": string }
- "suggestions": an array of objects with:
  - "id": a unique string
  - "originalText": the EXACT phrase from the article to be turned into a link
  - "suggestedUrl": the URL of the reference article
  - "suggestedTitle": the title of the reference article
  - "reason": a brief explanation of why this link is relevant here

REFERENCE ARTICLES:
{references}

CURRENT ARTICLE URL: 
{currentUrl}

ARTICLE TO PROCESS:
{article}`;

export default function SubstackLinkerPage() {
  const [step, setStep] = useState<'import' | 'select' | 'review'>('import');
  const [article, setArticle] = useState('');
  const [references, setReferences] = useState<ReferenceArticle[]>([]);
  const [suggestions, setSuggestions] = useState<LinkSuggestion[]>([]);
  const [existingLinks, setExistingLinks] = useState<{ text: string, url: string }[]>([]);
  const [seoAnalysis, setSeoAnalysis] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [fetchedArticles, setFetchedArticles] = useState<any[]>([]);
  const [selectedArticle, setSelectedArticle] = useState<any | null>(null);
  const [domainInfo, setDomainInfo] = useState<{ title?: string; description?: string; subdomain?: string } | null>(null);

  // Load references from local storage on mount
  useEffect(() => {
    const saved = localStorage.getItem('substack_references');
    if (saved) {
      try {
        setReferences(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to load references', e);
      }
    }
  }, []);

  // Save references to local storage
  useEffect(() => {
    localStorage.setItem('substack_references', JSON.stringify(references));
  }, [references]);

  const addReference = (ref: Omit<ReferenceArticle, 'id'>) => {
    setReferences((prev) => [...prev, { ...ref, id: crypto.randomUUID() }]);
  };

  const addMultipleReferences = (refs: Omit<ReferenceArticle, 'id'>[]) => {
    const newRefs = refs.map((r) => ({ ...r, id: crypto.randomUUID() }));
    setReferences((prev) => [...prev, ...newRefs]);
  };

  const removeReference = (id: string) => {
    setReferences(references.filter((r) => r.id !== id));
  };

  const handleProcess = async () => {
    if (!article) {
      setError('Please provide an article to process.');
      return;
    }
    if (references.length === 0) {
      setError('Please add at least one reference article.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuggestions([]);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY! });
      const model = 'gemini-3-flash-preview';

      const refString = references
        .map((r) => `- Title: "${r.title}", URL: ${r.url}`)
        .join('\n');

      const currentUrl = selectedArticle?.url || 'Unknown';

      const prompt = SYSTEM_INSTRUCTION
        .replace('{references}', refString)
        .replace('{currentUrl}', currentUrl)
        .replace('{article}', article);

      const response = await ai.models.generateContent({
        model,
        contents: [{ parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              seoAnalysis: { type: Type.STRING },
              existingLinks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING },
                    url: { type: Type.STRING },
                  },
                },
              },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    originalText: { type: Type.STRING },
                    suggestedUrl: { type: Type.STRING },
                    suggestedTitle: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['id', 'originalText', 'suggestedUrl', 'suggestedTitle', 'reason'],
                },
              },
            },
            required: ['seoAnalysis', 'existingLinks', 'suggestions'],
          },
        },
      });

      const text = response.text;
      if (text) {
        const parsed = JSON.parse(text);
        setSuggestions(parsed.suggestions);
        setExistingLinks(parsed.existingLinks);
        setSeoAnalysis(parsed.seoAnalysis);
      } else {
        throw new Error('No response from AI');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An error occurred while processing the article.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptSuggestion = (suggestion: LinkSuggestion) => {
    // Programmatically insert the link into the article text
    // We use a simple replacement, but in a real app we might want more robust matching
    const markdownLink = `[${suggestion.originalText}](${suggestion.suggestedUrl})`;

    // Replace the first occurrence of the original text
    // Note: This is a simple implementation. For production, we'd want to track indices.
    const newArticle = article.replace(suggestion.originalText, markdownLink);
    setArticle(newArticle);

    // Remove from suggestions
    setSuggestions(suggestions.filter(s => s.id !== suggestion.id));
  };

  const handleAcceptAll = () => {
    let newArticle = article;
    suggestions.forEach(suggestion => {
      const markdownLink = `[${suggestion.originalText}](${suggestion.suggestedUrl})`;
      newArticle = newArticle.replace(suggestion.originalText, markdownLink);
    });
    setArticle(newArticle);
    setSuggestions([]);
  };

  const handleRejectSuggestion = (id: string) => {
    setSuggestions(suggestions.filter(s => s.id !== id));
  };

  const handleCopy = async () => {
    try {
      const html = await marked.parse(article);
      const blobText = new Blob([article], { type: 'text/plain' });
      const blobHtml = new Blob([html], { type: 'text/html' });

      const data = [new ClipboardItem({
        'text/plain': blobText,
        'text/html': blobHtml,
      })];

      await navigator.clipboard.write(data);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      // Fallback to plain text if ClipboardItem fails
      navigator.clipboard.writeText(article);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleReset = () => {
    setArticle('');
    setSuggestions([]);
    setExistingLinks([]);
    setSeoAnalysis(null);
    setError(null);
  };

  const handleArticlesFetched = (data: { articles: any[]; title?: string; description?: string }) => {
    setFetchedArticles(data.articles);

    // Extract subdomain from title or first article URL
    let subdomain = '';
    if (data.articles.length > 0) {
      const url = new URL(data.articles[0].url);
      subdomain = url.hostname.split('.')[0];
    }

    setDomainInfo({ title: data.title, description: data.description, subdomain });
    setStep('select');
  };

  const selectFetchedArticle = async (fetched: any) => {
    setIsLoading(true);
    setError(null);
    setSelectedArticle(fetched);
    try {
      const response = await fetch(`/api/substack?mode=content&url=${encodeURIComponent(fetched.url)}`);
      const text = await response.text();

      if (!response.ok) {
        let errorMsg = 'Failed to fetch article content';
        try {
          const errorData = JSON.parse(text);
          errorMsg = errorData.error || errorMsg;
        } catch (e) { }
        throw new Error(errorMsg);
      }

      const data = JSON.parse(text);
      setArticle(data.content);

      // Automatically add other fetched articles as references (excluding the current one)
      const otherArticles = fetchedArticles
        .filter(a => a.id !== fetched.id)
        .map(a => ({ title: a.title, url: a.url }));

      addMultipleReferences(otherArticles);
      setStep('review');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen py-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
      <header className="mb-12 text-center">
        <div className="inline-flex items-center justify-center p-3 bg-indigo-100 text-indigo-600 rounded-2xl mb-4">
          <Sparkles size={32} />
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl mb-4">
          Substack Contextual Linker
        </h1>
        <p className="text-lg text-slate-600 max-w-2xl mx-auto">
          {step === 'import' && "Enter your Substack domain to begin analyzing your publication's internal linking."}
          {step === 'select' && `Found ${fetchedArticles.length} articles from ${domainInfo?.title || 'your Substack'}. Select one to analyze.`}
          {step === 'review' && "Review and insert suggested internal links to keep readers engaged."}
        </p>
      </header>

      {step === 'import' && (
        <div className="max-w-xl mx-auto">
          <DomainInput
            onArticlesFetched={(data: any) => handleArticlesFetched(data)}
            isLoading={isLoading}
          />
          <div className="mt-8 p-6 bg-indigo-50 border border-indigo-100 rounded-2xl">
            <div className="flex items-center gap-2 text-indigo-700 font-semibold text-sm mb-2">
              <Info size={16} />
              <span>How it works</span>
            </div>
            <ul className="text-xs text-indigo-600/80 space-y-2 list-disc pl-4">
              <li>Enter your Substack domain (e.g., yourname.substack.com).</li>
              <li>We&apos;ll fetch your recent articles via RSS.</li>
              <li>Select an article to review its internal linking opportunities.</li>
              <li>Gemini AI will suggest natural spots to link to your other work.</li>
            </ul>
          </div>
        </div>
      )}

      {step === 'select' && (
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">Select an Article</h2>
            <button
              onClick={() => setStep('import')}
              className="text-sm text-indigo-600 hover:underline"
            >
              Change Domain
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fetchedArticles.map((art) => (
              <button
                key={art.id}
                onClick={() => selectFetchedArticle(art)}
                disabled={isLoading}
                className="text-left p-6 bg-white border border-slate-200 rounded-2xl hover:border-indigo-300 hover:shadow-md transition-all group relative overflow-hidden disabled:opacity-50"
              >
                <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  {isLoading ? <Loader2 size={20} className="animate-spin text-indigo-500" /> : <ArrowRight size={20} className="text-indigo-500" />}
                </div>
                <p className="text-lg font-bold text-slate-900 mb-2 line-clamp-2 group-hover:text-indigo-600">
                  {art.title}
                </p>
                <p className="text-sm text-slate-500 line-clamp-3 mb-4">
                  {art.content.replace(/<[^>]*>?/gm, '').substring(0, 150)}...
                </p>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{new Date(art.pubDate).toLocaleDateString()}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'review' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-in fade-in duration-500">
          <div className="lg:col-span-7 space-y-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setStep('select')}
                  className="text-sm font-medium text-slate-500 hover:text-indigo-600 flex items-center gap-1"
                >
                  ← Back to Articles
                </button>

                {selectedArticle && domainInfo?.subdomain && (
                  <a
                    href={`https://${domainInfo.subdomain}.substack.com/publish/post/${selectedArticle.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-lg hover:bg-indigo-100 transition-colors flex items-center gap-1.5"
                  >
                    <ExternalLink size={14} />
                    Open in Substack Dashboard
                  </a>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleReset}
                  className="text-xs font-medium text-slate-400 hover:text-red-500"
                >
                  Clear All
                </button>
              </div>
            </div>

            <ArticleInput
              value={article}
              onChange={setArticle}
              isLoading={isLoading}
            />

            {error && (
              <div className="p-4 bg-red-50 border border-red-100 rounded-xl flex items-start gap-3 text-red-700 text-sm">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <p>{error}</p>
              </div>
            )}

            <div className="flex gap-4">
              <button
                onClick={handleProcess}
                disabled={isLoading || !article || references.length === 0}
                className="flex-1 py-4 bg-indigo-600 text-white rounded-2xl font-semibold text-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-indigo-200 flex items-center justify-center gap-3"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    Analyzing Context...
                  </>
                ) : (
                  <>
                    <Sparkles size={20} />
                    Find Link Opportunities
                  </>
                )}
              </button>
            </div>

            {article && !isLoading && (
              <ResultView
                content={article}
                onReset={handleReset}
              />
            )}

            {seoAnalysis && (
              <div className="p-6 bg-emerald-50 border border-emerald-100 rounded-2xl animate-in fade-in slide-in-from-top-4 duration-500">
                <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm uppercase tracking-wider mb-3">
                  <Sparkles size={16} />
                  <span>SEO Backlink Analysis</span>
                </div>
                <p className="text-sm text-emerald-800 leading-relaxed mb-4">
                  {seoAnalysis}
                </p>

                {existingLinks.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-emerald-600 uppercase tracking-tighter">Existing Internal Links ({existingLinks.length})</p>
                    <div className="flex flex-wrap gap-2">
                      {existingLinks.map((link, i) => (
                        <div key={i} className="px-2 py-1 bg-white border border-emerald-100 rounded-lg text-[10px] text-emerald-700 flex items-center gap-1.5 shadow-sm">
                          <LinkIcon size={10} />
                          <span className="font-medium">{link.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {suggestions.length > 0 && (
              <LinkReviewer
                suggestions={suggestions}
                onAccept={handleAcceptSuggestion}
                onReject={handleRejectSuggestion}
                onAcceptAll={handleAcceptAll}
                isLoading={isLoading}
              />
            )}
          </div>

          <aside className="lg:col-span-5 space-y-6">
            <ReferenceList
              articles={references}
              onAdd={addReference}
              onRemove={removeReference}
              isLoading={isLoading}
            />

            <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Pro Tip</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                The AI works best when you have a diverse set of reference articles.
                We&apos;ve automatically added your other recent posts to the backlog to help Gemini find relevant connections.
              </p>
            </div>
          </aside>
        </div>
      )}

      <footer className="mt-20 pt-8 border-t border-slate-200 text-center text-slate-400 text-sm">
        <p>© {new Date().getFullYear()} Substack Linker. Powered by Gemini 3 Flash.</p>
      </footer>
    </main>
  );
}

