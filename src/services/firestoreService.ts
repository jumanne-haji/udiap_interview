import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  FIELD_LIMITS,
  type CareerInterview,
  type CareerProfile,
  type ExperienceLevel,
  type InterviewAnswerRecord,
  type ResearchDossier,
  type UserProfile,
} from '../types';

export function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      return data;
    }

    const displayName = (user.displayName || user.email?.split('@')[0] || 'Researcher')
      .trim()
      .slice(0, 120);
    const email = (user.email || '').trim().slice(0, 254);

    const payload = {
      uid: user.uid,
      displayName,
      email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid: user.uid,
      displayName,
      email,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setActiveCareerId(uid: string, careerId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeCareerId: careerId.slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserCareers(uid: string): Promise<CareerProfile[]> {
  const path = `users/${uid}/careers`;
  try {
    const q = query(
      collection(db, 'users', uid, 'careers'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CareerProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCareerProfile(
  uid: string,
  input: {
    careerTitle: string;
    industry: string;
    experienceLevel: ExperienceLevel;
    targetCompanies?: string;
    decisionFocus?: string;
  }
): Promise<CareerProfile> {
  const id = makeSafeId('career');
  const path = `users/${uid}/careers/${id}`;
  try {
    const careerTitle = input.careerTitle.trim().slice(0, FIELD_LIMITS.careerTitleMax);
    const industry = input.industry.trim().slice(0, FIELD_LIMITS.industryMax);
    const targetCompanies = (input.targetCompanies || '')
      .trim()
      .slice(0, FIELD_LIMITS.targetCompaniesMax);
    const decisionFocus = (input.decisionFocus || '')
      .trim()
      .slice(0, FIELD_LIMITS.decisionFocusMax);

    const payload = {
      id,
      userId: uid,
      careerTitle,
      industry,
      experienceLevel: input.experienceLevel,
      targetCompanies,
      decisionFocus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'users', uid, 'careers', id), payload);
    await setActiveCareerId(uid, id);

    return {
      id,
      userId: uid,
      careerTitle,
      industry,
      experienceLevel: input.experienceLevel,
      targetCompanies,
      decisionFocus,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCareerProfile(
  uid: string,
  careerId: string,
  input: {
    careerTitle: string;
    industry: string;
    experienceLevel: ExperienceLevel;
    targetCompanies?: string;
    decisionFocus?: string;
  }
): Promise<void> {
  const path = `users/${uid}/careers/${careerId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'careers', careerId), {
      careerTitle: input.careerTitle.trim().slice(0, FIELD_LIMITS.careerTitleMax),
      industry: input.industry.trim().slice(0, FIELD_LIMITS.industryMax),
      experienceLevel: input.experienceLevel,
      targetCompanies: (input.targetCompanies || '')
        .trim()
        .slice(0, FIELD_LIMITS.targetCompaniesMax),
      decisionFocus: (input.decisionFocus || '')
        .trim()
        .slice(0, FIELD_LIMITS.decisionFocusMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCareerProfile(uid: string, careerId: string): Promise<void> {
  const path = `users/${uid}/careers/${careerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'careers', careerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadResearchDossiers(uid: string): Promise<ResearchDossier[]> {
  const path = `users/${uid}/researchDossiers`;
  try {
    const q = query(
      collection(db, 'users', uid, 'researchDossiers'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ResearchDossier);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveResearchDossier(
  uid: string,
  dossier: Omit<ResearchDossier, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<ResearchDossier> {
  const id = makeSafeId('dossier');
  const path = `users/${uid}/researchDossiers/${id}`;
  try {
    const payload = {
      id,
      userId: uid,
      careerId: (dossier.careerId || '').slice(0, 128),
      careerTitle: (dossier.careerTitle || '').slice(0, FIELD_LIMITS.careerTitleMax),
      query: dossier.query.trim().slice(0, FIELD_LIMITS.queryMax),
      executiveSummary: dossier.executiveSummary
        .trim()
        .slice(0, FIELD_LIMITS.executiveSummaryMax),
      reportMarkdown: dossier.reportMarkdown
        .trim()
        .slice(0, FIELD_LIMITS.reportMarkdownMax),
      keySignals: (dossier.keySignals || []).slice(0, 12).map((s) => String(s).slice(0, 500)),
      sources: (dossier.sources || []).slice(0, 30).map((s) => ({
        title: String(s.title || 'Source').slice(0, 200),
        uri: String(s.uri || '').slice(0, 500),
      })),
      browsedUrls: (dossier.browsedUrls || []).slice(0, 20).map((u) => String(u).slice(0, 500)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'users', uid, 'researchDossiers', id), payload);
    return {
      ...payload,
      decisionFrameworks: dossier.decisionFrameworks,
      competencyBenchmarks: dossier.competencyBenchmarks,
      searchQueries: dossier.searchQueries,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteResearchDossier(uid: string, dossierId: string): Promise<void> {
  const path = `users/${uid}/researchDossiers/${dossierId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'researchDossiers', dossierId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadInterviews(uid: string): Promise<CareerInterview[]> {
  const path = `users/${uid}/interviews`;
  try {
    const q = query(
      collection(db, 'users', uid, 'interviews'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CareerInterview);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createInterviewSession(
  uid: string,
  input: {
    careerId: string;
    careerTitle: string;
    dossierId?: string;
    focusMode: string;
    questions: CareerInterview['questions'];
  }
): Promise<CareerInterview> {
  const id = makeSafeId('interview');
  const path = `users/${uid}/interviews/${id}`;
  try {
    const questions = input.questions.slice(0, 15);
    const payload = {
      id,
      userId: uid,
      careerId: input.careerId,
      careerTitle: input.careerTitle.trim().slice(0, FIELD_LIMITS.careerTitleMax),
      dossierId: (input.dossierId || '').slice(0, 128),
      status: 'in_progress' as const,
      focusMode: input.focusMode.trim().slice(0, 100),
      questions,
      answers: [] as InterviewAnswerRecord[],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'users', uid, 'interviews', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveInterviewDraft(
  uid: string,
  interviewId: string,
  answers: InterviewAnswerRecord[]
): Promise<void> {
  const path = `users/${uid}/interviews/${interviewId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'interviews', interviewId), {
      answers: answers.slice(0, 15),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeInterviewSession(
  uid: string,
  interviewId: string,
  result: {
    answers: InterviewAnswerRecord[];
    overallScore: number;
    overallSummary: string;
    decisionStyleInsight: string;
  }
): Promise<void> {
  const path = `users/${uid}/interviews/${interviewId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'interviews', interviewId), {
      answers: result.answers.slice(0, 15),
      status: 'completed',
      overallScore: Math.max(0, Math.min(100, Number(result.overallScore) || 0)),
      overallSummary: result.overallSummary.slice(0, FIELD_LIMITS.overallSummaryMax),
      decisionStyleInsight: result.decisionStyleInsight.slice(
        0,
        FIELD_LIMITS.decisionStyleInsightMax
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInterviewSession(uid: string, interviewId: string): Promise<void> {
  const path = `users/${uid}/interviews/${interviewId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'interviews', interviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
