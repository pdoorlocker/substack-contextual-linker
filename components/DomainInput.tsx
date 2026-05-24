'use client';

import React, { useState, useEffect } from 'react';
import { Search, Globe, Loader2, AlertCircle, Clock, X } from 'lucide-react';

interface SavedDomain {
  domain: string;
  title: string;
}

interface DomainInputProps {
  onArticlesFetched: (articles: any[]) => void;
  isLoading: boolean;
}

const STORAGE_KEY = 'substack_domains';
const MAX_HISTORY = 5;

export default function DomainInput({ onArticlesFetched, isLoading }: DomainInputProps) {
  const [domain, setDomain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [savedDomains, setSavedDomains] = useState<SavedDomain[]>([]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setSavedDomains(JSON.parse(stored));
    } catch (e) {}
  }, []);

  const saveDomain = (domain: string, title: string) => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const prev: SavedDomain[] = stored ? JSON.parse(stored) : [];
      const filtered = prev.filter(d => d.domain !== domain);
      const updated = [{ domain, title }, ...filtered].slice(0, MAX_HISTORY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setSavedDomains(updated);
    } catch (e) {}
  };

  const removeSavedDomain = (e: React.MouseEvent, domainToRemove: string) => {
    e.stopPropagation();
    setSavedDomains(prev => {
      const updated = prev.filter(d => d.domain !== domainToRemove);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const doFetch = async (domainValue: string) => {
    setFetching(true);
    setError(null);

    try {
      const response = await fetch(`/api/substack?domain=${encodeURIComponent(domainValue)}`);
      const text = await response.text();

      if (!response.ok) {
        let errorMsg = 'Failed to fetch articles';
        try {
          const errorData = JSON.parse(text);
          errorMsg = errorData.error || errorMsg;
        } catch (e) {}
        throw new Error(errorMsg);
      }

      const data = JSON.parse(text);
      saveDomain(domainValue, data.title || domainValue);
      onArticlesFetched(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setFetching(false);
    }
  };

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domain) return;
    await doFetch(domain);
  };

  const handleSavedDomainClick = async (saved: SavedDomain) => {
    setDomain(saved.domain);
    await doFetch(saved.domain);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center gap-2 text-slate-500 font-medium text-sm uppercase tracking-wider mb-4">
        <Globe size={16} />
        <span>Import from Substack</span>
      </div>

      <form onSubmit={handleFetch} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="your-subdomain.substack.com"
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all text-sm"
          />
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
        </div>
        <button
          type="submit"
          disabled={fetching || !domain}
          className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 text-sm font-semibold shadow-sm"
        >
          {fetching ? <Loader2 size={18} className="animate-spin" /> : 'Fetch Archive'}
        </button>
      </form>

      {error && (
        <div className="mt-3 flex items-center gap-2 text-red-500 text-xs">
          <AlertCircle size={14} />
          <span>{error}</span>
        </div>
      )}

      {savedDomains.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs font-medium mb-2">
            <Clock size={12} />
            <span>Recent</span>
          </div>
          <div className="flex flex-col gap-1">
            {savedDomains.map((saved) => (
              <button
                key={saved.domain}
                onClick={() => handleSavedDomainClick(saved)}
                disabled={fetching}
                className="flex items-center justify-between w-full px-3 py-2 rounded-lg hover:bg-indigo-50 text-left group transition-colors disabled:opacity-50"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Globe size={13} className="text-indigo-400 shrink-0" />
                  <span className="text-sm font-medium text-slate-700 truncate">{saved.title}</span>
                  <span className="text-xs text-slate-400 truncate hidden sm:block">{saved.domain}</span>
                </div>
                <span
                  role="button"
                  onClick={(e) => removeSavedDomain(e, saved.domain)}
                  className="p-0.5 rounded text-slate-300 hover:text-red-400 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                >
                  <X size={13} />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
