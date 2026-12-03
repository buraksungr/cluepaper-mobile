export type CompetitionType = 'crossword' | 'quiz' | 'duel';
export type Difficulty = 'Kolay' | 'Orta' | 'Zor';
export type Direction = 'across' | 'down';
export type ProviderId = 'gemini' | 'groq' | 'openrouter' | 'cloudflare';
export type AppTab = 'home' | 'create' | 'templates' | 'library' | 'settings';

export interface Question {
  id: string;
  type: CompetitionType;
  prompt: string;
  answer: string;
  options: string[];
  hint: string;
  explanation: string;
  difficulty: Difficulty;
  number: number;
  pinned: boolean;
  used: boolean;
  direction?: Direction;
  row?: number;
  col?: number;
}

export interface Project {
  id: string;
  title: string;
  type: CompetitionType;
  topic: string;
  difficulty: Difficulty;
  handle: string;
  questions: Question[];
  countdown: number;
  revealSeconds: number;
  coverSeconds: number;
  createdAt: string;
  updatedAt: string;
  lastExportedAt?: string;
}

export interface ProviderConfig {
  apiKey: string;
  model: string;
  accountId?: string;
}

export interface AppSettings {
  activeProvider: ProviderId;
  providerOrder: ProviderId[];
  providers: Record<ProviderId, ProviderConfig>;
  exportFps: 24 | 30;
}

export interface UsedRecord {
  fingerprint: string;
  normalizedPrompt: string;
  answer: string;
  projectId: string;
  usedAt: string;
}

export interface StudioState {
  projects: Project[];
  settings: AppSettings;
  usedHistory: UsedRecord[];
}

export interface GenerationResult {
  questions: Question[];
  provider?: ProviderId;
  rejected: number;
  errors: string[];
}

export interface VideoFrame {
  stage: 'cover' | 'question' | 'answer' | 'end';
  questionIndex: number;
  localTime: number;
  remaining: number;
  totalDuration: number;
}
