import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Eye,
  EyeOff,
  Loader2,
  Play,
  RotateCcw,
} from 'lucide-react';
import type {
  CareerInterview,
  CareerProfile,
  InterviewAnswerRecord,
  ResearchDossier,
} from '../types';

interface InterviewStudioViewProps {
  activeCareer: CareerProfile | null;
  dossiers: ResearchDossier[];
  activeInterview: CareerInterview | null;
  preselectedDossierId?: string | null;
  onOpenRegistration: () => void;
  onCreateInterview: (input: {
    careerId: string;
    careerTitle: string;
    dossierId?: string;
    focusMode: string;
    roleContextSummary?: string;
    questions: CareerInterview['questions'];
  }) => Promise<CareerInterview>;
  onSaveDraft: (interviewId: string, answers: InterviewAnswerRecord[]) => Promise<void>;
  onCompleteInterview: (
    interviewId: string,
    result: {
      answers: InterviewAnswerRecord[];
      overallScore: number;
      overallSummary: string;
      decisionStyleInsight: string;
    }
  ) => Promise<void>;
}

const FOCUS_MODES = [
  'Comprehensive Career & Decision Assessment',
  'High-Stakes Decision & Trade-Off Round',
  'Domain & Technical Mastery Deep Dive',
  'Executive & Stakeholder Leadership',
];

export function InterviewStudioView({
  activeCareer,
  dossiers,
  activeInterview,
  preselectedDossierId,
  onOpenRegistration,
  onCreateInterview,
  onSaveDraft,
  onCompleteInterview,
}: InterviewStudioViewProps) {
  const [focusMode, setFocusMode] = useState(FOCUS_MODES[0]);
  const [questionCount, setQuestionCount] = useState(6);
  const [selectedDossierId, setSelectedDossierId] = useState<string>(
    preselectedDossierId || ''
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [session, setSession] = useState<CareerInterview | null>(activeInterview);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answerMap, setAnswerMap] = useState<Record<string, string>>({});
  const [showRubric, setShowRubric] = useState(false);

  useEffect(() => {
    if (preselectedDossierId) {
      setSelectedDossierId(preselectedDossierId);
    }
  }, [preselectedDossierId]);

  useEffect(() => {
    setSession(activeInterview);
    setCurrentIdx(0);
    if (activeInterview) {
      const nextMap: Record<string, string> = {};
      for (const ans of activeInterview.answers || []) {
        nextMap[ans.questionId] = ans.answerText;
      }
      setAnswerMap(nextMap);
    } else {
      setAnswerMap({});
    }
  }, [activeInterview]);

  const handleGenerate = async () => {
    if (!activeCareer) return;
    setIsGenerating(true);
    setErrorMsg(null);

    const attachedDossier = dossiers.find((d) => d.id === selectedDossierId) || null;

    try {
      const response = await fetch('/api/interview/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          careerProfile: {
            careerTitle: activeCareer.careerTitle,
            industry: activeCareer.industry,
            experienceLevel: activeCareer.experienceLevel,
            targetCompanies: activeCareer.targetCompanies,
            decisionFocus: activeCareer.decisionFocus,
          },
          dossier: attachedDossier
            ? {
                query: attachedDossier.query,
                executiveSummary: attachedDossier.executiveSummary,
                keySignals: attachedDossier.keySignals,
              }
            : null,
          focusMode,
          questionCount,
        }),
      });

      const rawBody = await response.text();
      if (rawBody.trimStart().startsWith('<')) {
        throw new Error(
          `The server returned an HTML page (HTTP ${response.status}) instead of JSON. Please wait a moment and retry.`
        );
      }

      let data: {
        error?: string;
        focusMode?: string;
        roleContextSummary?: string;
        questions?: CareerInterview['questions'];
      };
      try {
        data = JSON.parse(rawBody);
      } catch {
        throw new Error(`Unexpected response from server (HTTP ${response.status}).`);
      }

      if (!response.ok || data.error) {
        throw new Error(data.error || 'Failed to generate career interview.');
      }

      const created = await onCreateInterview({
        careerId: activeCareer.id,
        careerTitle: activeCareer.careerTitle,
        dossierId: attachedDossier?.id || '',
        focusMode: data.focusMode || focusMode,
        roleContextSummary: data.roleContextSummary,
        questions: data.questions || [],
      });

      setSession(created);
      setCurrentIdx(0);
      setAnswerMap({});
      setShowRubric(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate tailored interview.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const buildAnswerRecords = (
    questions: CareerInterview['questions']
  ): InterviewAnswerRecord[] => {
    return questions.map((q) => ({
      questionId: q.id,
      answerText: (answerMap[q.id] || '').trim(),
    }));
  };

  const handleSaveProgress = async () => {
    if (!session || session.status === 'completed') return;
    setIsSavingDraft(true);
    setErrorMsg(null);
    try {
      const records = buildAnswerRecords(session.questions);
      await onSaveDraft(session.id, records);
      setSession({ ...session, answers: records });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save draft.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleSubmitForEvaluation = async () => {
    if (!session || !activeCareer) return;
    const records = buildAnswerRecords(session.questions);
    const hasAnyAnswer = records.some((r) => r.answerText.length > 0);
    if (!hasAnyAnswer) {
      setErrorMsg('Please answer at least one interview question before submitting.');
      return;
    }

    setIsEvaluating(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/interview/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          careerProfile: {
            careerTitle: activeCareer.careerTitle,
            industry: activeCareer.industry,
            experienceLevel: activeCareer.experienceLevel,
          },
          questions: session.questions,
          answers: records,
        }),
      });

      const rawBody = await response.text();
      if (rawBody.trimStart().startsWith('<')) {
        throw new Error(
          `The server returned an HTML page (HTTP ${response.status}) instead of JSON. Please wait a moment and retry.`
        );
      }

      let data: {
        error?: string;
        overallScore: number;
        overallSummary: string;
        decisionStyleInsight: string;
        evaluations: Array<{
          questionId: string;
          score: number;
          strengths: string[];
          gaps: string[];
          improvedApproach: string;
        }>;
      };
      try {
        data = JSON.parse(rawBody);
      } catch {
        throw new Error(`Unexpected evaluation response from server (HTTP ${response.status}).`);
      }

      if (!response.ok || data.error) {
        throw new Error(data.error || 'Evaluation failed.');
      }

      const enrichedAnswers: InterviewAnswerRecord[] = records.map((rec) => {
        const evalItem = data.evaluations.find((e) => e.questionId === rec.questionId);
        return {
          ...rec,
          score: evalItem?.score,
          strengths: evalItem?.strengths,
          gaps: evalItem?.gaps,
          improvedApproach: evalItem?.improvedApproach,
        };
      });

      await onCompleteInterview(session.id, {
        answers: enrichedAnswers,
        overallScore: data.overallScore,
        overallSummary: data.overallSummary,
        decisionStyleInsight: data.decisionStyleInsight,
      });

      setSession({
        ...session,
        status: 'completed',
        answers: enrichedAnswers,
        overallScore: data.overallScore,
        overallSummary: data.overallSummary,
        decisionStyleInsight: data.decisionStyleInsight,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to evaluate interview responses.'
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  if (!activeCareer) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-2xl mx-auto my-8">
        <h1 className="text-2xl font-bold text-slate-900">
          Register a Career to Generate Your Interview
        </h1>
        <p className="mt-3 text-sm text-slate-600 leading-relaxed">
          UDIAP generates interviews calibrated specifically to the career, seniority level,
          and decision-making demands you register.
        </p>
        <button
          type="button"
          onClick={onOpenRegistration}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
        >
          Register Your Career Track
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Career Interview Studio</span>
              <span aria-hidden="true">·</span>
              <span>{activeCareer.careerTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{activeCareer.experienceLevel}</span>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold text-slate-900">
              Generate Role-Calibrated Interview
            </h1>
          </div>

          {session && (
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setAnswerMap({});
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Configure New Interview</span>
            </button>
          )}
        </div>

        {!session && (
          <div className="mt-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label
                  htmlFor="interview-focus"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Assessment Focus
                </label>
                <select
                  id="interview-focus"
                  value={focusMode}
                  onChange={(e) => setFocusMode(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                >
                  {FOCUS_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="interview-dossier"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Ground in Research Dossier (Optional)
                </label>
                <select
                  id="interview-dossier"
                  value={selectedDossierId}
                  onChange={(e) => setSelectedDossierId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                >
                  <option value="">Auto-research live 2026 benchmarks</option>
                  {dossiers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.query.slice(0, 72)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-800 mb-1.5">
                  Question Count
                </span>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {[4, 6, 8].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionCount(cnt)}
                      className={`flex-1 py-2 text-xs font-medium rounded-md tabular-nums transition-colors cursor-pointer ${
                        questionCount === cnt
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cnt} Questions
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end pt-2">
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Calibrating Interview Questions...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>Generate Tailored Interview</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {session && session.status === 'in_progress' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Interview Questions ({session.questions.length})
              </h2>
              {session.roleContextSummary && (
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {session.roleContextSummary}
                </p>
              )}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              {session.questions.map((q, idx) => {
                const answered = (answerMap[q.id] || '').trim().length > 0;
                const active = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono opacity-80 tabular-nums">
                        {String(idx + 1).padStart(2, '0')} · {q.category}
                      </p>
                      <p className="text-xs font-medium truncate mt-0.5">
                        {q.competencyTested}
                      </p>
                    </div>
                    {answered && (
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-emerald-300' : 'text-emerald-600'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <button
                type="button"
                disabled={isSavingDraft}
                onClick={handleSaveProgress}
                className="w-full py-2 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isSavingDraft ? 'Saving Draft...' : 'Save Progress Draft'}
              </button>

              <button
                type="button"
                disabled={isEvaluating}
                onClick={handleSubmitForEvaluation}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isEvaluating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Evaluating Decisions...</span>
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="w-4 h-4" />
                    <span>Submit &amp; Evaluate Interview</span>
                  </>
                )}
              </button>
            </div>
          </aside>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-6">
            {(() => {
              const q = session.questions[currentIdx];
              if (!q) return null;
              const currentText = answerMap[q.id] || '';
              const wordCount = currentText.trim()
                ? currentText.trim().split(/\s+/).length
                : 0;

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums text-slate-700 font-semibold">
                        Question {currentIdx + 1} of {session.questions.length}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{q.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.decisionDimension}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.difficulty}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowRubric((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
                    >
                      {showRubric ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide Evaluator Signals</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Evaluator Signals</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div>
                    <h3 className="text-lg md:text-xl font-semibold text-slate-900 leading-snug">
                      {q.prompt}
                    </h3>
                    <p className="mt-2 text-xs text-slate-500">
                      Competency evaluated: {q.competencyTested}
                    </p>
                  </div>

                  {showRubric && (
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                      <p className="text-xs font-semibold text-slate-900">
                        Target Rubric Signals
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                        {q.rubricSignals.map((sig, i) => (
                          <li key={i}>{sig}</li>
                        ))}
                      </ul>
                      <p className="pt-1 text-xs text-slate-600">
                        <strong className="text-slate-800">Follow-up probe:</strong>{' '}
                        {q.followUpProbe}
                      </p>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor={`answer-${q.id}`}
                      className="block text-sm font-medium text-slate-800 mb-2"
                    >
                      Your Structured Response
                    </label>
                    <textarea
                      id={`answer-${q.id}`}
                      rows={8}
                      value={currentText}
                      onChange={(e) =>
                        setAnswerMap((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Explain your reasoning, key trade-offs, assumptions, risks, and concrete execution steps..."
                      className="w-full px-4 py-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                    />
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono tabular-nums">{wordCount} words</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={currentIdx === 0}
                          onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                          className="text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={currentIdx >= session.questions.length - 1}
                          onClick={() =>
                            setCurrentIdx((i) =>
                              Math.min(session.questions.length - 1, i + 1)
                            )
                          }
                          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900 disabled:opacity-40 cursor-pointer"
                        >
                          <span>Next Question</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
                    >
                      {errorMsg}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {session && session.status === 'completed' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-emerald-700">
                  Completed Evaluation · {session.careerTitle}
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">
                  Interview &amp; Decision Intelligence Debrief
                </h2>
              </div>

              <div className="text-left md:text-right shrink-0">
                <p className="text-xs text-slate-500">Overall Readiness</p>
                <p className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                  {Math.round(session.overallScore ?? 0)} / 100
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Executive Assessment
                </h3>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                  {session.overallSummary}
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  How You Think &amp; Decide (UDIAP Profile)
                </h3>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                  {session.decisionStyleInsight}
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            {session.questions.map((q, idx) => {
              const ans = session.answers.find((a) => a.questionId === q.id);
              return (
                <div
                  key={q.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div className="text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-800">
                        {String(idx + 1).padStart(2, '0')}
                      </span>{' '}
                      · {q.category} · {q.decisionDimension}
                    </div>
                    <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                      Score: {Math.round(ans?.score ?? 0)} / 100
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900">{q.prompt}</h3>

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-xs font-medium text-slate-500 mb-1">
                      Your Response
                    </p>
                    <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {ans?.answerText || '(No response submitted)'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-xs font-semibold text-emerald-700">
                        Observed Strengths
                      </p>
                      <ul className="mt-1.5 list-disc pl-4 space-y-1 text-sm text-slate-700">
                        {(ans?.strengths || []).map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-amber-700">
                        Blind Spots &amp; Gaps
                      </p>
                      <ul className="mt-1.5 list-disc pl-4 space-y-1 text-sm text-slate-700">
                        {(ans?.gaps || []).map((g, i) => (
                          <li key={i}>{g}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {ans?.improvedApproach && (
                    <div className="pt-3 border-t border-slate-200">
                      <p className="text-xs font-semibold text-slate-900">
                        High-Leverage Improvement Blueprint
                      </p>
                      <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                        {ans.improvedApproach}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      )}
    </div>
  );
}
