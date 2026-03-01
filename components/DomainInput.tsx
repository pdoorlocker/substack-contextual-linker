'use client';

import React, { useState } from 'react';
import { Search, Globe, Loader2, AlertCircle } from 'lucide-react';

interface DomainInputProps {
  onArticlesFetched: (articles: any[]) => void;
  isLoading: boolean;
}

export default function DomainInput({ onArticlesFetched, isLoading }: DomainInputProps) {
  const [domain, setDomain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domain) return;

    setFetching(true);
    setError(null);

    try {
      const response = await fetch(`/api/substack?domain=${encodeURIComponent(domain)}`);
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
      onArticlesFetched(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setFetching(false);
    }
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
    </div>
  );
}
