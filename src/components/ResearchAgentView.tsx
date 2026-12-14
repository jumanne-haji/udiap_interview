import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  type AgentTimelineEvent,
  type CareerProfile,
  type ResearchDossier,
} from '../types';
import { MarkdownView } from './MarkdownView';

interface ResearchAgentViewProps {
  activeCareer: CareerProfile | null;
  activeDossier: ResearchDossier | null;
  isAuthenticated: boolean;
  initialAutoPrompt?: string | null;
  onClearAutoPrompt?: () => void;
  onDossierComplete: (
    dossier: Omit<ResearchDossier, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => Promise<ResearchDossier>;
  onGenerateInterviewFromDossier: (dossier: ResearchDossier) => void;
  onOpenRegistration: () => void;
}

export function ResearchAgentView({
  activeCareer,
  activeDossier,
  isAuthenticated,
  initialAutoPrompt,
  onClearAutoPrompt,
  onDossierComplete,
  onGenerateInterviewFromDossier,
  onOpenRegistration,
}: ResearchAgentViewProps) {
  const [query, setQuery] = useState('');
  const [seedUrlsText, setSeedUrlsText] = useState('');
  const [depth, setDepth] = useState<'standard' | 'deep'>('deep');
  const [isRunning, setIsRunning] = useState(false);
  const [currentPhase, setCurrentPhase] = useState<string>('');
  const [timeline, setTimeline] = useState<AgentTimelineEvent[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [displayedDossier, setDisplayedDossier] = useState<ResearchDossier | null>(
    activeDossier
  );
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const autoTriggeredRef = useRef<string | null>(null);

  useEffect(() => {
    if (activeDossier) {
      setDisplayedDossier(activeDossier);
    }
  }, [activeDossier]);

  const runResearch = async (promptText: string, urlsText = seedUrlsText) => {
    const trimmed = promptText.trim();
    if (trimmed.length < FIELD_LIMITS.queryMin || isRunning) {
      setErrorMessage('Please enter a research objective (at least 2 characters).');
      return;
    }

    setIsRunning(true);
    setErrorMessage(null);
    setSavedConfirmed(false);
    setTimeline([]);
    setCurrentPhase('Initializing autonomous agent...');

    const seedUrls = urlsText
      .split(/[\n,\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.startsWith('http://') || s.startsWith('https://'))
      .slice(0, 6);

    try {
      const response = await fetch('/api/agent/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          seedUrls,
          careerProfile: activeCareer
            ? {
                careerTitle: activeCareer.careerTitle,
                industry: activeCareer.industry,
                experienceLevel: activeCareer.experienceLevel,
                targetCompanies: activeCareer.targetCompanies,
                decisionFocus: activeCareer.decisionFocus,
              }
            : null,
          depth,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !response.body || contentType.includes('text/html')) {
        const text = await response.text();
        if (text.trimStart().startsWith('<')) {
          throw new Error(
            `Research service returned an HTML page (HTTP ${response.status}). Please retry shortly.`
          );
        }
        throw new Error(text || `Research request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const dataLine = rawEvent
            .split('\n')
            .find((line) => line.startsWith('data: '));
          if (!dataLine) continue;

          let payload: {
            type: string;
            phase?: string;
            label?: string;
            queries?: string[];
            url?: string;
            title?: string;
            status?: number;
            excerpt?: string;
            error?: string;
            text?: string;
            sources?: { title: string; uri: string }[];
            dossier?: Omit<ResearchDossier, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & {
              decisionFrameworks?: string[];
              competencyBenchmarks?: string[];
              searchQueries?: string[];
            };
          };
          try {
            payload = JSON.parse(dataLine.slice(6));
          } catch {
            continue;
          }

          const now = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });

          if (payload.type === 'phase') {
            setCurrentPhase(payload.label || payload.phase || 'Working...');
            setTimeline((prev) => [
              ...prev,
              {
                id: `${Date.now()}_${prev.length}`,
                type: 'phase',
                timestamp: now,
                phase: payload.phase,
                label: payload.label,
              },
            ]);
          } else if (payload.type === 'search' && payload.queries?.length) {
            setTimeline((prev) => [
              ...prev,
              {
                id: `${Date.now()}_${prev.length}`,
                type: 'search',
                timestamp: now,
                queries: payload.queries,
              },
            ]);
          } else if (payload.type === 'browse') {
            setTimeline((prev) => [
              ...prev,
              {
                id: `${Date.now()}_${prev.length}`,
                type: 'browse',
                timestamp: now,
                url: payload.url,
                title: payload.title,
                status: payload.status,
                excerpt: payload.excerpt,
                error: payload.error,
              },
            ]);
          } else if (payload.type === 'thought') {
            setTimeline((prev) => [
              ...prev,
              {
                id: `${Date.now()}_${prev.length}`,
                type: 'thought',
                timestamp: now,
                text: payload.text,
              },
            ]);
          } else if (payload.type === 'sources' && payload.sources?.length) {
            setTimeline((prev) => [
              ...prev,
              {
                id: `${Date.now()}_${prev.length}`,
                type: 'sources',
                timestamp: now,
                sources: payload.sources,
              },
            ]);
          } else if (payload.type === 'error') {
            setErrorMessage(payload.error || 'Research agent encountered an error.');
          } else if (payload.type === 'complete' && payload.dossier) {
            const saved = await onDossierComplete({
              ...payload.dossier,
              careerId: activeCareer?.id || '',
              careerTitle: activeCareer?.careerTitle || '',
            });
            setDisplayedDossier(saved);
            setSavedConfirmed(isAuthenticated);
            setCurrentPhase('Research dossier complete');
          }
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to complete autonomous research.'
      );
    } finally {
      setIsRunning(false);
    }
  };

  useEffect(() => {
    if (
      initialAutoPrompt &&
      autoTriggeredRef.current !== initialAutoPrompt &&
      !isRunning
    ) {
      autoTriggeredRef.current = initialAutoPrompt;
      setQuery(initialAutoPrompt);
      onClearAutoPrompt?.();
      void runResearch(initialAutoPrompt);
    }
  }, [initialAutoPrompt]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runResearch(query);
  };

  const quickTemplates = activeCareer
    ? [
        `Comprehensive 2026 market intelligence, hiring benchmarks, and high-stakes decision scenarios for ${activeCareer.experienceLevel} ${activeCareer.careerTitle} roles in ${activeCareer.industry}.`,
        `Compare top industry frameworks, technical architectures, and common strategic trade-offs evaluated in ${activeCareer.careerTitle} interviews${activeCareer.targetCompanies ? ` at ${activeCareer.targetCompanies}` : ''}.`,
        `Investigate emerging risks, regulatory or tooling shifts, and leadership competencies shaping ${activeCareer.industry} over the next 18 months.`,
      ]
    : [
        'Analyze current 2026 enterprise AI governance frameworks, risk trade-offs, and evaluation standards across regulated industries.',
        'Research how high-performing product & engineering teams structure architecture review boards and reversible vs. irreversible decisions.',
        'Investigate current market demand, compensation benchmarks, and core skill shifts for Principal Systems Architects in cloud infrastructure.',
      ];

  return (
    <div className="space-y-8 pb-16">
      <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Autonomous Web Research Agent
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Autonomously plans search queries, visits primary web pages directly, verifies
              sources, and compiles structured intelligence dossiers.
            </p>
          </div>

          {activeCareer ? (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => {
                const careerPrompt = `Perform deep 2026 market, competency, and decision-making research for a ${activeCareer.experienceLevel} ${activeCareer.careerTitle} in ${activeCareer.industry}${activeCareer.targetCompanies ? ` targeting ${activeCareer.targetCompanies}` : ''}.`;
                setQuery(careerPrompt);
                void runResearch(careerPrompt);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Research My Registered Career</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenRegistration}
              className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Register Career for Tailored Research
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="research-query"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Research Objective or Complex Question
            </label>
            <textarea
              id="research-query"
              rows={3}
              maxLength={FIELD_LIMITS.queryMax}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter any complex research task, market benchmark, technical investigation, or career intelligence brief..."
              className="w-full px-4 py-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-end">
            <div className="md:col-span-8">
              <label
                htmlFor="seed-urls"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Seed URLs to Inspect Directly (Optional, space or comma separated)
              </label>
              <input
                id="seed-urls"
                type="text"
                value={seedUrlsText}
                onChange={(e) => setSeedUrlsText(e.target.value)}
                placeholder="https://engineering.fb.com https://stripe.com/blog"
                className="w-full px-3.5 py-2.5 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
              />
            </div>

            <div className="md:col-span-4">
              <span className="block text-sm font-medium text-slate-800 mb-1.5">
                Investigation Depth
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDepth('standard')}
                  className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    depth === 'standard'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => setDepth('deep')}
                  className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    depth === 'deep'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Deep Browse
                </button>
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500 mb-2">
              Suggested research prompts
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {quickTemplates.map((tpl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setQuery(tpl)}
                  className="text-left p-3 text-xs text-slate-700 bg-slate-50 border border-slate-200 hover:border-slate-300 hover:bg-slate-100 rounded-lg transition-colors line-clamp-2 cursor-pointer"
                >
                  {tpl}
                </button>
              ))}
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              {activeCareer
                ? `Anchored to ${activeCareer.careerTitle} (${activeCareer.experienceLevel})`
                : 'General research mode'}
            </span>
            <button
              type="submit"
              disabled={isRunning}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Agent Researching...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>Start Autonomous Research</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {(isRunning || timeline.length > 0) && (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              {isRunning && (
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-blue-700 animate-pulse"
                />
              )}
              <h2 className="text-base font-semibold text-slate-900">
                Agent Execution Trace
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {currentPhase}
            </span>
          </div>

          <div className="mt-4 space-y-3 max-h-80 overflow-y-auto pr-1">
            {timeline.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-3 text-sm py-2 border-b border-slate-100 last:border-b-0"
              >
                <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0 pt-0.5">
                  {item.timestamp}
                </span>

                {item.type === 'phase' && (
                  <p className="font-medium text-slate-900">{item.label}</p>
                )}

                {item.type === 'search' && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-500">
                      Executed web searches
                    </p>
                    <ul className="space-y-0.5 text-xs font-mono text-slate-800">
                      {item.queries?.map((q, idx) => (
                        <li key={idx}>“{q}”</li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.type === 'browse' && (
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Globe className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      <span className="font-semibold text-slate-900 truncate max-w-md">
                        {item.title || item.url}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        HTTP {item.status}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-500 truncate">{item.url}</p>
                    {item.excerpt && !item.error && (
                      <p className="text-xs text-slate-600 line-clamp-2">{item.excerpt}</p>
                    )}
                    {item.error && (
                      <p className="text-xs text-amber-700">Note: {item.error}</p>
                    )}
                  </div>
                )}

                {item.type === 'thought' && (
                  <p className="text-xs text-slate-600">{item.text}</p>
                )}

                {item.type === 'sources' && (
                  <p className="text-xs text-slate-600">
                    Indexed {item.sources?.length} verified web{' '}
                    {item.sources?.length === 1 ? 'source' : 'sources'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {displayedDossier && (
        <article className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>Verified Research Dossier</span>
                {displayedDossier.careerTitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{displayedDossier.careerTitle}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {displayedDossier.sources.length} sources ·{' '}
                  {displayedDossier.browsedUrls.length} pages browsed
                </span>
                {savedConfirmed && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      Saved to library
                    </span>
                  </>
                )}
              </div>
              <h2 className="mt-2 text-2xl font-bold text-slate-900 text-balance">
                {displayedDossier.query}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onGenerateInterviewFromDossier(displayedDossier)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Generate Interview From Dossier</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Executive Summary</h3>
            <p className="mt-2 text-[15px] text-slate-700 leading-relaxed max-w-[75ch]">
              {displayedDossier.executiveSummary}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-6 border-t border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Key Market &amp; Domain Signals
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
                {displayedDossier.keySignals.map((signal, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {idx + 1}. {signal}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Decision Frameworks &amp; Trade-Offs
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
                {(displayedDossier.decisionFrameworks || []).length > 0 ? (
                  displayedDossier.decisionFrameworks?.map((fw, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {idx + 1}. {fw}
                    </li>
                  ))
                ) : (
                  <li className="text-slate-500">
                    Covered in the detailed analysis below.
                  </li>
                )}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Competency Benchmarks
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
                {(displayedDossier.competencyBenchmarks || []).length > 0 ? (
                  displayedDossier.competencyBenchmarks?.map((bench, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {idx + 1}. {bench}
                    </li>
                  ))
                ) : (
                  <li className="text-slate-500">
                    Covered in the detailed analysis below.
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200">
            <MarkdownView content={displayedDossier.reportMarkdown} />
          </div>

          {displayedDossier.sources.length > 0 && (
            <div className="pt-6 border-t border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Verified Web Sources ({displayedDossier.sources.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {displayedDossier.sources.map((src, idx) => (
                  <a
                    key={idx}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg hover:border-blue-400 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {src.title}
                      </p>
                      <p className="mt-0.5 text-xs font-mono text-slate-500 truncate">
                        {src.uri}
                      </p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </article>
      )}
    </div>
  );
}
