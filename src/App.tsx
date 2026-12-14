import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  completeInterviewSession,
  createCareerProfile,
  createInterviewSession,
  deleteCareerProfile,
  deleteInterviewSession,
  deleteResearchDossier,
  ensureUserProfile,
  loadInterviews,
  loadResearchDossiers,
  loadUserCareers,
  makeSafeId,
  saveInterviewDraft,
  saveResearchDossier,
  setActiveCareerId,
  updateCareerProfile,
} from './services/firestoreService';
import type {
  CareerInterview,
  CareerProfile,
  ExperienceLevel,
  InterviewAnswerRecord,
  ResearchDossier,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, type AppSection } from './components/TopBar';
import { OverviewSection } from './components/OverviewSection';
import {
  ActiveCareerBanner,
  CareerRegistrationPanel,
} from './components/CareerRegistrationPanel';
import { ResearchAgentView } from './components/ResearchAgentView';
import { InterviewStudioView } from './components/InterviewStudioView';
import { SavedLibraryView } from './components/SavedLibraryView';

function MainApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<AppSection>('overview');
  const [showRegistration, setShowRegistration] = useState(false);
  const [editingCareer, setEditingCareer] = useState<CareerProfile | null>(null);
  const [isSavingCareer, setIsSavingCareer] = useState(false);

  const [careers, setCareers] = useState<CareerProfile[]>([]);
  const [activeCareerIdState, setActiveCareerIdState] = useState<string | null>(null);
  const [dossiers, setDossiers] = useState<ResearchDossier[]>([]);
  const [activeDossier, setActiveDossier] = useState<ResearchDossier | null>(null);
  const [interviews, setInterviews] = useState<CareerInterview[]>([]);
  const [activeInterview, setActiveInterview] = useState<CareerInterview | null>(null);

  const [autoResearchPrompt, setAutoResearchPrompt] = useState<string | null>(null);
  const [preselectedDossierId, setPreselectedDossierId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      setAuthError(null);

      if (currentUser) {
        try {
          const [profile, loadedCareers, loadedDossiers, loadedInterviews] =
            await Promise.all([
              ensureUserProfile(currentUser),
              loadUserCareers(currentUser.uid),
              loadResearchDossiers(currentUser.uid),
              loadInterviews(currentUser.uid),
            ]);
          setCareers(loadedCareers);
          setDossiers(loadedDossiers);
          setInterviews(loadedInterviews);

          const chosenId =
            profile.activeCareerId &&
            loadedCareers.some((c) => c.id === profile.activeCareerId)
              ? profile.activeCareerId
              : loadedCareers[0]?.id || null;
          setActiveCareerIdState(chosenId);
        } catch (err) {
          console.error('Failed loading user data:', err);
          setAuthError(
            err instanceof Error ? err.message : 'Unable to load saved workspace data.'
          );
        }
      }
    });

    return unsubscribe;
  }, []);

  const activeCareer =
    careers.find((c) => c.id === activeCareerIdState) || careers[0] || null;

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.'
      );
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setCareers([]);
      setActiveCareerIdState(null);
      setDossiers([]);
      setActiveDossier(null);
      setInterviews([]);
      setActiveInterview(null);
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const handleSaveCareer = async (data: {
    careerTitle: string;
    industry: string;
    experienceLevel: ExperienceLevel;
    targetCompanies: string;
    decisionFocus: string;
  }) => {
    setIsSavingCareer(true);
    try {
      if (user) {
        if (editingCareer) {
          await updateCareerProfile(user.uid, editingCareer.id, data);
          setCareers((prev) =>
            prev.map((c) => (c.id === editingCareer.id ? { ...c, ...data } : c))
          );
          setActiveCareerIdState(editingCareer.id);
        } else {
          const created = await createCareerProfile(user.uid, data);
          setCareers((prev) => [created, ...prev]);
          setActiveCareerIdState(created.id);
        }
      } else {
        if (editingCareer) {
          setCareers((prev) =>
            prev.map((c) => (c.id === editingCareer.id ? { ...c, ...data } : c))
          );
        } else {
          const localCareer: CareerProfile = {
            id: makeSafeId('career'),
            userId: 'local_session',
            ...data,
          };
          setCareers((prev) => [localCareer, ...prev]);
          setActiveCareerIdState(localCareer.id);
        }
      }
      setShowRegistration(false);
      setEditingCareer(null);
    } finally {
      setIsSavingCareer(false);
    }
  };

  const handleSelectCareer = async (careerId: string) => {
    setActiveCareerIdState(careerId);
    if (user) {
      await setActiveCareerId(user.uid, careerId);
    }
  };

  const handleDeleteCareer = async (careerId: string) => {
    if (user) {
      await deleteCareerProfile(user.uid, careerId);
    }
    setCareers((prev) => {
      const next = prev.filter((c) => c.id !== careerId);
      if (activeCareerIdState === careerId) {
        setActiveCareerIdState(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleDossierComplete = async (
    dossier: Omit<ResearchDossier, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<ResearchDossier> => {
    if (user) {
      const saved = await saveResearchDossier(user.uid, dossier);
      setDossiers((prev) => [saved, ...prev]);
      setActiveDossier(saved);
      return saved;
    }

    const localDossier: ResearchDossier = {
      ...dossier,
      id: makeSafeId('dossier'),
      userId: 'local_session',
    };
    setDossiers((prev) => [localDossier, ...prev]);
    setActiveDossier(localDossier);
    return localDossier;
  };

  const handleDeleteDossier = async (dossierId: string) => {
    if (user) {
      await deleteResearchDossier(user.uid, dossierId);
    }
    setDossiers((prev) => prev.filter((d) => d.id !== dossierId));
    if (activeDossier?.id === dossierId) {
      setActiveDossier(null);
    }
  };

  const handleCreateInterview = async (input: {
    careerId: string;
    careerTitle: string;
    dossierId?: string;
    focusMode: string;
    roleContextSummary?: string;
    questions: CareerInterview['questions'];
  }): Promise<CareerInterview> => {
    if (user) {
      const created = await createInterviewSession(user.uid, input);
      const fullCreated: CareerInterview = {
        ...created,
        roleContextSummary: input.roleContextSummary,
      };
      setInterviews((prev) => [fullCreated, ...prev]);
      setActiveInterview(fullCreated);
      return fullCreated;
    }

    const localInterview: CareerInterview = {
      id: makeSafeId('interview'),
      userId: 'local_session',
      careerId: input.careerId,
      careerTitle: input.careerTitle,
      dossierId: input.dossierId,
      status: 'in_progress',
      focusMode: input.focusMode,
      roleContextSummary: input.roleContextSummary,
      questions: input.questions,
      answers: [],
    };
    setInterviews((prev) => [localInterview, ...prev]);
    setActiveInterview(localInterview);
    return localInterview;
  };

  const handleSaveDraft = async (
    interviewId: string,
    answers: InterviewAnswerRecord[]
  ) => {
    if (user) {
      await saveInterviewDraft(user.uid, interviewId, answers);
    }
    setInterviews((prev) =>
      prev.map((iv) => (iv.id === interviewId ? { ...iv, answers } : iv))
    );
  };

  const handleCompleteInterview = async (
    interviewId: string,
    result: {
      answers: InterviewAnswerRecord[];
      overallScore: number;
      overallSummary: string;
      decisionStyleInsight: string;
    }
  ) => {
    if (user) {
      await completeInterviewSession(user.uid, interviewId, result);
    }
    setInterviews((prev) =>
      prev.map((iv) =>
        iv.id === interviewId
          ? {
              ...iv,
              status: 'completed',
              answers: result.answers,
              overallScore: result.overallScore,
              overallSummary: result.overallSummary,
              decisionStyleInsight: result.decisionStyleInsight,
            }
          : iv
      )
    );
  };

  const handleDeleteInterview = async (interviewId: string) => {
    if (user) {
      await deleteInterviewSession(user.uid, interviewId);
    }
    setInterviews((prev) => prev.filter((iv) => iv.id !== interviewId));
    if (activeInterview?.id === interviewId) {
      setActiveInterview(null);
    }
  };

  const handleLaunchCareerResearch = () => {
    if (!activeCareer) {
      setShowRegistration(true);
      return;
    }
    setAutoResearchPrompt(
      `Perform deep 2026 market, competency, and decision-making research for a ${activeCareer.experienceLevel} ${activeCareer.careerTitle} in ${activeCareer.industry}${activeCareer.targetCompanies ? ` targeting ${activeCareer.targetCompanies}` : ''}.`
    );
    setActiveSection('research');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeSection={activeSection}
        onNavigate={(sec) => {
          setActiveSection(sec);
          setShowRegistration(false);
        }}
        user={user}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 pt-6">
        {authError && (
          <div
            role="alert"
            className="mb-6 p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
          >
            {authError}
          </div>
        )}

        <div className="mb-6">
          {showRegistration ? (
            <CareerRegistrationPanel
              initialCareer={editingCareer}
              isSaving={isSavingCareer}
              isAuthenticated={Boolean(user)}
              onSave={handleSaveCareer}
              onCancel={() => {
                setShowRegistration(false);
                setEditingCareer(null);
              }}
            />
          ) : (
            <ActiveCareerBanner
              career={activeCareer}
              onEdit={() => {
                setEditingCareer(activeCareer);
                setShowRegistration(true);
              }}
              onRunResearch={handleLaunchCareerResearch}
              onStartInterview={() => {
                setActiveInterview(null);
                setActiveSection('interview');
              }}
            />
          )}
        </div>

        {activeSection === 'overview' && (
          <OverviewSection
            activeCareer={activeCareer}
            onNavigate={setActiveSection}
            onOpenRegistration={() => {
              setEditingCareer(activeCareer);
              setShowRegistration(true);
            }}
            onLaunchCareerResearch={handleLaunchCareerResearch}
          />
        )}

        {activeSection === 'research' && (
          <ResearchAgentView
            activeCareer={activeCareer}
            activeDossier={activeDossier}
            isAuthenticated={Boolean(user)}
            initialAutoPrompt={autoResearchPrompt}
            onClearAutoPrompt={() => setAutoResearchPrompt(null)}
            onDossierComplete={handleDossierComplete}
            onGenerateInterviewFromDossier={(dossier) => {
              setPreselectedDossierId(dossier.id);
              setActiveInterview(null);
              setActiveSection('interview');
            }}
            onOpenRegistration={() => {
              setEditingCareer(null);
              setShowRegistration(true);
            }}
          />
        )}

        {activeSection === 'interview' && (
          <InterviewStudioView
            activeCareer={activeCareer}
            dossiers={dossiers}
            activeInterview={activeInterview}
            preselectedDossierId={preselectedDossierId}
            onOpenRegistration={() => {
              setEditingCareer(null);
              setShowRegistration(true);
            }}
            onCreateInterview={handleCreateInterview}
            onSaveDraft={handleSaveDraft}
            onCompleteInterview={handleCompleteInterview}
          />
        )}

        {activeSection === 'library' && (
          <SavedLibraryView
            careers={careers}
            activeCareerId={activeCareer?.id || null}
            dossiers={dossiers}
            interviews={interviews}
            onSelectCareer={handleSelectCareer}
            onDeleteCareer={handleDeleteCareer}
            onOpenRegistration={() => {
              setEditingCareer(null);
              setShowRegistration(true);
            }}
            onOpenDossier={(dossier) => {
              setActiveDossier(dossier);
              setActiveSection('research');
            }}
            onDeleteDossier={handleDeleteDossier}
            onOpenInterview={(interview) => {
              setActiveInterview(interview);
              setActiveSection('interview');
            }}
            onDeleteInterview={handleDeleteInterview}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-slate-900 text-sm">UDIAP</span>
            <span aria-hidden="true">·</span>
            <span>Understand How You Think and Decide</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('research')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Research Agent
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('interview')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Career Interview
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('library')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Saved Library
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
