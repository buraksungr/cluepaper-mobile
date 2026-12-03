import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createInitialState, DEFAULT_SETTINGS, uid } from './data';
import type { AppSettings, Project, Question, StudioState, UsedRecord } from './types';
import { normalizeWords, questionFingerprint } from './lib/questionQuality';

const STORAGE_KEY = 'paper-reel-studio-mobile-v1';

function loadState(): StudioState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<StudioState>;
    if (!Array.isArray(parsed.projects) || !parsed.settings) return createInitialState();
    return {
      projects: parsed.projects,
      usedHistory: Array.isArray(parsed.usedHistory) ? parsed.usedHistory : [],
      settings: {
        ...structuredClone(DEFAULT_SETTINGS),
        ...parsed.settings,
        providers: Object.fromEntries(Object.entries(DEFAULT_SETTINGS.providers).map(([id, defaults]) => [
          id,
          { ...defaults, ...(parsed.settings?.providers?.[id as keyof typeof parsed.settings.providers] ?? {}) },
        ])) as AppSettings['providers'],
      },
    };
  } catch {
    return createInitialState();
  }
}

interface StudioContextValue {
  state: StudioState;
  addProject: (project: Project) => void;
  patchProject: (id: string, patch: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  duplicateProject: (id: string) => Project | undefined;
  updateQuestion: (projectId: string, questionId: string, patch: Partial<Question>) => void;
  deleteQuestion: (projectId: string, questionId: string) => void;
  setProjectQuestions: (projectId: string, questions: Question[]) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  clearUsedHistory: () => void;
  resetStudio: () => void;
  importStudio: (state: StudioState) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function usedRecord(projectId: string, question: Question): UsedRecord {
  return {
    fingerprint: questionFingerprint(question.prompt, question.answer),
    normalizedPrompt: normalizeWords(question.prompt).join(' '),
    answer: question.answer,
    projectId,
    usedAt: new Date().toISOString(),
  };
}

export function StudioProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StudioState>(loadState);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {
      // The app remains usable if private browsing blocks storage.
    }
  }, [state]);

  const addProject = useCallback((project: Project) => {
    setState((current) => ({ ...current, projects: [project, ...current.projects] }));
  }, []);

  const patchProject = useCallback((id: string, patch: Partial<Project>) => {
    setState((current) => ({
      ...current,
      projects: current.projects.map((project) => project.id === id
        ? { ...project, ...patch, id: project.id, updatedAt: new Date().toISOString() }
        : project),
    }));
  }, []);

  const deleteProject = useCallback((id: string) => {
    setState((current) => ({ ...current, projects: current.projects.filter((project) => project.id !== id) }));
  }, []);

  const duplicateProject = useCallback((id: string): Project | undefined => {
    let copy: Project | undefined;
    setState((current) => {
      const source = current.projects.find((project) => project.id === id);
      if (!source) return current;
      const now = new Date().toISOString();
      copy = {
        ...structuredClone(source),
        id: uid('project'),
        title: `${source.title} — Kopya`,
        questions: source.questions.map((question) => ({ ...question, id: uid('q'), used: false, pinned: false })),
        createdAt: now,
        updatedAt: now,
        lastExportedAt: undefined,
      };
      return { ...current, projects: [copy, ...current.projects] };
    });
    return copy;
  }, []);

  const updateQuestion = useCallback((projectId: string, questionId: string, patch: Partial<Question>) => {
    setState((current) => {
      const project = current.projects.find((item) => item.id === projectId);
      const previous = project?.questions.find((item) => item.id === questionId);
      if (!project || !previous) return current;
      const next = { ...previous, ...patch, id: previous.id, type: previous.type };
      let usedHistory = current.usedHistory;
      const oldFingerprint = questionFingerprint(previous.prompt, previous.answer);
      const newFingerprint = questionFingerprint(next.prompt, next.answer);
      usedHistory = usedHistory.filter((record) => !(record.projectId === projectId && (record.fingerprint === oldFingerprint || record.fingerprint === newFingerprint)));
      if (next.used) usedHistory = [usedRecord(projectId, next), ...usedHistory];
      return {
        ...current,
        usedHistory,
        projects: current.projects.map((item) => item.id === projectId
          ? {
              ...item,
              updatedAt: new Date().toISOString(),
              questions: item.questions.map((question) => question.id === questionId ? next : question),
            }
          : item),
      };
    });
  }, []);

  const deleteQuestion = useCallback((projectId: string, questionId: string) => {
    setState((current) => ({
      ...current,
      projects: current.projects.map((project) => project.id === projectId
        ? {
            ...project,
            updatedAt: new Date().toISOString(),
            questions: project.questions.filter((question) => question.id !== questionId).map((question, index) => ({ ...question, number: index + 1 })),
          }
        : project),
    }));
  }, []);

  const setProjectQuestions = useCallback((projectId: string, questions: Question[]) => {
    setState((current) => {
      const project = current.projects.find((item) => item.id === projectId);
      if (!project) return current;
      const used = questions.filter((question) => question.used);
      const unusedFingerprints = new Set(questions.filter((question) => !question.used).map((question) => questionFingerprint(question.prompt, question.answer)));
      const retained = current.usedHistory.filter((record) => record.projectId !== projectId || !unusedFingerprints.has(record.fingerprint));
      const retainedWithoutDuplicates = retained.filter((record) => !(record.projectId === projectId && used.some((question) => questionFingerprint(question.prompt, question.answer) === record.fingerprint)));
      return {
        ...current,
        usedHistory: [...used.map((question) => usedRecord(projectId, question)), ...retainedWithoutDuplicates],
        projects: current.projects.map((item) => item.id === projectId
          ? { ...item, questions: questions.map((question, index) => ({ ...question, number: index + 1 })), updatedAt: new Date().toISOString() }
          : item),
      };
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((current) => ({ ...current, settings: { ...current.settings, ...patch } }));
  }, []);

  const clearUsedHistory = useCallback(() => {
    setState((current) => ({
      ...current,
      usedHistory: [],
      projects: current.projects.map((project) => ({
        ...project,
        questions: project.questions.map((question) => ({ ...question, used: false })),
      })),
    }));
  }, []);

  const resetStudio = useCallback(() => setState(createInitialState()), []);
  const importStudio = useCallback((imported: StudioState) => {
    if (!Array.isArray(imported.projects) || !imported.settings || !Array.isArray(imported.usedHistory)) {
      throw new Error('Yedek dosyasının yapısı geçerli değil.');
    }
    setState(imported);
  }, []);

  const value = useMemo(() => ({
    state, addProject, patchProject, deleteProject, duplicateProject, updateQuestion,
    deleteQuestion, setProjectQuestions, updateSettings, clearUsedHistory, resetStudio, importStudio,
  }), [state, addProject, patchProject, deleteProject, duplicateProject, updateQuestion, deleteQuestion, setProjectQuestions, updateSettings, clearUsedHistory, resetStudio, importStudio]);

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioContextValue {
  const value = useContext(StudioContext);
  if (!value) throw new Error('useStudio must be used within StudioProvider');
  return value;
}
