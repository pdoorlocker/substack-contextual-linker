'use client';

import React, { useState } from 'react';
import { ListPlus, Link as LinkIcon, Trash2, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface ReferenceArticle {
  id: string;
  title: string;
  url: string;
}

interface ReferenceListProps {
  articles: ReferenceArticle[];
  onAdd: (article: Omit<ReferenceArticle, 'id'>) => void;
  onRemove: (id: string) => void;
  isLoading: boolean;
}

export default function ReferenceList({ articles, onAdd, onRemove, isLoading }: ReferenceListProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle && newUrl) {
      onAdd({ title: newTitle, url: newUrl });
      setNewTitle('');
      setNewUrl('');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-slate-500 font-medium text-sm uppercase tracking-wider">
        <div className="flex items-center gap-2">
          <ListPlus size={16} />
          <span>Reference Articles (Your Backlog)</span>
        </div>
        {articles.length > 0 && (
          <button
            onClick={() => {
              if (confirm('Are you sure you want to clear all reference articles?')) {
                articles.forEach(a => onRemove(a.id));
              }
            }}
            className="text-[10px] text-slate-400 hover:text-red-500 transition-colors"
          >
            Clear All
          </button>
        )}
      </div>

      <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Article Title"
          disabled={isLoading}
          className="flex-1 px-4 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all text-sm"
        />
        <input
          type="text"
          value={newUrl}
          onChange={(e) => setNewUrl(e.target.value)}
          placeholder="URL"
          disabled={isLoading}
          className="flex-1 px-4 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all text-sm"
        />
        <button
          type="submit"
          disabled={isLoading || !newTitle || !newUrl}
          className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 text-sm font-medium"
        >
          <Plus size={16} />
          Add
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden min-h-[200px] max-h-[400px] overflow-y-auto">
        <AnimatePresence initial={false}>
          {articles.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-slate-400 gap-2">
              <LinkIcon size={32} strokeWidth={1.5} />
              <p className="text-sm">No reference articles added yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {articles.map((article) => (
                <motion.div
                  key={article.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="p-4 flex items-center justify-between group hover:bg-slate-50 transition-colors"
                >
                  <div className="flex flex-col gap-0.5 overflow-hidden">
                    <span className="text-sm font-medium text-slate-700 truncate">{article.title}</span>
                    <span className="text-xs text-slate-400 truncate">{article.url}</span>
                  </div>
                  <button
                    onClick={() => onRemove(article.id)}
                    disabled={isLoading}
                    className="p-2 text-slate-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 size={16} />
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
