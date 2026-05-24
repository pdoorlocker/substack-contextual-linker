'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, Link as LinkIcon, Sparkles } from 'lucide-react';

export interface LinkSuggestion {
  id: string;
  originalText: string;
  suggestedUrl: string;
  suggestedTitle: string;
  reason: string;
}

interface LinkReviewerProps {
  suggestions: LinkSuggestion[];
  onAccept: (suggestion: LinkSuggestion) => void;
  onReject: (id: string) => void;
  onAcceptAll: () => void;
  isLoading: boolean;
}

export default function LinkReviewer({ suggestions, onAccept, onReject, onAcceptAll, isLoading }: LinkReviewerProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-500 font-medium text-sm uppercase tracking-wider">
          <Sparkles size={16} className="text-indigo-500" />
          <span>Suggested Internal Links ({suggestions.length})</span>
        </div>

        {suggestions.length > 0 && (
          <button
            onClick={onAcceptAll}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-bold hover:bg-indigo-100 transition-all active:scale-95"
          >
            <Check size={14} />
            Accept All Suggestions
          </button>
        )}
      </div>

      <div className="space-y-3">
        <AnimatePresence mode="popLayout">
          {suggestions.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-slate-400 text-sm"
            >
              No suggestions to review.
            </motion.div>
          ) : (
            suggestions.map((suggestion) => (
              <motion.div
                key={suggestion.id}
                layout
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm group hover:border-indigo-200 transition-all"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 uppercase tracking-tighter">
                      <LinkIcon size={12} />
                      Contextual Match
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      Link <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 font-medium rounded border border-indigo-100 italic">&quot;{suggestion.originalText}&quot;</span> to:
                    </p>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <p className="text-sm font-semibold text-slate-900 mb-1">{suggestion.suggestedTitle}</p>
                      <p className="text-xs text-slate-400 truncate">{suggestion.suggestedUrl}</p>
                    </div>
                    <p className="text-xs text-slate-500 italic">
                      Reason: {suggestion.reason}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      onClick={() => onAccept(suggestion)}
                      disabled={isLoading}
                      className="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors"
                      title="Accept and Insert"
                    >
                      <Check size={18} />
                    </button>
                    <button
                      onClick={() => onReject(suggestion.id)}
                      disabled={isLoading}
                      className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                      title="Reject"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>

      {suggestions.length > 0 && (
        <div className="flex justify-end pt-1">
          <button
            onClick={onAcceptAll}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-bold hover:bg-indigo-100 transition-all active:scale-95"
          >
            <Check size={14} />
            Accept All Suggestions
          </button>
        </div>
      )}
    </div>
  );
}
