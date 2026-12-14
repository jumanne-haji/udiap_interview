import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import OpenAI from 'openai';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

function getOpenAIKey(): string | undefined {
  return (
    process.env.OPENAI_API_KEY ||
    process.env.OPENAI_SECRET_KEY ||
    process.env.OPENAI_KEY ||
    undefined
  )?.trim() || undefined;
}

function getGeminiKey(): string | undefined {
  return process.env.GEMINI_API_KEY?.trim() || undefined;
}

let openAiCooldownUntil = 0;

function isOpenAIAvailable(): boolean {
  return Boolean(getOpenAIKey()) && Date.now() >= openAiCooldownUntil;
}

function noteOpenAiQuotaHit(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('insufficient_quota') || msg.includes('rate_limit')) {
    openAiCooldownUntil = Date.now() + 5 * 60 * 1000;
  }
}

function getOpenAIClient(): OpenAI {
  const apiKey = getOpenAIKey();
  if (!apiKey) {
    throw new Error(
      'OPENAI_API_KEY is not configured. Add OPENAI_API_KEY in Settings > Secrets.'
    );
  }
  return new OpenAI({ apiKey, maxRetries: 0, timeout: 25000 });
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiKey();
  if (!apiKey) {
    throw new Error(
      'No AI API key configured. Please add OPENAI_API_KEY or GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 22000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isSafePublicUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface BrowseResult {
  url: string;
  title: string;
  description: string;
  headings: string[];
  excerpt: string;
  links: { text: string; url: string }[];
  status: number;
  error?: string;
}

async function browseWebpage(rawUrl: string): Promise<BrowseResult> {
  const parsed = isSafePublicUrl(rawUrl);
  if (!parsed) {
    return {
      url: rawUrl,
      title: 'Blocked or invalid URL',
      description: '',
      headings: [],
      excerpt: '',
      links: [],
      status: 400,
      error: 'Only public http/https URLs are permitted.',
    };
  }

  try {
    const response = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(9000),
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; UDIAP-AutonomousResearcher/1.0)',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
      },
    });

    if (!response.ok) {
      return {
        url: parsed.toString(),
        title: `HTTP ${response.status}`,
        description: '',
        headings: [],
        excerpt: '',
        links: [],
        status: response.status,
        error: `Remote server returned HTTP ${response.status}`,
      };
    }

    const contentType = response.headers.get('content-type') || '';
    const bodyText = await response.text();

    if (contentType.includes('text/plain') || contentType.includes('application/json')) {
      const cleaned = bodyText.replace(/\s+/g, ' ').trim().slice(0, 7500);
      return {
        url: response.url || parsed.toString(),
        title: parsed.hostname,
        description: '',
        headings: [],
        excerpt: cleaned,
        links: [],
        status: response.status,
      };
    }

    const $ = cheerio.load(bodyText);
    $('script, style, noscript, svg, nav, footer, iframe, aside, form').remove();

    const title =
      $('title').first().text().replace(/\s+/g, ' ').trim() ||
      $('h1').first().text().replace(/\s+/g, ' ').trim() ||
      parsed.hostname;

    const description =
      $('meta[name="description"]').attr('content')?.trim() ||
      $('meta[property="og:description"]').attr('content')?.trim() ||
      '';

    const headings: string[] = [];
    $('h1, h2, h3').each((_, el) => {
      const text = $(el).text().replace(/\s+/g, ' ').trim();
      if (text && text.length > 2 && headings.length < 15) {
        headings.push(text.slice(0, 160));
      }
    });

    const mainNode = $('main, article, [role="main"]').first();
    const rawMainText = (mainNode.length > 0 ? mainNode.text() : $('body').text())
      .replace(/\s+/g, ' ')
      .trim();
    const excerpt = rawMainText.slice(0, 7500);

    const links: { text: string; url: string }[] = [];
    const seenUrls = new Set<string>();
    $('a[href]').each((_, el) => {
      if (links.length >= 8) return;
      const href = $(el).attr('href');
      const linkText = $(el).text().replace(/\s+/g, ' ').trim();
      if (!href || !linkText || linkText.length < 4) return;
      try {
        const resolved = new URL(href, parsed).toString();
        if (isSafePublicUrl(resolved) && !seenUrls.has(resolved)) {
          seenUrls.add(resolved);
          links.push({ text: linkText.slice(0, 100), url: resolved });
        }
      } catch {
        // Ignore malformed relative hrefs
      }
    });

    return {
      url: response.url || parsed.toString(),
      title: title.slice(0, 180),
      description: description.slice(0, 400),
      headings,
      excerpt,
      links,
      status: response.status,
    };
  } catch (err) {
    return {
      url: parsed.toString(),
      title: parsed.hostname,
      description: '',
      headings: [],
      excerpt: '',
      links: [],
      status: 500,
      error: err instanceof Error ? err.message : 'Failed to fetch URL',
    };
  }
}

const browseWebpageOpenAITool: OpenAI.Responses.FunctionTool = {
  type: 'function',
  name: 'browse_webpage',
  description:
    'Autonomously visit and read a public webpage URL discovered during research to extract its title, headings, full article text, and outbound links.',
  strict: true,
  parameters: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'The complete public https:// or http:// URL to read.',
      },
      purpose: {
        type: 'string',
        description: 'Brief note on what specific facts or context you are verifying from this page.',
      },
    },
    required: ['url', 'purpose'],
    additionalProperties: false,
  },
};

const browseWebpageGeminiTool: FunctionDeclaration = {
  name: 'browse_webpage',
  description:
    'Autonomously visit and read a public webpage URL discovered during research to extract its title, headings, full article text, and relevant outbound links.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      url: {
        type: Type.STRING,
        description: 'The complete public https:// or http:// URL to read.',
      },
      purpose: {
        type: Type.STRING,
        description: 'Brief note on what specific facts or context you are verifying from this page.',
      },
    },
    required: ['url', 'purpose'],
  },
};

function formatApiError(err: unknown): { status: number; message: string } {
  const originalRaw = err instanceof Error ? err.message : String(err);
  let raw = originalRaw;
  let parsedCode: number | undefined;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string; code?: number; status?: string } };
      parsedCode = parsed.error?.code;
      if (parsed.error?.message) {
        raw = parsed.error.message;
      }
    } catch {
      // keep raw
    }
  }
  const combined = `${originalRaw} ${raw} ${parsedCode ?? ''}`;
  if (combined.includes('401') || combined.includes('Incorrect API key') || combined.includes('invalid_api_key')) {
    return {
      status: 401,
      message: 'OpenAI API key is invalid. Please verify OPENAI_API_KEY in Settings > Secrets.',
    };
  }
  if (
    parsedCode === 429 ||
    combined.includes('insufficient_quota') ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    combined.includes('exceeded your current quota') ||
    combined.includes('429')
  ) {
    const hasOpenAI = Boolean(getOpenAIKey());
    return {
      status: 429,
      message: hasOpenAI
        ? 'API quota or rate limit exceeded. Please verify your OpenAI or Gemini billing quota in Settings > Secrets or retry shortly.'
        : 'Gemini free-tier quota exceeded. Add OPENAI_API_KEY in Settings > Secrets (or select a billing-enabled Gemini key) to continue.',
    };
  }
  if (parsedCode === 503 || combined.includes('503') || combined.includes('UNAVAILABLE') || combined.includes('high demand')) {
    return {
      status: 503,
      message: 'AI service is experiencing temporary high demand. Please retry in a few seconds.',
    };
  }
  if (parsedCode === 403 || combined.includes('PERMISSION_DENIED') || combined.includes('API_KEY_INVALID') || combined.includes('403')) {
    return {
      status: 403,
      message: 'API key error. Please check your API key in Settings > Secrets.',
    };
  }
  if (
    combined.includes('timed out') ||
    combined.includes('Timeout') ||
    combined.includes('ETIMEDOUT') ||
    combined.includes('AbortError')
  ) {
    return {
      status: 504,
      message: 'AI service took too long to respond. Please retry in a few seconds.',
    };
  }
  return { status: 500, message: raw };
}

async function generateGeminiStructured(
  ai: GoogleGenAI,
  contents: string,
  responseSchema: Record<string, unknown>
) {
  const attempts: Array<{ model: string; thinking?: ThinkingLevel }> = [
    { model: 'gemini-3.5-flash-lite' },
    { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW },
  ];

  let lastErr: unknown;
  for (const attempt of attempts) {
    try {
      return await withTimeout(
        ai.models.generateContent({
          model: attempt.model,
          contents,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
            ...(attempt.thinking ? { thinkingConfig: { thinkingLevel: attempt.thinking } } : {}),
          },
        }),
        22000,
        `Gemini ${attempt.model}`
      );
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('timed out')
      ) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```json\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  }
  return JSON.parse(candidate) as Record<string, unknown>;
}

app.get('/api/health', (_req: Request, res: Response) => {
  const hasOpenAI = Boolean(getOpenAIKey());
  const hasGemini = Boolean(getGeminiKey());
  res.json({
    ok: true,
    activeProvider: hasOpenAI ? 'openai' : hasGemini ? 'gemini' : 'unconfigured',
    hasOpenAI,
    hasGemini,
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/agent/research', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const {
      query,
      seedUrls = [],
      careerProfile = null,
      depth = 'deep',
    } = req.body as {
      query?: string;
      seedUrls?: string[];
      careerProfile?: {
        careerTitle?: string;
        industry?: string;
        experienceLevel?: string;
        targetCompanies?: string;
        decisionFocus?: string;
      } | null;
      depth?: 'standard' | 'deep';
    };

    if (!query || typeof query !== 'string' || query.trim().length < 2) {
      sendEvent({ type: 'error', error: 'Please provide a valid research prompt.' });
      res.end();
      return;
    }

    const cleanedUrls = Array.isArray(seedUrls)
      ? seedUrls
          .map((u) => String(u).trim())
          .filter((u) => Boolean(isSafePublicUrl(u)))
          .slice(0, 6)
      : [];

    const careerContext = careerProfile?.careerTitle
      ? `\nRegistered Career Profile Context:\n- Career Role: ${careerProfile.careerTitle}\n- Industry: ${careerProfile.industry || 'General'}\n- Seniority: ${careerProfile.experienceLevel || 'Senior'}\n- Target Organizations: ${careerProfile.targetCompanies || 'Industry leaders'}\n- Decision & Skill Focus: ${careerProfile.decisionFocus || 'Strategic judgment and technical mastery'}`
      : '';

    const seedUrlPrompt =
      cleanedUrls.length > 0
        ? `\nUser-provided seed URLs to inspect directly using browse_webpage:\n${cleanedUrls.map((u) => `- ${u}`).join('\n')}`
        : '';

    sendEvent({
      type: 'phase',
      phase: 'planning',
      label: 'Initializing autonomous research plan and live web search strategy',
    });

    const instructions = `You are UDIAP's Autonomous Web Research Agent. Perform rigorous, multi-step web research using live search and the browse_webpage tool to verify primary sources directly.
Rules:
1. Ground claims in real web searches and actual pages visited during this session.
2. Proactively call browse_webpage on the most informative discovered URLs or user seed URLs to inspect primary evidence directly.
3. Analyze the decision-making demands, trade-offs, cognitive traps, and real-world competency benchmarks relevant to the research topic and registered career (if provided).
4. Provide a thorough analytical summary citing the exact URLs examined.`;

    const initialInput = `Research Task: ${query.trim()}${careerContext}${seedUrlPrompt}
Research Depth: ${depth === 'deep' ? 'Comprehensive multi-angle investigation with deep webpage verification' : 'Focused rapid briefing'}.
Begin by searching the live web for current authoritative sources, then browse key URLs directly using browse_webpage to verify concrete details, metrics, and frameworks.`;

    const collectedSources = new Map<string, { title: string; uri: string }>();
    const searchQueriesExecuted: string[] = [];
    const browsedPages: BrowseResult[] = [];
    let rawFindingsText = '';
    let parsedDossier: {
      executiveSummary?: string;
      keySignals?: string[];
      decisionFrameworks?: string[];
      competencyBenchmarks?: string[];
      reportMarkdown?: string;
    } = {};

    let ranOpenAISuccessfully = false;

    if (isOpenAIAvailable()) {
      try {
        const client = getOpenAIClient();
        const tools: OpenAI.Responses.Tool[] = [
          {
            type: 'web_search',
            external_web_access: true,
            search_context_size: depth === 'deep' ? 'high' : 'medium',
          },
          browseWebpageOpenAITool,
        ];

        const maxTurns = depth === 'deep' ? 4 : 2;
        let previousResponseId: string | undefined;
        let nextInput: OpenAI.Responses.ResponseCreateParams['input'] = initialInput;

        for (let turn = 0; turn < maxTurns; turn++) {
          if (turn === 0) {
            sendEvent({
              type: 'phase',
              phase: 'searching',
              label: 'Executing live web searches across authoritative sources',
            });
          }

          const response = await client.responses.create({
            model: OPENAI_MODEL,
            instructions,
            input: nextInput,
            previous_response_id: previousResponseId,
            tools,
            include: ['web_search_call.action.sources'],
          });

          previousResponseId = response.id;
          const functionCalls: OpenAI.Responses.ResponseFunctionToolCall[] = [];
          const newlyDiscoveredSources: { title: string; uri: string }[] = [];

          for (const item of response.output) {
            if (item.type === 'web_search_call') {
              if (item.action?.type === 'search') {
                const rawQueries = item.action.queries?.length
                  ? item.action.queries
                  : item.action.query
                    ? [item.action.query]
                    : [];
                const freshQueries = rawQueries.filter(
                  (q) => q && !searchQueriesExecuted.includes(q)
                );
                if (freshQueries.length > 0) {
                  searchQueriesExecuted.push(...freshQueries);
                  sendEvent({ type: 'search', queries: freshQueries });
                }
                if (item.action.sources?.length) {
                  for (const src of item.action.sources) {
                    if (src.url && !collectedSources.has(src.url)) {
                      let title = src.url;
                      try {
                        title = new URL(src.url).hostname;
                      } catch {
                        // keep url
                      }
                      const entry = { title, uri: src.url };
                      collectedSources.set(src.url, entry);
                      newlyDiscoveredSources.push(entry);
                    }
                  }
                }
              } else if (item.action?.type === 'open_page' && item.action.url) {
                sendEvent({
                  type: 'thought',
                  text: `Opened search result page: ${item.action.url}`,
                });
              }
            } else if (item.type === 'message') {
              for (const part of item.content) {
                if (part.type === 'output_text') {
                  for (const ann of part.annotations || []) {
                    if (ann.type === 'url_citation' && ann.url) {
                      const existing = collectedSources.get(ann.url);
                      const entry = {
                        title: ann.title || existing?.title || ann.url,
                        uri: ann.url,
                      };
                      if (!existing || (ann.title && existing.title === existing.uri)) {
                        collectedSources.set(ann.url, entry);
                        newlyDiscoveredSources.push(entry);
                      }
                    }
                  }
                }
              }
            } else if (item.type === 'function_call') {
              functionCalls.push(item);
            }
          }

          if (newlyDiscoveredSources.length > 0) {
            sendEvent({ type: 'sources', sources: newlyDiscoveredSources });
          }

          if (functionCalls.length === 0) {
            rawFindingsText = response.output_text || rawFindingsText;
            break;
          }

          sendEvent({
            type: 'phase',
            phase: 'browsing',
            label: `Autonomously browsing ${functionCalls.length} primary web ${functionCalls.length === 1 ? 'source' : 'sources'}`,
          });

          const toolOutputs: OpenAI.Responses.ResponseInputItem.FunctionCallOutput[] = [];
          for (const call of functionCalls) {
            if (call.name === 'browse_webpage') {
              let args: { url?: string; purpose?: string } = {};
              try {
                args = JSON.parse(call.arguments || '{}') as { url?: string; purpose?: string };
              } catch {
                args = {};
              }
              const targetUrl = String(args.url || '');
              const purpose = String(args.purpose || 'Verifying primary source content');

              sendEvent({ type: 'thought', text: `Visiting ${targetUrl} — ${purpose}` });
              const result = await browseWebpage(targetUrl);
              browsedPages.push(result);

              if (result.url && !result.error) {
                const sourceEntry = { title: result.title || result.url, uri: result.url };
                if (!collectedSources.has(result.url)) {
                  sendEvent({ type: 'sources', sources: [sourceEntry] });
                }
                collectedSources.set(result.url, sourceEntry);
              }

              sendEvent({
                type: 'browse',
                url: result.url,
                title: result.title,
                status: result.status,
                excerpt: result.excerpt.slice(0, 260),
                error: result.error,
              });

              toolOutputs.push({
                type: 'function_call_output',
                call_id: call.call_id,
                output: JSON.stringify({
                  url: result.url,
                  title: result.title,
                  description: result.description,
                  headings: result.headings,
                  contentExcerpt: result.excerpt,
                  outboundLinks: result.links,
                  error: result.error || null,
                }),
              });
            }
          }

          nextInput = toolOutputs;

          if (turn === maxTurns - 1) {
            sendEvent({
              type: 'thought',
              text: 'Consolidating gathered evidence from browsed sources into final synthesis.',
            });
            const finalTurn = await client.responses.create({
              model: OPENAI_MODEL,
              instructions,
              previous_response_id: previousResponseId,
              input: [
                ...toolOutputs,
                {
                  role: 'user',
                  content:
                    'Synthesize all verified evidence gathered from your web searches and browsed webpages into a comprehensive analytical summary now.',
                },
              ],
            });
            rawFindingsText = finalTurn.output_text || rawFindingsText;
          }
        }

        sendEvent({
          type: 'phase',
          phase: 'synthesizing',
          label: 'Structuring verified research dossier and decision frameworks',
        });

        const sourceList = Array.from(collectedSources.values()).slice(0, 25);
        const browsedSummary = browsedPages
          .filter((p) => !p.error)
          .map((p) => `- ${p.title} (${p.url}): ${p.excerpt.slice(0, 900)}`)
          .join('\n');

        const synthesisPrompt = `Compile the final structured UDIAP Research Dossier based strictly on the autonomous research findings below.

Research Query: ${query.trim()}
${careerContext}
Search Queries Executed: ${searchQueriesExecuted.join(' | ') || 'Direct web inspection'}
Verified Browsed Pages:
${browsedSummary || 'None directly fetched'}
Verified Sources:
${sourceList.map((s, idx) => `[${idx + 1}] ${s.title} — ${s.uri}`).join('\n')}
Raw Analytical Findings:
${rawFindingsText}

Make reportMarkdown thorough, clear, well-organized with Markdown headings (##, ###), bullet lists, and inline citations like [Source Title](url).`;

        const structuredResponse = await client.responses.create({
          model: OPENAI_MODEL,
          input: synthesisPrompt,
          text: {
            format: {
              type: 'json_schema',
              name: 'research_dossier',
              strict: true,
              schema: {
                type: 'object',
                properties: {
                  executiveSummary: { type: 'string' },
                  keySignals: { type: 'array', items: { type: 'string' } },
                  decisionFrameworks: { type: 'array', items: { type: 'string' } },
                  competencyBenchmarks: { type: 'array', items: { type: 'string' } },
                  reportMarkdown: { type: 'string' },
                },
                required: [
                  'executiveSummary',
                  'keySignals',
                  'decisionFrameworks',
                  'competencyBenchmarks',
                  'reportMarkdown',
                ],
                additionalProperties: false,
              },
            },
          },
        });

        parsedDossier = JSON.parse((structuredResponse.output_text || '{}').trim());
        ranOpenAISuccessfully = true;
      } catch (openAiErr) {
        noteOpenAiQuotaHit(openAiErr);
        const formattedOpenAi = formatApiError(openAiErr);
        if (formattedOpenAi.status === 429 && getGeminiKey()) {
          sendEvent({
            type: 'thought',
            text: 'Primary OpenAI quota limit reached; switching seamlessly to Gemini research engine.',
          });
        } else {
          throw openAiErr;
        }
      }
    }

    if (!ranOpenAISuccessfully) {
      // Lightweight Gemini path when OPENAI_API_KEY is absent or exhausted
      const ai = getGeminiClient();
      const tools = [
        { googleSearch: {} },
        { urlContext: {} },
        { functionDeclarations: [browseWebpageGeminiTool] },
      ];
      const toolConfig = { includeServerSideToolInvocations: true };
      const conversation: Content[] = [{ role: 'user', parts: [{ text: initialInput }] }];
      const maxTurns = depth === 'deep' ? 2 : 1;

      for (let turn = 0; turn < maxTurns; turn++) {
        if (turn === 0) {
          sendEvent({
            type: 'phase',
            phase: 'searching',
            label: 'Executing live Google Search queries across authoritative sources',
          });
        }

        let response;
        const turnAttempts: Array<{ model: string; useSearch: boolean; thinking?: ThinkingLevel }> = [
          { model: 'gemini-3.5-flash-lite', useSearch: true },
          { model: 'gemini-4-hydrogen', useSearch: true, thinking: ThinkingLevel.LOW },
          ...(cleanedUrls.length > 0
            ? [{ model: 'gemini-3.5-flash-lite', useSearch: false }]
            : []),
        ];
        let turnError: unknown;
        for (const attempt of turnAttempts) {
          try {
            const attemptTools = attempt.useSearch
              ? tools
              : [{ functionDeclarations: [browseWebpageGeminiTool] }];
            response = await ai.models.generateContent({
              model: attempt.model,
              contents: conversation,
              config: {
                systemInstruction: instructions,
                tools: attemptTools,
                ...(attempt.useSearch ? { toolConfig } : {}),
                ...(attempt.thinking ? { thinkingConfig: { thinkingLevel: attempt.thinking } } : {}),
              },
            });
            turnError = undefined;
            break;
          } catch (err) {
            turnError = err;
            const formattedTurn = formatApiError(err);
            if (formattedTurn.status === 429 || formattedTurn.status === 503) {
              continue;
            }
            throw err;
          }
        }
        if (!response) {
          throw turnError;
        }

        const candidate = response.candidates?.[0];
        const grounding = candidate?.groundingMetadata;

        if (grounding?.webSearchQueries?.length) {
          const freshQueries = grounding.webSearchQueries.filter(
            (q) => !searchQueriesExecuted.includes(q)
          );
          if (freshQueries.length > 0) {
            searchQueriesExecuted.push(...freshQueries);
            sendEvent({ type: 'search', queries: freshQueries });
          }
        }

        if (grounding?.groundingChunks?.length) {
          const newSources: { title: string; uri: string }[] = [];
          for (const chunk of grounding.groundingChunks) {
            const uri = chunk.web?.uri;
            const title = chunk.web?.title || uri || 'Web Source';
            if (uri && !collectedSources.has(uri)) {
              const entry = { title, uri };
              collectedSources.set(uri, entry);
              newSources.push(entry);
            }
          }
          if (newSources.length > 0) {
            sendEvent({ type: 'sources', sources: newSources });
          }
        }

        if (candidate?.content) {
          conversation.push(candidate.content);
        }

        const calls = response.functionCalls;
        if (!calls || calls.length === 0) {
          rawFindingsText = response.text || rawFindingsText;
          break;
        }

        sendEvent({
          type: 'phase',
          phase: 'browsing',
          label: `Autonomously browsing ${calls.length} primary web ${calls.length === 1 ? 'source' : 'sources'}`,
        });

        const functionResponseParts = [];
        for (const call of calls) {
          if (call.name === 'browse_webpage') {
            const args = (call.args || {}) as { url?: string; purpose?: string };
            const targetUrl = String(args.url || '');
            const purpose = String(args.purpose || 'Verifying primary source content');
            sendEvent({ type: 'thought', text: `Visiting ${targetUrl} — ${purpose}` });
            const result = await browseWebpage(targetUrl);
            browsedPages.push(result);

            if (result.url && !result.error && !collectedSources.has(result.url)) {
              const sourceEntry = { title: result.title || result.url, uri: result.url };
              collectedSources.set(result.url, sourceEntry);
              sendEvent({ type: 'sources', sources: [sourceEntry] });
            }

            sendEvent({
              type: 'browse',
              url: result.url,
              title: result.title,
              status: result.status,
              excerpt: result.excerpt.slice(0, 260),
              error: result.error,
            });

            functionResponseParts.push({
              functionResponse: {
                id: call.id,
                name: call.name,
                response: {
                  url: result.url,
                  title: result.title,
                  description: result.description,
                  headings: result.headings,
                  contentExcerpt: result.excerpt,
                  outboundLinks: result.links,
                  error: result.error || null,
                },
              },
            });
          }
        }

        if (functionResponseParts.length > 0) {
          conversation.push({ role: 'user', parts: functionResponseParts });
        }

        if (turn === maxTurns - 1) {
          const finalTurn = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [
              ...conversation,
              {
                role: 'user',
                parts: [
                  {
                    text: 'Synthesize all verified evidence gathered into a comprehensive analytical summary now.',
                  },
                ],
              },
            ],
            config: {
              systemInstruction: instructions,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          rawFindingsText = finalTurn.text || rawFindingsText;
        }
      }

      sendEvent({
        type: 'phase',
        phase: 'synthesizing',
        label: 'Structuring verified research dossier and decision frameworks',
      });

      const sourceList = Array.from(collectedSources.values()).slice(0, 25);
      const structuredResponse = await generateGeminiStructured(
        ai,
        `Compile a structured JSON research dossier for: "${query.trim()}"\n${careerContext}\nSources:\n${sourceList.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}\nFindings:\n${rawFindingsText}`,
        {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            keySignals: { type: Type.ARRAY, items: { type: Type.STRING } },
            decisionFrameworks: { type: Type.ARRAY, items: { type: Type.STRING } },
            competencyBenchmarks: { type: Type.ARRAY, items: { type: Type.STRING } },
            reportMarkdown: { type: Type.STRING },
          },
          required: [
            'executiveSummary',
            'keySignals',
            'decisionFrameworks',
            'competencyBenchmarks',
            'reportMarkdown',
          ],
        }
      );
      parsedDossier = extractJsonObject(structuredResponse.text || '{}') as typeof parsedDossier;
    }

    const finalSources = Array.from(collectedSources.values()).slice(0, 25);
    sendEvent({
      type: 'complete',
      dossier: {
        query: query.trim(),
        careerTitle: careerProfile?.careerTitle || '',
        executiveSummary:
          parsedDossier.executiveSummary || rawFindingsText.slice(0, 600),
        keySignals: (parsedDossier.keySignals || []).slice(0, 10),
        decisionFrameworks: (parsedDossier.decisionFrameworks || []).slice(0, 6),
        competencyBenchmarks: (parsedDossier.competencyBenchmarks || []).slice(0, 8),
        reportMarkdown: parsedDossier.reportMarkdown || rawFindingsText,
        sources: finalSources,
        browsedUrls: browsedPages.filter((p) => !p.error).map((p) => p.url).slice(0, 15),
        searchQueries: searchQueriesExecuted,
      },
    });

    res.end();
  } catch (err) {
    const formatted = formatApiError(err);
    console.warn('Research agent notice:', formatted.message);
    sendEvent({ type: 'error', error: formatted.message });
    res.end();
  }
});

app.post('/api/interview/generate', async (req: Request, res: Response) => {
  try {
    const {
      careerProfile,
      dossier = null,
      focusMode = 'Comprehensive Career & Decision Assessment',
      questionCount = 6,
    } = req.body as {
      careerProfile?: {
        careerTitle: string;
        industry: string;
        experienceLevel: string;
        targetCompanies?: string;
        decisionFocus?: string;
      };
      dossier?: {
        query?: string;
        executiveSummary?: string;
        keySignals?: string[];
      } | null;
      focusMode?: string;
      questionCount?: number;
    };

    if (!careerProfile?.careerTitle || !careerProfile?.industry) {
      res.status(400).json({
        error: 'A registered career profile (title and industry) is required to generate an interview.',
      });
      return;
    }

    const clampedCount = Math.min(Math.max(Number(questionCount) || 6, 3), 10);

    const buildGenerationPrompt = (benchmarksBlock: string) => `Design a tailored, high-rigor ${clampedCount}-question interview for a candidate who has registered the following career profile on UDIAP (Understand How You Think and Decide):

Registered Career Profile:
- Career Title: ${careerProfile.careerTitle}
- Industry: ${careerProfile.industry}
- Seniority Level: ${careerProfile.experienceLevel}
- Target Organizations / Context: ${careerProfile.targetCompanies || 'Leading organizations in the sector'}
- Registered Focus / Cognitive Priorities: ${careerProfile.decisionFocus || 'Strategic judgment, domain depth, and trade-off calibration'}
- Interview Focus Mode: ${focusMode}

${
  dossier?.executiveSummary
    ? `Attached Autonomous Research Dossier (${dossier.query || 'Career Intelligence'}):\nSummary: ${dossier.executiveSummary}\nKey Signals:\n${(dossier.keySignals || []).map((s) => `- ${s}`).join('\n')}`
    : benchmarksBlock
      ? `Current Market Benchmarks:\n${benchmarksBlock}`
      : 'Use up-to-date 2026 industry expectations for this registered career.'
}

Create ${clampedCount} distinct questions balanced across:
1. "Decision & Judgment" (real-world ambiguous trade-offs testing how they think and decide)
2. "Domain & Technical Mastery" (specific to ${careerProfile.careerTitle} at ${careerProfile.experienceLevel} level)
3. "Strategic Leadership" (stakeholder alignment, failure recovery, strategic ownership)

Every question must feel tailored specifically to ${careerProfile.careerTitle}, never generic boilerplate. Give each question a clean id like q1, q2, etc.`;

    if (isOpenAIAvailable()) {
      try {
        const client = getOpenAIClient();
        const verificationSources: { title: string; uri: string }[] = [];

        const response = await client.responses.create({
          model: OPENAI_MODEL,
          input: buildGenerationPrompt(''),
          tools: dossier?.executiveSummary
            ? undefined
            : [{ type: 'web_search', external_web_access: true, search_context_size: 'low' }],
          text: {
            format: {
              type: 'json_schema',
              name: 'career_interview',
              strict: true,
              schema: {
                type: 'object',
                properties: {
                  roleContextSummary: { type: 'string' },
                  questions: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        category: { type: 'string' },
                        difficulty: { type: 'string' },
                        competencyTested: { type: 'string' },
                        decisionDimension: { type: 'string' },
                        prompt: { type: 'string' },
                        rubricSignals: { type: 'array', items: { type: 'string' } },
                        followUpProbe: { type: 'string' },
                      },
                      required: [
                        'id',
                        'category',
                        'difficulty',
                        'competencyTested',
                        'decisionDimension',
                        'prompt',
                        'rubricSignals',
                        'followUpProbe',
                      ],
                      additionalProperties: false,
                    },
                  },
                },
                required: ['roleContextSummary', 'questions'],
                additionalProperties: false,
              },
            },
          },
        });

        const seen = new Set<string>();
        for (const item of response.output) {
          if (item.type === 'message') {
            for (const part of item.content) {
              if (part.type === 'output_text') {
                for (const ann of part.annotations || []) {
                  if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
                    seen.add(ann.url);
                    verificationSources.push({
                      title: ann.title || ann.url,
                      uri: ann.url,
                    });
                  }
                }
              }
            }
          }
        }

        const parsed = JSON.parse((response.output_text || '{}').trim()) as {
          roleContextSummary?: string;
          questions?: Array<Record<string, unknown>>;
        };

        res.json({
          focusMode,
          roleContextSummary: parsed.roleContextSummary || '',
          questions: parsed.questions || [],
          sources: verificationSources.slice(0, 8),
        });
        return;
      } catch (openAiErr) {
        noteOpenAiQuotaHit(openAiErr);
        const formattedOpenAi = formatApiError(openAiErr);
        if (!(formattedOpenAi.status === 429 && getGeminiKey())) {
          throw openAiErr;
        }
        console.warn('OpenAI quota/rate-limit hit on interview generate; falling back to Gemini.');
      }
    }

    // Single lightweight Gemini call when OPENAI_API_KEY is absent or exhausted
    const ai = getGeminiClient();
    const response = await generateGeminiStructured(
      ai,
      `${buildGenerationPrompt('')}\n\nRespond ONLY with valid JSON matching keys: roleContextSummary (string) and questions (array of { id, category, difficulty, competencyTested, decisionDimension, prompt, rubricSignals: string[], followUpProbe }).`,
      {
        type: Type.OBJECT,
        properties: {
          roleContextSummary: { type: Type.STRING },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                category: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                competencyTested: { type: Type.STRING },
                decisionDimension: { type: Type.STRING },
                prompt: { type: Type.STRING },
                rubricSignals: { type: Type.ARRAY, items: { type: Type.STRING } },
                followUpProbe: { type: Type.STRING },
              },
              required: [
                'id',
                'category',
                'difficulty',
                'competencyTested',
                'decisionDimension',
                'prompt',
                'rubricSignals',
                'followUpProbe',
              ],
            },
          },
        },
        required: ['roleContextSummary', 'questions'],
      }
    );

    const parsed = extractJsonObject(response.text || '{}') as {
      roleContextSummary?: string;
      questions?: Array<Record<string, unknown>>;
    };

    res.json({
      focusMode,
      roleContextSummary: parsed.roleContextSummary || '',
      questions: parsed.questions || [],
      sources: [],
    });
  } catch (err) {
    const formatted = formatApiError(err);
    console.warn('Interview generate notice:', formatted.message);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/interview/evaluate', async (req: Request, res: Response) => {
  try {
    const { careerProfile, questions, answers } = req.body as {
      careerProfile?: {
        careerTitle: string;
        industry: string;
        experienceLevel: string;
      };
      questions?: Array<{
        id: string;
        category: string;
        competencyTested: string;
        decisionDimension: string;
        prompt: string;
        rubricSignals: string[];
      }>;
      answers?: Array<{
        questionId: string;
        answerText: string;
      }>;
    };

    if (!careerProfile?.careerTitle || !Array.isArray(questions) || !Array.isArray(answers)) {
      res.status(400).json({ error: 'Career profile, questions, and answers are required.' });
      return;
    }

    const qaTranscript = questions
      .map((q, index) => {
        const match = answers.find((a) => a.questionId === q.id);
        return `Question ${index + 1} [${q.id}] (${q.category} · ${q.decisionDimension}):
Prompt: ${q.prompt}
Rubric Signals: ${q.rubricSignals.join('; ')}
Candidate Answer: ${match?.answerText?.trim() || '(No answer provided)'}`;
      })
      .join('\n\n---\n\n');

    const evalPrompt = `You are a senior career assessor and cognitive decision-intelligence evaluator for ${careerProfile.experienceLevel} ${careerProfile.careerTitle} candidates in ${careerProfile.industry}.

Evaluate the candidate's interview transcript below honestly, specifically, and constructively. Do not inflate scores if answers are vague or empty. Return an evaluation entry for every questionId in the transcript.

Transcript:
${qaTranscript}`;

    if (isOpenAIAvailable()) {
      try {
        const client = getOpenAIClient();
        const response = await client.responses.create({
          model: OPENAI_MODEL,
          input: evalPrompt,
          text: {
            format: {
              type: 'json_schema',
              name: 'interview_evaluation',
              strict: true,
              schema: {
                type: 'object',
                properties: {
                  overallScore: { type: 'number' },
                  overallSummary: { type: 'string' },
                  decisionStyleInsight: { type: 'string' },
                  evaluations: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        questionId: { type: 'string' },
                        score: { type: 'number' },
                        strengths: { type: 'array', items: { type: 'string' } },
                        gaps: { type: 'array', items: { type: 'string' } },
                        improvedApproach: { type: 'string' },
                      },
                      required: [
                        'questionId',
                        'score',
                        'strengths',
                        'gaps',
                        'improvedApproach',
                      ],
                      additionalProperties: false,
                    },
                  },
                },
                required: [
                  'overallScore',
                  'overallSummary',
                  'decisionStyleInsight',
                  'evaluations',
                ],
                additionalProperties: false,
              },
            },
          },
        });

        const parsed = JSON.parse((response.output_text || '{}').trim());
        res.json(parsed);
        return;
      } catch (openAiErr) {
        noteOpenAiQuotaHit(openAiErr);
        const formattedOpenAi = formatApiError(openAiErr);
        if (!(formattedOpenAi.status === 429 && getGeminiKey())) {
          throw openAiErr;
        }
        console.warn('OpenAI quota/rate-limit hit on interview evaluate; falling back to Gemini.');
      }
    }

    // Lightweight Gemini fallback
    const ai = getGeminiClient();
    const response = await generateGeminiStructured(ai, evalPrompt, {
      type: Type.OBJECT,
      properties: {
        overallScore: { type: Type.NUMBER },
        overallSummary: { type: Type.STRING },
        decisionStyleInsight: { type: Type.STRING },
        evaluations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionId: { type: Type.STRING },
              score: { type: Type.NUMBER },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvedApproach: { type: Type.STRING },
            },
            required: [
              'questionId',
              'score',
              'strengths',
              'gaps',
              'improvedApproach',
            ],
          },
        },
      },
      required: [
        'overallScore',
        'overallSummary',
        'decisionStyleInsight',
        'evaluations',
      ],
    });

    const parsed = extractJsonObject(response.text || '{}');
    res.json(parsed);
  } catch (err) {
    const formatted = formatApiError(err);
    console.warn('Interview evaluate notice:', formatted.message);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: unknown,
      req: Request,
      res: Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith('/api')) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
        return;
      }
      next(err);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UDIAP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
