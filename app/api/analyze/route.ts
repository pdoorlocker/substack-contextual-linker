import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';

// Fallback chain — each tried in order on quota exhaustion
const GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
  'gemma-3-27b-it', // separate RPD quota; uses JSON mime without strict schema
];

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
You must return a valid JSON object with exactly these fields:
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

const RESPONSE_SCHEMA = {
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
};

function isRetryableError(err: any): boolean {
  const msg = err?.message || '';
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('quota') ||
    err?.status === 429 ||
    err?.status === 503
  );
}

async function runGeminiModel(prompt: string, apiKey: string, model: string): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  const isGemma = model.startsWith('gemma-');

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      responseMimeType: 'application/json',
      // Gemma models don't support responseSchema — rely on JSON mime type alone
      ...(!isGemma && { responseSchema: RESPONSE_SCHEMA }),
    },
  });

  if (!response.text) throw new Error(`No response from ${model}`);
  return response.text;
}

async function runOllama(prompt: string): Promise<string> {
  const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
  const model = process.env.OLLAMA_MODEL || 'gemma3:27b';

  const response = await fetch(`${ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      format: 'json',
      stream: false,
      options: { num_ctx: 8192 },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Ollama error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const text = data.message?.content;
  if (!text) throw new Error('No response from Ollama');
  return text;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;

  let body: { article: string; references: { title: string; url: string }[]; currentUrl: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { article, references, currentUrl } = body;

  if (!article) {
    return NextResponse.json({ error: 'Article is required' }, { status: 400 });
  }

  const refString = references
    .map((r) => `- Title: "${r.title}", URL: ${r.url}`)
    .join('\n');

  const prompt = SYSTEM_INSTRUCTION
    .replace('{references}', refString)
    .replace('{currentUrl}', currentUrl || 'Unknown')
    .replace('{article}', article);

  let text: string | null = null;
  let provider = 'unknown';

  // Try each Gemini model in order, moving on only for quota errors
  if (apiKey) {
    for (const model of GEMINI_MODELS) {
      try {
        text = await runGeminiModel(prompt, apiKey, model);
        provider = model;
        break;
      } catch (err: any) {
        if (isRetryableError(err)) {
          console.warn(`${model} unavailable or quota exhausted, trying next model`);
          continue;
        }
        return NextResponse.json({ error: err.message || `${model} failed` }, { status: 500 });
      }
    }
  }

  // All Gemini models exhausted (or no API key) — try local Ollama
  if (!text) {
    try {
      text = await runOllama(prompt);
      provider = 'ollama';
    } catch (err: any) {
      return NextResponse.json({ error: err.message || 'All models exhausted' }, { status: 500 });
    }
  }

  try {
    const parsed = JSON.parse(text);
    return NextResponse.json({ ...parsed, _provider: provider });
  } catch {
    return NextResponse.json(
      { error: `Model returned invalid JSON. Raw: ${text?.slice(0, 200)}` },
      { status: 500 }
    );
  }
}
