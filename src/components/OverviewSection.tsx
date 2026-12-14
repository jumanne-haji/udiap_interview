import { useState } from 'react';
import { ArrowRight, Compass, Globe, MessageSquareText } from 'lucide-react';
import type { CareerProfile } from '../types';
import type { AppSection } from './TopBar';

interface OverviewSectionProps {
  activeCareer: CareerProfile | null;
  onNavigate: (section: AppSection) => void;
  onOpenRegistration: () => void;
  onLaunchCareerResearch: () => void;
}

export function OverviewSection({
  activeCareer,
  onNavigate,
  onOpenRegistration,
  onLaunchCareerResearch,
}: OverviewSectionProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [studioImgFailed, setStudioImgFailed] = useState(false);

  return (
    <div className="space-y-16 pb-16">
      <section className="pt-8 md:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-blue-700">
              Decision Intelligence · Autonomous Research · Career Readiness
            </p>
            <h1 className="mt-3 text-4xl md:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] text-balance">
              Understand how you think, research the market, master your career interview.
            </h1>
            <p className="mt-5 text-base md:text-lg text-slate-600 leading-relaxed max-w-[60ch]">
              UDIAP pairs an autonomous web-browsing research agent with a career-registered
              interview studio. Register your target career, deploy the agent to investigate
              live industry standards, and practice high-stakes judgment scenarios tailored to
              your exact role.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              {activeCareer ? (
                <button
                  type="button"
                  onClick={() => onNavigate('research')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                >
                  <span>Open Research Agent</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenRegistration}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                >
                  <span>Register Your Career</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('interview')}
                className="px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Open Interview Studio
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_research_workspace_1797241191067.jpg"
                  alt="Modern research and decision intelligence workspace"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[320px] bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-8 text-center">
                  <Compass className="w-10 h-10 text-slate-500 mb-3" />
                  <p className="text-sm font-semibold text-slate-700">
                    UDIAP Research &amp; Decision Workspace
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-b border-slate-200 bg-white rounded-xl border px-6 py-8 md:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="pt-2 md:pt-0">
            <h2 className="text-base font-semibold text-slate-900">
              01. Register Your Career Track
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Define your role title, industry sector, seniority level, and core decision
              trade-offs once. Your profile anchors every research brief and interview round.
            </p>
            <button
              type="button"
              onClick={onOpenRegistration}
              className="mt-4 text-sm font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              {activeCareer ? 'Update registered career' : 'Register career now'}
            </button>
          </div>

          <div className="pt-6 md:pt-0 md:pl-8">
            <h2 className="text-base font-semibold text-slate-900">
              02. Autonomous Web Investigation
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Deploy our research agent to search live web indexes, visit primary source
              pages directly, verify benchmarks, and compile cited executive dossiers.
            </p>
            <button
              type="button"
              onClick={activeCareer ? onLaunchCareerResearch : () => onNavigate('research')}
              className="mt-4 text-sm font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              {activeCareer ? 'Research registered career' : 'Launch research agent'}
            </button>
          </div>

          <div className="pt-6 md:pt-0 md:pl-8">
            <h2 className="text-base font-semibold text-slate-900">
              03. Decision-Calibrated Interviews
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Generate tailored multi-stage interviews combining domain mastery with
              real-world ambiguity scenarios, then receive structured feedback on how you
              decide.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('interview')}
              className="mt-4 text-sm font-medium text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Enter interview studio
            </button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-5">
          <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            {!studioImgFailed ? (
              <img
                src="/src/assets/images/career_interview_studio_1797241191081.jpg"
                alt="Executive career interview assessment studio"
                referrerPolicy="no-referrer"
                onError={() => setStudioImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full min-h-[280px] bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-8 text-center">
                <MessageSquareText className="w-10 h-10 text-slate-500 mb-3" />
                <p className="text-sm font-semibold text-slate-700">
                  Career Interview Assessment Studio
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-center bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Globe className="w-4 h-4 text-blue-700" />
            <span>Live Web Grounding · Decision Science Rubric</span>
          </div>
          <h2 className="mt-3 text-2xl md:text-3xl font-bold text-slate-900 text-balance">
            From live web intelligence to role-specific interview mastery.
          </h2>
          <p className="mt-3 text-sm md:text-base text-slate-600 leading-relaxed">
            Traditional interview prep relies on static question banks. UDIAP actively browses
            current engineering blogs, industry standards, regulatory shifts, and company
            briefs before synthesizing questions tailored to your registered career—and scores
            both technical precision and decision-making clarity.
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-slate-200">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Transparent Agent Proof of Work
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Watch every search query, visited webpage, and verified citation stream in real
                time as the dossier takes shape.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Cognitive Decision Debriefs
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Every interview evaluation surfaces how you weigh trade-offs, uncertainty, and
                risk under pressure.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
