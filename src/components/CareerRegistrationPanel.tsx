import { useState, type FormEvent } from 'react';
import { Briefcase, Check, X } from 'lucide-react';
import {
  EXPERIENCE_LEVELS,
  FIELD_LIMITS,
  type CareerProfile,
  type ExperienceLevel,
} from '../types';

interface CareerRegistrationPanelProps {
  initialCareer?: CareerProfile | null;
  isSaving: boolean;
  isAuthenticated: boolean;
  onSave: (data: {
    careerTitle: string;
    industry: string;
    experienceLevel: ExperienceLevel;
    targetCompanies: string;
    decisionFocus: string;
  }) => Promise<void>;
  onCancel?: () => void;
}

const CAREER_EXAMPLES: {
  careerTitle: string;
  industry: string;
  experienceLevel: ExperienceLevel;
  targetCompanies: string;
  decisionFocus: string;
}[] = [
  {
    careerTitle: 'Staff Distributed Systems Engineer',
    industry: 'Cloud Infrastructure',
    experienceLevel: 'Staff / Principal',
    targetCompanies: 'Cloudflare, Datadog, Stripe',
    decisionFocus:
      'Consensus trade-offs, multi-region failover judgment, incident triage under latency spikes',
  },
  {
    careerTitle: 'Quantitative Risk Strategist',
    industry: 'Institutional Finance',
    experienceLevel: 'Senior',
    targetCompanies: 'Two Sigma, Jane Street, Citadel',
    decisionFocus:
      'Tail-risk calibration, model uncertainty governance, capital allocation under regime shifts',
  },
  {
    careerTitle: 'Clinical Product Director',
    industry: 'Biotechnology & HealthTech',
    experienceLevel: 'Executive',
    targetCompanies: 'Roche, Tempus, Flatiron Health',
    decisionFocus:
      'FDA evidence thresholds, clinical workflow trade-offs, cross-functional regulatory alignment',
  },
];

export function CareerRegistrationPanel({
  initialCareer,
  isSaving,
  isAuthenticated,
  onSave,
  onCancel,
}: CareerRegistrationPanelProps) {
  const [careerTitle, setCareerTitle] = useState(initialCareer?.careerTitle || '');
  const [industry, setIndustry] = useState(initialCareer?.industry || '');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    initialCareer?.experienceLevel || 'Senior'
  );
  const [targetCompanies, setTargetCompanies] = useState(
    initialCareer?.targetCompanies || ''
  );
  const [decisionFocus, setDecisionFocus] = useState(
    initialCareer?.decisionFocus || ''
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (careerTitle.trim().length < FIELD_LIMITS.careerTitleMin) {
      setValidationError('Please enter your career role title (at least 2 characters).');
      return;
    }
    if (industry.trim().length < FIELD_LIMITS.industryMin) {
      setValidationError('Please specify the industry or domain (at least 2 characters).');
      return;
    }

    try {
      await onSave({
        careerTitle: careerTitle.trim(),
        industry: industry.trim(),
        experienceLevel,
        targetCompanies: targetCompanies.trim(),
        decisionFocus: decisionFocus.trim(),
      });
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Could not save career registration.'
      );
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8">
      <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {initialCareer ? 'Update Registered Career' : 'Register Your Career Track'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            The autonomous research agent and interview studio calibrate every inquiry and
            scenario directly to your registered career.
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close registration form"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {!isAuthenticated && (
        <div className="mt-5 px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-700">
          Working in local session mode. Sign in with Google in the top bar anytime to save
          your registered career, research dossiers, and interview scores to your account.
        </div>
      )}

      <div className="mt-5">
        <p className="text-xs font-medium text-slate-500 mb-2">
          Quick-fill career presets
        </p>
        <div className="flex flex-wrap gap-2">
          {CAREER_EXAMPLES.map((preset) => (
            <button
              key={preset.careerTitle}
              type="button"
              onClick={() => {
                setCareerTitle(preset.careerTitle);
                setIndustry(preset.industry);
                setExperienceLevel(preset.experienceLevel);
                setTargetCompanies(preset.targetCompanies);
                setDecisionFocus(preset.decisionFocus);
                setValidationError(null);
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {preset.careerTitle}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="career-title"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Registered Career / Role Title
            </label>
            <input
              id="career-title"
              type="text"
              required
              maxLength={FIELD_LIMITS.careerTitleMax}
              value={careerTitle}
              onChange={(e) => setCareerTitle(e.target.value)}
              placeholder="e.g., Principal Machine Learning Architect"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
            />
          </div>

          <div>
            <label
              htmlFor="career-industry"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Industry / Sector
            </label>
            <input
              id="career-industry"
              type="text"
              required
              maxLength={FIELD_LIMITS.industryMax}
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g., FinTech, Robotics, Healthcare AI"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="career-level"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Seniority Level
            </label>
            <select
              id="career-level"
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
            >
              {EXPERIENCE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="career-companies"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Target Organizations (Optional)
            </label>
            <input
              id="career-companies"
              type="text"
              maxLength={FIELD_LIMITS.targetCompaniesMax}
              value={targetCompanies}
              onChange={(e) => setTargetCompanies(e.target.value)}
              placeholder="e.g., Anthropic, Stripe, Scale AI"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="career-focus"
            className="block text-sm font-medium text-slate-800 mb-1.5"
          >
            Decision-Making &amp; Specialization Priorities (Optional)
          </label>
          <textarea
            id="career-focus"
            rows={3}
            maxLength={FIELD_LIMITS.decisionFocusMax}
            value={decisionFocus}
            onChange={(e) => setDecisionFocus(e.target.value)}
            placeholder="Describe the core trade-offs, architectures, or domain decisions you want researched and tested in interviews."
            className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
          />
        </div>

        {validationError && (
          <p role="alert" className="text-sm text-red-700 font-medium">
            {validationError}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isSaving ? (
              <span>Saving Registration...</span>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>{initialCareer ? 'Save Career Profile' : 'Register Career Track'}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ActiveCareerBanner({
  career,
  onEdit,
  onRunResearch,
  onStartInterview,
}: {
  career: CareerProfile | null;
  onEdit: () => void;
  onRunResearch: () => void;
  onStartInterview: () => void;
}) {
  if (!career) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Briefcase className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              No Career Track Registered Yet
            </h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Register your target career so the AI agent can research industry standards and
              generate a tailored interview.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Register Career
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
          <span>Registered Career</span>
          <span aria-hidden="true">·</span>
          <span>{career.industry}</span>
          <span aria-hidden="true">·</span>
          <span>{career.experienceLevel}</span>
        </div>
        <h3 className="mt-1 text-lg font-bold text-slate-900">{career.careerTitle}</h3>
        {career.decisionFocus && (
          <p className="mt-1 text-sm text-slate-600 line-clamp-1">{career.decisionFocus}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onEdit}
          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Edit Career
        </button>
        <button
          type="button"
          onClick={onRunResearch}
          className="px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Research This Career
        </button>
        <button
          type="button"
          onClick={onStartInterview}
          className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Generate Career Interview
        </button>
      </div>
    </div>
  );
}
