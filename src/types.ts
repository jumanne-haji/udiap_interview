export const EXPERIENCE_LEVELS = [
  'Entry-Level',
  'Mid-Career',
  'Senior',
  'Staff / Principal',
  'Executive',
] as const;

export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const FIELD_LIMITS = {
  careerTitleMin: 2,
  careerTitleMax: 140,
  industryMin: 2,
  industryMax: 100,
  targetCompaniesMax: 300,
  decisionFocusMax: 600,
  queryMin: 2,
  queryMax: 500,
  executiveSummaryMax: 4000,
  reportMarkdownMax: 50000,
  overallSummaryMax: 5000,
  decisionStyleInsightMax: 2500,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  activeCareerId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareerProfile {
  id: string;
  userId: string;
  careerTitle: string;
  industry: string;
  experienceLevel: ExperienceLevel;
  targetCompanies?: string;
  decisionFocus?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResearchSource {
  title: string;
  uri: string;
}

export interface ResearchDossier {
  id: string;
  userId: string;
  careerId?: string;
  careerTitle?: string;
  query: string;
  executiveSummary: string;
  reportMarkdown: string;
  keySignals: string[];
  sources: ResearchSource[];
  browsedUrls: string[];
  decisionFrameworks?: string[];
  competencyBenchmarks?: string[];
  searchQueries?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InterviewQuestion {
  id: string;
  category: string;
  difficulty: string;
  competencyTested: string;
  decisionDimension: string;
  prompt: string;
  rubricSignals: string[];
  followUpProbe: string;
}

export interface InterviewAnswerRecord {
  questionId: string;
  answerText: string;
  score?: number;
  strengths?: string[];
  gaps?: string[];
  improvedApproach?: string;
}

export interface CareerInterview {
  id: string;
  userId: string;
  careerId: string;
  careerTitle: string;
  dossierId?: string;
  status: 'in_progress' | 'completed';
  focusMode: string;
  roleContextSummary?: string;
  questions: InterviewQuestion[];
  answers: InterviewAnswerRecord[];
  overallSummary?: string;
  decisionStyleInsight?: string;
  overallScore?: number;
  sources?: ResearchSource[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgentTimelineEvent {
  id: string;
  type: 'phase' | 'search' | 'browse' | 'thought' | 'sources' | 'error';
  timestamp: string;
  phase?: string;
  label?: string;
  queries?: string[];
  url?: string;
  title?: string;
  status?: number;
  excerpt?: string;
  error?: string;
  text?: string;
  sources?: ResearchSource[];
}
