import type { AppSettings, CompetitionType, Difficulty, Direction, Project, ProviderId, Question, StudioState } from './types';

export const TYPE_META: Record<CompetitionType, { name: string; short: string; description: string; eyebrow: string }> = {
  crossword: {
    name: 'Kare Bulmaca',
    short: 'Bulmaca',
    description: 'Yatay ve dikey ipuçlarıyla, harf harf açılan editoryal bulmaca.',
    eyebrow: 'KARE BULMACA',
  },
  quiz: {
    name: 'Çoktan Seçmeli',
    short: 'Bilgi Yarışması',
    description: 'Dört seçenek, geri sayım ve doğru cevap açılımıyla klasik yarışma.',
    eyebrow: 'BİLGİ YARIŞMASI',
  },
  duel: {
    name: 'İkili Düello',
    short: 'Düello',
    description: 'İki güçlü seçenek, tek karar. Ortada imza niteliğinde kırmızı VS.',
    eyebrow: 'İKİLİ DÜELLO',
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  activeProvider: 'gemini',
  providerOrder: ['gemini', 'groq', 'openrouter', 'cloudflare'],
  exportFps: 30,
  providers: {
    gemini: { apiKey: '', model: 'gemini-2.5-flash' },
    groq: { apiKey: '', model: 'llama-3.3-70b-versatile' },
    openrouter: { apiKey: '', model: 'meta-llama/llama-3.3-70b-instruct' },
    cloudflare: { apiKey: '', model: '@cf/meta/llama-3.1-8b-instruct', accountId: '' },
  },
};

export const PROVIDER_META: Record<ProviderId, { name: string; note: string; keyLabel: string }> = {
  gemini: { name: 'Gemini', note: 'Google AI Studio anahtarıyla doğrudan üretim.', keyLabel: 'Google AI API anahtarı' },
  groq: { name: 'Groq', note: 'Hızlı Llama modelleri ve OpenAI uyumlu API.', keyLabel: 'Groq API anahtarı' },
  openrouter: { name: 'OpenRouter', note: 'Tek anahtarla farklı modellere erişim.', keyLabel: 'OpenRouter API anahtarı' },
  cloudflare: { name: 'Cloudflare Workers AI', note: 'Hesap kimliği ve API token ile sunucusuz üretim.', keyLabel: 'Cloudflare API token' },
};

export function uid(prefix = 'pr'): string {
  const value = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${value}`;
}

interface QuestionSeed {
  prompt: string;
  answer: string;
  options?: string[];
  hint?: string;
  explanation?: string;
  direction?: Direction;
  row?: number;
  col?: number;
}

export function makeQuestion(
  type: CompetitionType,
  seed: QuestionSeed,
  number: number,
  difficulty: Difficulty = 'Orta',
): Question {
  return {
    id: uid('q'),
    type,
    prompt: seed.prompt,
    answer: seed.answer,
    options: seed.options ?? [],
    hint: seed.hint ?? '',
    explanation: seed.explanation ?? '',
    difficulty,
    number,
    pinned: false,
    used: false,
    direction: seed.direction,
    row: seed.row,
    col: seed.col,
  };
}

const quizSeeds: QuestionSeed[] = [
  {
    prompt: 'Bir günde düşen en çok kar rekoru hangi ülkeye aittir?',
    answer: 'ABD',
    options: ['Kanada', 'Rusya', 'ABD', 'İzlanda'],
    hint: 'Rekor, 1921’de Colorado’daki Silver Lake’te ölçüldü.',
    explanation: 'Silver Lake’te 14–15 Nisan 1921’de 193 cm kar kaydedildi.',
  },
  {
    prompt: 'Ölçülmüş en düşük doğal hava sıcaklığı hangi kıtada kaydedilmiştir?',
    answer: 'Antarktika',
    options: ['Asya', 'Antarktika', 'Avrupa', 'Kuzey Amerika'],
    hint: 'Vostok İstasyonu’nda 1983’te −89,2 °C ölçüldü.',
    explanation: 'Vostok İstasyonu’nda 21 Temmuz 1983’te −89,2 °C kaydedildi.',
  },
  {
    prompt: 'Sapporo’daki dünyaca ünlü kar ve buz festivali hangi ülkededir?',
    answer: 'Japonya',
    options: ['Japonya', 'Finlandiya', 'Norveç', 'Kanada'],
    hint: 'Etkinlik her yıl şubat ayında düzenlenir.',
    explanation: 'Festivalin kökleri 1950’de öğrencilerin yaptığı altı kar heykeliyle başladı.',
  },
  {
    prompt: 'Kuzey Yarımküre’nin en soğuk kalıcı yerleşimlerinden Oymyakon hangi ülkededir?',
    answer: 'Rusya',
    options: ['Kanada', 'Finlandiya', 'Rusya', 'Norveç'],
    hint: 'Yerleşim, Yakutistan’daki Verhoyansk ile birlikte anılır.',
    explanation: 'Bölgede kışın sıcaklık uzun süre −50 °C’nin altında kalabilir.',
  },
  {
    prompt: 'Kış Olimpiyatları tarihinde en çok madalya kazanan ülke hangisidir?',
    answer: 'Norveç',
    options: ['Almanya', 'ABD', 'Kanada', 'Norveç'],
    hint: 'Toplam madalya sıralamasında kayak disiplinlerinin ağırlığını düşün.',
    explanation: 'Kuzey disiplinlerindeki istikrar, toplam madalya sayısında belirleyici oldu.',
  },
];

const duelSeeds: QuestionSeed[] = [
  { prompt: 'Hangisinin nüfusu daha fazladır?', answer: 'Balıkesir', options: ['Balıkesir', 'Van'] },
  { prompt: 'Hangisinin nüfusu daha fazladır?', answer: 'Ankara', options: ['Ankara', 'İzmir'] },
  { prompt: 'Hangisinin yüzölçümü daha büyüktür?', answer: 'Konya', options: ['Konya', 'Kayseri'] },
  { prompt: 'Hangisinin nüfusu daha fazladır?', answer: 'Trabzon', options: ['Trabzon', 'Rize'] },
  { prompt: 'Hangisinin nüfusu daha fazladır?', answer: 'Bursa', options: ['Eskişehir', 'Bursa'] },
];

const crosswordSeeds: QuestionSeed[] = [
  { prompt: 'Rönesans’ın başkenti sayılan İtalyan şehri', answer: 'FLORANSA', direction: 'across', row: 0, col: 4 },
  { prompt: 'Madeni parayı ilk kullanan Anadolu uygarlığı', answer: 'LİDYA', direction: 'down', row: 0, col: 5 },
  { prompt: 'Mısır piramitlerinin sırrını koruyan devasa heykel', answer: 'SFENKS', direction: 'down', row: 0, col: 10 },
  { prompt: 'Kahveye atılan tatlandırıcı', answer: 'ŞEKER', direction: 'across', row: 2, col: 7 },
  { prompt: 'İlk yazılı antlaşma olan Kadeş’in taraflarından biri', answer: 'MISIR', direction: 'down', row: 5, col: 8 },
  { prompt: 'Takılarda sıkça kullanılan değerli sarı maden', answer: 'ALTIN', direction: 'across', row: 6, col: 5 },
  { prompt: 'Güneş sisteminin en büyük gezegeni', answer: 'JÜPİTER', direction: 'across', row: 8, col: 5 },
];

export function makeProject(
  type: CompetitionType,
  title: string,
  topic: string,
  difficulty: Difficulty,
  seeds: QuestionSeed[],
  handle = '@CluePaperTR',
): Project {
  const now = new Date().toISOString();
  return {
    id: uid('project'),
    title,
    type,
    topic,
    difficulty,
    handle,
    questions: seeds.map((seed, index) => makeQuestion(type, seed, index + 1, difficulty)),
    countdown: type === 'crossword' ? 4 : 5,
    revealSeconds: 2.5,
    coverSeconds: 2.5,
    createdAt: now,
    updatedAt: now,
  };
}

export function createSeedProjects(): Project[] {
  const projects = [
    makeProject('crossword', 'Kültür Sanat', 'Genel Kültür ve Sanat Ayrıntıları', 'Zor', crosswordSeeds),
    makeProject('quiz', 'Kış Rekorları', 'Kış ve İklim Rekorları', 'Orta', quizSeeds),
    makeProject('duel', 'Nüfus Düellosu', 'Türkiye Coğrafyası', 'Kolay', duelSeeds),
  ];
  const now = Date.now();
  projects.forEach((project, index) => {
    project.createdAt = new Date(now - (index + 1) * 86_400_000).toISOString();
    project.updatedAt = new Date(now - index * 7_200_000).toISOString();
  });
  return projects;
}

export function createInitialState(): StudioState {
  return {
    projects: createSeedProjects(),
    settings: structuredClone(DEFAULT_SETTINGS),
    usedHistory: [],
  };
}

export function sampleSeedsFor(type: CompetitionType): QuestionSeed[] {
  const source = type === 'quiz' ? quizSeeds : type === 'duel' ? duelSeeds : crosswordSeeds;
  return source.map((seed) => ({ ...seed, options: seed.options ? [...seed.options] : undefined }));
}
