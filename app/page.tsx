'use client';

import React, { useState, useEffect } from 'react';
import { Sparkles, Loader2, AlertCircle, Info, ArrowRight, ChevronLeft, ChevronRight, CheckCircle2, AlertTriangle, Link as LinkIcon, ExternalLink, RefreshCw } from 'lucide-react';
import { marked } from 'marked';
import ArticleInput from '@/components/ArticleInput';
import ReferenceList, { ReferenceArticle } from '@/components/ReferenceList';
import ResultView from '@/components/ResultView';
import DomainInput from '@/components/DomainInput';
import LinkReviewer, { LinkSuggestion } from '@/components/LinkReviewer';

const ANALYSIS_CACHE_PREFIX = 'substack_analysis_';

function saveAnalysisCache(url: string, data: {
  articleContent: string;
  suggestions: LinkSuggestion[];
  existingLinks: { text: string; url: string }[];
  seoAnalysis: string | null;
}) {
  try {
    localStorage.setItem(ANALYSIS_CACHE_PREFIX + url, JSON.stringify(data));
  } catch (e) {
    console.error('Failed to save analysis cache', e);
  }
}

function loadAnalysisCache(url: string) {
  try {
    const cached = localStorage.getItem(ANALYSIS_CACHE_PREFIX + url);
    return cached ? JSON.parse(cached) as {
      articleContent: string;
      suggestions: LinkSuggestion[];
      existingLinks: { text: string; url: string }[];
      seoAnalysis: string | null;
    } : null;
  } catch (e) {
    return null;
  }
}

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
  const [cachedAnalysisLoaded, setCachedAnalysisLoaded] = useState(false);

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
    setReferences((prev) => {
      if (prev.some(r => r.url === ref.url)) return prev;
      return [...prev, { ...ref, id: crypto.randomUUID() }];
    });
  };

  const addMultipleReferences = (refs: Omit<ReferenceArticle, 'id'>[]) => {
    setReferences((prev) => {
      const existingUrls = new Set(prev.map(r => r.url));
      const newRefs = refs
        .filter(r => !existingUrls.has(r.url))
        .map((r) => ({ ...r, id: crypto.randomUUID() }));
      return [...prev, ...newRefs];
    });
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
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          article,
          references: references.map(r => ({ title: r.title, url: r.url })),
          currentUrl: selectedArticle?.url || 'Unknown',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Analysis failed');
      }

      const parsed = await response.json();
      setSuggestions(parsed.suggestions);
      setExistingLinks(parsed.existingLinks);
      setSeoAnalysis(parsed.seoAnalysis);
      setCachedAnalysisLoaded(false);
      if (selectedArticle?.url) {
        saveAnalysisCache(selectedArticle.url, {
          articleContent: article,
          suggestions: parsed.suggestions,
          existingLinks: parsed.existingLinks,
          seoAnalysis: parsed.seoAnalysis,
        });
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An error occurred while processing the article.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptSuggestion = (suggestion: LinkSuggestion) => {
    const markdownLink = `[${suggestion.originalText}](${suggestion.suggestedUrl})`;
    const newArticle = article.replace(suggestion.originalText, markdownLink);
    const newSuggestions = suggestions.filter(s => s.id !== suggestion.id);
    setArticle(newArticle);
    setSuggestions(newSuggestions);
    if (selectedArticle?.url) {
      saveAnalysisCache(selectedArticle.url, {
        articleContent: newArticle,
        suggestions: newSuggestions,
        existingLinks,
        seoAnalysis,
      });
    }
  };

  const handleAcceptAll = () => {
    let newArticle = article;
    suggestions.forEach(suggestion => {
      const markdownLink = `[${suggestion.originalText}](${suggestion.suggestedUrl})`;
      newArticle = newArticle.replace(suggestion.originalText, markdownLink);
    });
    setArticle(newArticle);
    setSuggestions([]);
    if (selectedArticle?.url) {
      saveAnalysisCache(selectedArticle.url, {
        articleContent: newArticle,
        suggestions: [],
        existingLinks,
        seoAnalysis,
      });
    }
  };

  const handleRejectSuggestion = (id: string) => {
    const newSuggestions = suggestions.filter(s => s.id !== id);
    setSuggestions(newSuggestions);
    if (selectedArticle?.url) {
      saveAnalysisCache(selectedArticle.url, {
        articleContent: article,
        suggestions: newSuggestions,
        existingLinks,
        seoAnalysis,
      });
    }
  };

  const handleRefreshArticle = async () => {
    if (!selectedArticle) return;
    // Clear cached analysis so selectFetchedArticle fetches fresh content
    localStorage.removeItem(ANALYSIS_CACHE_PREFIX + selectedArticle.url);
    setSuggestions([]);
    setExistingLinks([]);
    setSeoAnalysis(null);
    setCachedAnalysisLoaded(false);
    await selectFetchedArticle(selectedArticle);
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
    setReferences([]);
    setCachedAnalysisLoaded(false);
  };

  const currentArticleIndex = fetchedArticles.findIndex(a => a.id === selectedArticle?.id);

  const wordCount = article.trim().split(/\s+/).filter(Boolean).length;
  const linkDensity = wordCount > 0 ? (existingLinks.length / wordCount) * 100 : 0;
  const linkStatus: 'good' | 'fair' | 'needs-more' =
    linkDensity >= 1 ? 'good' : linkDensity >= 0.5 ? 'fair' : 'needs-more';

  const navigateToArticle = (target: any) => {
    setArticle('');
    setSuggestions([]);
    setExistingLinks([]);
    setSeoAnalysis(null);
    setError(null);
    setReferences([]);
    selectFetchedArticle(target);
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

      // Restore cached analysis if available
      const cached = loadAnalysisCache(fetched.url);
      if (cached) {
        setArticle(cached.articleContent);
        setSuggestions(cached.suggestions);
        setExistingLinks(cached.existingLinks);
        setSeoAnalysis(cached.seoAnalysis);
        setCachedAnalysisLoaded(true);
      } else {
        setArticle(data.content);
        setCachedAnalysisLoaded(false);
      }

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

                {selectedArticle && (
                  <button
                    onClick={handleRefreshArticle}
                    disabled={isLoading}
                    title="Re-fetch the latest version of this article from Substack"
                    className="text-xs font-semibold text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <RefreshCw size={14} />
                    Re-pull from Substack
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                {fetchedArticles.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => navigateToArticle(fetchedArticles[currentArticleIndex - 1])}
                      disabled={currentArticleIndex <= 0 || isLoading}
                      title={currentArticleIndex > 0 ? fetchedArticles[currentArticleIndex - 1].title : undefined}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {currentArticleIndex + 1} / {fetchedArticles.length}
                    </span>
                    <button
                      onClick={() => navigateToArticle(fetchedArticles[currentArticleIndex + 1])}
                      disabled={currentArticleIndex >= fetchedArticles.length - 1 || isLoading}
                      title={currentArticleIndex < fetchedArticles.length - 1 ? fetchedArticles[currentArticleIndex + 1].title : undefined}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronRight size={18} />
                    </button>
                  </div>
                )}
                <button
                  onClick={handleReset}
                  className="text-xs font-medium text-slate-400 hover:text-red-500"
                >
                  Clear All
                </button>
              </div>
            </div>

            {selectedArticle?.title && (
              <h1 className="text-2xl font-bold text-slate-900 leading-snug">
                {selectedArticle.title}
              </h1>
            )}

            {seoAnalysis && (
              <div className="p-4 bg-white border border-slate-200 rounded-2xl space-y-3 animate-in fade-in duration-300">
                <div className="flex items-start gap-3">
                  <div className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                    linkStatus === 'good'
                      ? 'bg-emerald-50 text-emerald-700'
                      : linkStatus === 'fair'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-orange-50 text-orange-700'
                  }`}>
                    {linkStatus === 'good'
                      ? <CheckCircle2 size={13} />
                      : <AlertTriangle size={13} />}
                    <span>
                      {linkStatus === 'good' ? 'Good linking' : linkStatus === 'fair' ? 'Could improve' : 'Needs more links'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 pt-1">
                    <span className="font-semibold text-slate-700">{existingLinks.length} internal {existingLinks.length === 1 ? 'link' : 'links'}</span>
                    {' · '}
                    {linkDensity.toFixed(1)} per 100 words
                  </p>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{seoAnalysis}</p>
                {existingLinks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                    {existingLinks.map((link, i) => (
                      <div key={i} className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded-md text-[10px] text-slate-600 flex items-center gap-1">
                        <LinkIcon size={9} />
                        <span>{link.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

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

            {cachedAnalysisLoaded && (
              <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
                <Info size={13} className="shrink-0" />
                <span>Showing cached analysis from your last session. Click <strong>Find Link Opportunities</strong> to run a fresh analysis.</span>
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

            {suggestions.length > 0 && (
              <LinkReviewer
                suggestions={suggestions}
                onAccept={handleAcceptSuggestion}
                onReject={handleRejectSuggestion}
                onAcceptAll={handleAcceptAll}
                isLoading={isLoading}
              />
            )}

            {article && !isLoading && (
              <ResultView
                content={article}
                onReset={handleReset}
                dashboardUrl={selectedArticle && domainInfo?.subdomain
                  ? `https://${domainInfo.subdomain}.substack.com/publish/post/${selectedArticle.id}`
                  : undefined}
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

