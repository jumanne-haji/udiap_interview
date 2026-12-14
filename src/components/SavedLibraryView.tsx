import { useState } from 'react';
import { Briefcase, FileText, MessageSquareText, Search, Trash2 } from 'lucide-react';
import type { CareerInterview, CareerProfile, ResearchDossier } from '../types';

interface SavedLibraryViewProps {
  careers: CareerProfile[];
  activeCareerId: string | null;
  dossiers: ResearchDossier[];
  interviews: CareerInterview[];
  onSelectCareer: (careerId: string) => void;
  onDeleteCareer: (careerId: string) => void;
  onOpenRegistration: () => void;
  onOpenDossier: (dossier: ResearchDossier) => void;
  onDeleteDossier: (dossierId: string) => void;
  onOpenInterview: (interview: CareerInterview) => void;
  onDeleteInterview: (interviewId: string) => void;
}

export function SavedLibraryView({
  careers,
  activeCareerId,
  dossiers,
  interviews,
  onSelectCareer,
  onDeleteCareer,
  onOpenRegistration,
  onOpenDossier,
  onDeleteDossier,
  onOpenInterview,
  onDeleteInterview,
}: SavedLibraryViewProps) {
  const [filterText, setFilterText] = useState('');
  const [tab, setTab] = useState<'careers' | 'dossiers' | 'interviews'>('careers');

  const q = filterText.trim().toLowerCase();

  const filteredCareers = careers.filter(
    (c) =>
      !q ||
      c.careerTitle.toLowerCase().includes(q) ||
      c.industry.toLowerCase().includes(q)
  );

  const filteredDossiers = dossiers.filter(
    (d) =>
      !q ||
      d.query.toLowerCase().includes(q) ||
      (d.careerTitle || '').toLowerCase().includes(q)
  );

  const filteredInterviews = interviews.filter(
    (i) =>
      !q ||
      i.careerTitle.toLowerCase().includes(q) ||
      i.focusMode.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6 pb-16">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Saved Career Library</h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage your registered career tracks, autonomous web research dossiers, and
              completed career interviews.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRegistration}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add Career Track
          </button>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-slate-200">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('careers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md tabular-nums transition-colors cursor-pointer ${
                tab === 'careers'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Careers ({careers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('dossiers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md tabular-nums transition-colors cursor-pointer ${
                tab === 'dossiers'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Research Dossiers ({dossiers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('interviews')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md tabular-nums transition-colors cursor-pointer ${
                tab === 'interviews'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Interviews ({interviews.length})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter saved records..."
              className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
        </div>
      </div>

      {tab === 'careers' && (
        <div className="space-y-3">
          {filteredCareers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
              <Briefcase className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900">
                No registered career profiles found
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Register your career track to personalize autonomous research and interviews.
              </p>
            </div>
          ) : (
            filteredCareers.map((c) => {
              const isActive = c.id === activeCareerId;
              return (
                <div
                  key={c.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-xs text-slate-500">
                      {c.industry} · {c.experienceLevel}
                      {isActive && ' · Active Track'}
                    </div>
                    <h2 className="mt-1 text-base font-bold text-slate-900">
                      {c.careerTitle}
                    </h2>
                    {c.decisionFocus && (
                      <p className="mt-1 text-sm text-slate-600">{c.decisionFocus}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectCareer(c.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                      >
                        Set Active
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete ${c.careerTitle}`}
                      onClick={() => onDeleteCareer(c.id)}
                      className="p-2 text-slate-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'dossiers' && (
        <div className="space-y-3">
          {filteredDossiers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
              <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900">
                No saved research dossiers yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Run an autonomous web research investigation to generate and archive dossiers.
              </p>
            </div>
          ) : (
            filteredDossiers.map((d) => (
              <div
                key={d.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 tabular-nums">
                    {d.careerTitle || 'General Research'} · {d.sources.length} sources ·{' '}
                    {d.browsedUrls.length} pages browsed
                  </div>
                  <h2 className="mt-1 text-base font-bold text-slate-900 truncate">
                    {d.query}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 line-clamp-2">
                    {d.executiveSummary}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenDossier(d)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Open Dossier
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete dossier ${d.query}`}
                    onClick={() => onDeleteDossier(d.id)}
                    className="p-2 text-slate-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'interviews' && (
        <div className="space-y-3">
          {filteredInterviews.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
              <MessageSquareText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900">
                No career interviews generated yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Open the Career Interview studio to create a tailored interview for your
                registered career.
              </p>
            </div>
          ) : (
            filteredInterviews.map((iv) => (
              <div
                key={iv.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {iv.careerTitle} · {iv.questions.length} questions ·{' '}
                    {iv.status === 'completed'
                      ? `Completed (${Math.round(iv.overallScore ?? 0)}/100)`
                      : 'In Progress'}
                  </div>
                  <h2 className="mt-1 text-base font-bold text-slate-900">
                    {iv.focusMode}
                  </h2>
                  {iv.overallSummary && (
                    <p className="mt-1 text-sm text-slate-600 line-clamp-2">
                      {iv.overallSummary}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenInterview(iv)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {iv.status === 'completed' ? 'Review Debrief' : 'Resume Interview'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete interview ${iv.focusMode}`}
                    onClick={() => onDeleteInterview(iv.id)}
                    className="p-2 text-slate-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
