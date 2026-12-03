import { TYPE_META } from '../data';
import type { Project, Question, VideoFrame } from '../types';
import { buildCrosswordLayout } from './crossword';
import { normalizeAnswer, normalizeTurkish } from './questionQuality';

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const COLORS = {
  paper: '#F5F3E9',
  white: '#FFFFFF',
  ink: '#171717',
  red: '#EF382F',
  navy: '#182C50',
  green: '#16B85A',
  greenDark: '#0B793A',
  greenPale: '#E2F5E8',
  yellow: '#F4D65B',
  muted: '#6D6B62',
};

const SERIF = 'Fraunces';
const SANS = 'Inter';

function font(family: string, weight: number, size: number, italic = false): string {
  return `${italic ? 'italic ' : ''}${weight} ${size}px "${family}"`;
}

function trackedWidth(ctx: CanvasRenderingContext2D, text: string, tracking: number): number {
  return Array.from(text).reduce((total, char) => total + ctx.measureText(char).width + tracking, -tracking);
}

function trackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking = 3,
  align: 'left' | 'center' | 'right' = 'left',
): void {
  const chars = Array.from(text);
  const width = trackedWidth(ctx, text, tracking);
  let cursor = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  const previousAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  chars.forEach((char) => {
    ctx.fillText(char, cursor, y);
    cursor += ctx.measureText(char).width + tracking;
  });
  ctx.textAlign = previousAlign;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split(/\n/);
  const lines: string[] = [];
  paragraphs.forEach((paragraph) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); return; }
    let line = '';
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
        return;
      }
      if (line) lines.push(line);
      if (ctx.measureText(word).width <= maxWidth) {
        line = word;
        return;
      }
      let fragment = '';
      Array.from(word).forEach((char) => {
        if (ctx.measureText(fragment + char).width > maxWidth && fragment) {
          lines.push(fragment);
          fragment = char;
        } else fragment += char;
      });
      line = fragment;
    });
    if (line) lines.push(line);
  });
  return lines;
}

interface TextBoxOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  maxSize: number;
  minSize?: number;
  maxLines?: number;
  lineHeight?: number;
  family?: string;
  weight?: number;
  color?: string;
  align?: 'left' | 'center';
  valign?: 'top' | 'center';
  italic?: boolean;
}

function fittedText(ctx: CanvasRenderingContext2D, text: string, options: TextBoxOptions): void {
  const family = options.family ?? SERIF;
  const weight = options.weight ?? 900;
  const minSize = options.minSize ?? 22;
  const maxLines = options.maxLines ?? 8;
  const lineRatio = options.lineHeight ?? 1.12;
  let size = options.maxSize;
  let lines: string[] = [];
  while (size >= minSize) {
    ctx.font = font(family, weight, size, options.italic);
    lines = wrapLines(ctx, text, options.width);
    if (lines.length <= maxLines && lines.length * size * lineRatio <= options.height) break;
    size -= 2;
  }
  size = Math.max(size, minSize);
  ctx.font = font(family, weight, size, options.italic);
  const fittedLines = wrapLines(ctx, text, options.width);
  lines = fittedLines.slice(0, maxLines);
  if (fittedLines.length > maxLines && lines.length) {
    let last = `${lines[lines.length - 1].replace(/[.,;:!?\s]+$/g, '')}…`;
    while (ctx.measureText(last).width > options.width && last.length > 2) last = `${last.slice(0, -2)}…`;
    lines[lines.length - 1] = last;
  }
  const lineHeight = size * lineRatio;
  const totalHeight = lines.length * lineHeight;
  let y = options.valign === 'center'
    ? options.y + (options.height - totalHeight) / 2 + size * 0.86
    : options.y + size * 0.9;
  ctx.fillStyle = options.color ?? COLORS.ink;
  ctx.textAlign = options.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
  const x = options.align === 'center' ? options.x + options.width / 2 : options.x;
  lines.forEach((line) => { ctx.fillText(line, x, y); y += lineHeight; });
  ctx.textAlign = 'left';
}

function paper(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
  ctx.fillStyle = 'rgba(23,23,23,0.022)';
  for (let x = 6; x < VIDEO_WIDTH; x += 14) ctx.fillRect(x, 0, 1, VIDEO_HEIGHT);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let x = 13; x < VIDEO_WIDTH; x += 56) ctx.fillRect(x, 0, 1, VIDEO_HEIGHT);
}

function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  fill = COLORS.white,
  lineWidth = 5,
  shadow = 10,
): void {
  if (shadow) {
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(x + shadow, y + shadow, width, height);
  }
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(x, y, width, height);
}

function counter(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, remaining: number, revealed: boolean): void {
  ctx.fillStyle = COLORS.red;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.white;
  ctx.textAlign = 'center';
  ctx.font = font(SANS, 700, radius * 0.22);
  trackedText(ctx, revealed ? 'CEVAP' : 'SÜRE', x, y - radius * 0.34, 2, 'center');
  ctx.font = font(SERIF, 900, revealed ? radius * 0.94 : radius * 1.04, true);
  ctx.fillText(revealed ? '✓' : String(Math.max(remaining, 1)), x, y + radius * 0.42);
  ctx.textAlign = 'left';
}

function blackTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size = 22): number {
  ctx.font = font(SANS, 700, size);
  const width = trackedWidth(ctx, text, 2) + 28;
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(x, y, width, size + 22);
  ctx.fillStyle = COLORS.white;
  trackedText(ctx, text, x + 14, y + size + 6, 2);
  return width;
}

function enterAnimation(ctx: CanvasRenderingContext2D, localTime: number, draw: () => void): void {
  const progress = Math.max(0, Math.min(1, localTime / 0.42));
  const eased = 1 - Math.pow(1 - progress, 3);
  ctx.save();
  ctx.globalAlpha = eased;
  ctx.translate(0, (1 - eased) * 24);
  draw();
  ctx.restore();
}

function cover(ctx: CanvasRenderingContext2D, project: Project, localTime: number): void {
  enterAnimation(ctx, localTime, () => {
    const top = 660;
    ctx.fillStyle = COLORS.red;
    ctx.font = font(SANS, 700, 26);
    trackedText(ctx, project.handle || '@PaperReel', 92, top, 3);
    ctx.font = font(SANS, 600, 22);
    trackedText(ctx, TYPE_META[project.type].eyebrow, 988, top, 3, 'right');
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(92, top + 30, 896, 4);

    const title = project.title.toLocaleUpperCase('tr-TR');
    const words = title.split(/\s+/);
    const titleText = words.length > 1 && title.length > 10
      ? `${words.slice(0, Math.ceil(words.length / 2)).join(' ')}\n${words.slice(Math.ceil(words.length / 2)).join(' ')}`
      : title;
    fittedText(ctx, titleText, {
      x: 92, y: 770, width: 896, height: 330, maxSize: 116, minSize: 72, maxLines: 2,
      lineHeight: 0.98, family: SERIF, weight: 900, color: COLORS.red, align: 'center', valign: 'center',
    });

    const info = [
      ['Konu', project.topic],
      ['Zorluk', project.difficulty],
    ];
    info.forEach(([label, value], index) => {
      const y = 1210 + index * 126;
      box(ctx, 92, y, 896, 96, COLORS.white, 3, 7);
      const tagWidth = label === 'Zorluk' ? 130 : 102;
      ctx.fillStyle = COLORS.ink;
      ctx.fillRect(108, y + 20, tagWidth, 56);
      ctx.fillStyle = COLORS.white;
      ctx.font = font(SANS, 700, 25);
      ctx.fillText(label, 124, y + 58);
      fittedText(ctx, value, {
        x: 126 + tagWidth, y: y + 12, width: 826 - tagWidth, height: 72,
        maxSize: 31, minSize: 23, maxLines: 2, family: SANS, weight: 600, valign: 'center',
      });
    });
  });
}

function quiz(ctx: CanvasRenderingContext2D, project: Project, frame: VideoFrame): void {
  const question = project.questions[frame.questionIndex];
  if (!question) return;
  const revealed = frame.stage === 'answer';
  enterAnimation(ctx, frame.localTime, () => {
    ctx.fillStyle = COLORS.red;
    ctx.font = font(SANS, 700, 25);
    trackedText(ctx, project.title.toLocaleUpperCase('tr-TR'), 92, 210, 3);
    ctx.fillStyle = COLORS.ink;
    ctx.font = font(SANS, 500, 23);
    ctx.fillText(`${frame.questionIndex + 1} / ${project.questions.length}`, 824, 210);
    ctx.fillRect(92, 246, 896, 3);
    counter(ctx, 900, 198, 82, frame.remaining, revealed);

    blackTag(ctx, `SORU ${String(question.number).padStart(2, '0')}`, 92, 294, 20);
    box(ctx, 92, 354, 896, 280, COLORS.white, 5, 11);
    fittedText(ctx, question.prompt, {
      x: 122, y: 382, width: 836, height: 224, maxSize: 53, minSize: 34, maxLines: 4,
      lineHeight: 1.08, family: SERIF, weight: 900, valign: 'center',
    });

    const options = question.options.slice(0, 4);
    options.forEach((option, index) => {
      const y = 710 + index * 158;
      const correct = normalizeAnswer(option) === normalizeAnswer(question.answer);
      ctx.save();
      if (revealed && !correct) ctx.globalAlpha = 0.32;
      const fill = revealed && correct ? COLORS.green : COLORS.white;
      box(ctx, 92, y, 90, 116, fill, 4, 0);
      box(ctx, 208, y, 780, 116, fill, 4, 8);
      ctx.fillStyle = COLORS.ink;
      ctx.font = font(SERIF, 900, 48);
      ctx.textAlign = 'center';
      ctx.fillText(String.fromCharCode(65 + index), 137, y + 75);
      ctx.textAlign = 'left';
      fittedText(ctx, option, {
        x: 236, y: y + 14, width: 716, height: 88, maxSize: 42, minSize: 27, maxLines: 2,
        family: SERIF, weight: 700, valign: 'center',
      });
      if (revealed && correct) {
        ctx.font = font(SANS, 800, 36);
        ctx.textAlign = 'center';
        ctx.fillText('✓', 944, y + 73);
        ctx.textAlign = 'left';
      }
      ctx.restore();
    });

    blackTag(ctx, revealed ? 'DOĞRU CEVAP' : 'GERİ SAYIM', 92, 1380, 18);
    const note = revealed ? question.explanation || 'Doğru seçenek yeşille işaretlendi.' : 'Cevabını aklında tut. Süre dolunca açılacak.';
    fittedText(ctx, note, {
      x: 92, y: 1448, width: 896, height: 120, maxSize: 28, minSize: 22, maxLines: 3,
      lineHeight: 1.3, family: SANS, weight: 500, color: COLORS.muted,
    });
  });
}

function duel(ctx: CanvasRenderingContext2D, project: Project, frame: VideoFrame): void {
  const question = project.questions[frame.questionIndex];
  if (!question) return;
  const revealed = frame.stage === 'answer';
  enterAnimation(ctx, frame.localTime, () => {
    fittedText(ctx, project.title.toLocaleUpperCase('tr-TR'), {
      x: 92, y: 128, width: 690, height: 100, maxSize: 60, minSize: 42, maxLines: 2,
      family: SERIF, weight: 900, color: COLORS.navy,
    });
    ctx.fillStyle = COLORS.ink;
    ctx.font = font(SANS, 500, 23);
    ctx.fillText(`${frame.questionIndex + 1} / ${project.questions.length}`, 824, 210);
    ctx.fillRect(92, 246, 896, 4);
    counter(ctx, 900, 190, 82, frame.remaining, revealed);

    box(ctx, 92, 302, 896, 238, COLORS.white, 5, 12);
    fittedText(ctx, question.prompt, {
      x: 122, y: 330, width: 836, height: 182, maxSize: 51, minSize: 34, maxLines: 3,
      family: SERIF, weight: 900, valign: 'center', lineHeight: 1.08,
    });

    const optionWidth = 426;
    question.options.slice(0, 2).forEach((option, index) => {
      const x = 92 + index * 470;
      const y = 700;
      const correct = normalizeAnswer(option) === normalizeAnswer(question.answer);
      ctx.save();
      if (revealed && !correct) ctx.globalAlpha = 0.32;
      box(ctx, x, y, optionWidth, 610, revealed && correct ? COLORS.green : COLORS.white, 5, 10);
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 22, y + 22, 42, 42);
      ctx.font = font(SANS, 600, 22);
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = 'center';
      ctx.fillText(String.fromCharCode(65 + index), x + 43, y + 51);
      ctx.textAlign = 'left';
      fittedText(ctx, option, {
        x: x + 28, y: y + 190, width: optionWidth - 56, height: 230, maxSize: 55, minSize: 33,
        maxLines: 3, family: SERIF, weight: 900, align: 'center', valign: 'center',
      });
      if (revealed && correct) {
        blackTag(ctx, 'KAZANAN', x + 116, y + 500, 18);
      }
      ctx.restore();
    });

    ctx.fillStyle = COLORS.red;
    ctx.beginPath();
    ctx.arc(540, 1005, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.white;
    ctx.font = font(SERIF, 900, 57, true);
    ctx.textAlign = 'center';
    ctx.fillText('VS', 540, 1025);
    ctx.textAlign = 'left';

    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(92, 1460, 896, 3);
    ctx.font = font(SANS, 700, 22);
    trackedText(ctx, 'KARAR VER', 92, 1510, 3);
    ctx.font = font(SANS, 600, 20);
    trackedText(ctx, revealed ? 'BÜYÜK OLAN KAZANDI' : 'BÜYÜK OLAN KAZANIR', 988, 1510, 2, 'right');
  });
}

function crossword(ctx: CanvasRenderingContext2D, project: Project, frame: VideoFrame): void {
  const ordered = [...project.questions].sort((a, b) => a.number - b.number);
  const question = ordered[frame.questionIndex];
  if (!question) return;
  const revealed = frame.stage === 'answer';
  const layout = buildCrosswordLayout(ordered);
  enterAnimation(ctx, frame.localTime, () => {
    fittedText(ctx, project.title.toLocaleUpperCase('tr-TR'), {
      x: 82, y: 126, width: 630, height: 90, maxSize: 58, minSize: 38, maxLines: 2,
      family: SERIF, weight: 900, color: COLORS.red,
    });
    ctx.fillStyle = COLORS.red;
    ctx.font = font(SANS, 700, 19);
    trackedText(ctx, 'KARE BULMACA', 988, 190, 3, 'right');
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(82, 232, 906, 4);
    counter(ctx, 902, 320, 78, frame.remaining, revealed);

    const maxGridWidth = 880;
    const maxGridHeight = 650;
    const size = Math.max(34, Math.floor(Math.min(maxGridWidth / layout.cols, maxGridHeight / layout.rows, 68)));
    const gridWidth = layout.cols * size;
    const gridHeight = layout.rows * size;
    const startX = Math.round((VIDEO_WIDTH - gridWidth) / 2);
    const startY = 302 + Math.round((650 - gridHeight) / 2);
    const revealedIds = new Set(ordered.slice(0, frame.questionIndex + (revealed ? 1 : 0)).map((item) => item.id));
    layout.cells.forEach((cell) => {
      const x = startX + (cell.col - layout.minCol) * size;
      const y = startY + (cell.row - layout.minRow) * size;
      const showLetter = cell.questionIds.some((id) => revealedIds.has(id));
      ctx.fillStyle = showLetter ? COLORS.greenPale : COLORS.white;
      ctx.fillRect(x, y, size, size);
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, size, size);
      if (cell.numbers.length) {
        ctx.fillStyle = COLORS.ink;
        ctx.font = font(SANS, 600, Math.max(12, size * 0.2));
        ctx.fillText(String(Math.min(...cell.numbers)), x + 5, y + size * 0.23);
      }
      if (showLetter) {
        ctx.fillStyle = COLORS.greenDark;
        ctx.font = font(SANS, 700, size * 0.53);
        ctx.textAlign = 'center';
        ctx.fillText(cell.letter, x + size / 2, y + size * 0.72);
        ctx.textAlign = 'left';
      }
    });

    const columnsY = 1040;
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(82, columnsY, 906, 3);
    ctx.font = font(SANS, 800, 23);
    trackedText(ctx, 'YATAY', 82, columnsY + 45, 3);
    trackedText(ctx, 'DİKEY', 568, columnsY + 45, 3);
    const groups: Array<{ direction: 'across' | 'down'; x: number; width: number }> = [
      { direction: 'across', x: 82, width: 430 },
      { direction: 'down', x: 568, width: 420 },
    ];
    groups.forEach((group) => {
      const items = ordered.filter((item) => item.direction === group.direction);
      items.forEach((item, index) => {
        const y = columnsY + 82 + index * 122;
        const active = item.id === question.id;
        if (active) {
          ctx.fillStyle = COLORS.yellow;
          ctx.fillRect(group.x - 8, y - 10, group.width + 8, 108);
          ctx.fillStyle = COLORS.red;
          ctx.fillRect(group.x - 8, y - 10, 5, 108);
        }
        ctx.fillStyle = COLORS.ink;
        ctx.font = font(SANS, 700, 25);
        ctx.fillText(`${item.number}.`, group.x + (active ? 8 : 0), y + 25);
        fittedText(ctx, item.prompt, {
          x: group.x + 50, y: y - 2, width: group.width - 58, height: 96,
          maxSize: 25, minSize: 20, maxLines: 3, lineHeight: 1.23,
          family: SANS, weight: active ? 700 : 500,
        });
      });
    });
  });
}

function end(ctx: CanvasRenderingContext2D, project: Project, localTime: number): void {
  enterAnimation(ctx, localTime, () => {
    ctx.fillStyle = COLORS.red;
    ctx.font = font(SANS, 700, 24);
    trackedText(ctx, TYPE_META[project.type].eyebrow, 540, 600, 4, 'center');
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(92, 640, 896, 4);
    fittedText(ctx, 'KAÇINI\nBİLDİN?', {
      x: 92, y: 740, width: 896, height: 340, maxSize: 124, minSize: 90, maxLines: 2,
      lineHeight: 0.98, family: SERIF, weight: 900, color: COLORS.red, align: 'center', valign: 'center',
    });
    fittedText(ctx, 'Cevabını yorumlara yaz.', {
      x: 92, y: 1160, width: 896, height: 70, maxSize: 34, minSize: 28, maxLines: 1,
      family: SANS, weight: 600, align: 'center', valign: 'center',
    });
    ctx.fillStyle = COLORS.ink;
    ctx.font = font(SANS, 700, 25);
    trackedText(ctx, project.handle || '@PaperReel', 540, 1350, 3, 'center');
  });
}

export function getVideoDuration(project: Project): number {
  return project.coverSeconds + project.questions.length * (project.countdown + project.revealSeconds) + 2.8;
}

export function getQuestionStart(project: Project, index: number): number {
  return project.coverSeconds + index * (project.countdown + project.revealSeconds);
}

export function getVideoFrame(project: Project, rawTime: number): VideoFrame {
  const totalDuration = getVideoDuration(project);
  const time = Math.max(0, Math.min(rawTime, Math.max(0, totalDuration - 0.001)));
  if (time < project.coverSeconds) {
    return { stage: 'cover', questionIndex: 0, localTime: time, remaining: project.countdown, totalDuration };
  }
  const questionDuration = project.countdown + project.revealSeconds;
  const questionAreaEnd = project.coverSeconds + project.questions.length * questionDuration;
  if (time >= questionAreaEnd || !project.questions.length) {
    return { stage: 'end', questionIndex: Math.max(0, project.questions.length - 1), localTime: time - questionAreaEnd, remaining: 0, totalDuration };
  }
  const relative = time - project.coverSeconds;
  const questionIndex = Math.min(project.questions.length - 1, Math.floor(relative / questionDuration));
  const localTime = relative - questionIndex * questionDuration;
  const answer = localTime >= project.countdown;
  return {
    stage: answer ? 'answer' : 'question',
    questionIndex,
    localTime,
    remaining: answer ? 0 : Math.max(1, Math.ceil(project.countdown - localTime)),
    totalDuration,
  };
}

export function renderVideoFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  time: number,
  outputWidth = VIDEO_WIDTH,
  outputHeight = VIDEO_HEIGHT,
  showSafeArea = false,
): VideoFrame {
  const scaleX = outputWidth / VIDEO_WIDTH;
  const scaleY = outputHeight / VIDEO_HEIGHT;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  ctx.clearRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
  paper(ctx);
  const frame = getVideoFrame(project, time);
  if (frame.stage === 'cover') cover(ctx, project, frame.localTime);
  else if (frame.stage === 'end') end(ctx, project, frame.localTime);
  else if (project.type === 'quiz') quiz(ctx, project, frame);
  else if (project.type === 'duel') duel(ctx, project, frame);
  else crossword(ctx, project, frame);

  if (showSafeArea) {
    ctx.save();
    ctx.strokeStyle = 'rgba(239,56,47,0.6)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 12]);
    ctx.strokeRect(52, 88, 976, 1530);
    ctx.fillStyle = 'rgba(239,56,47,0.75)';
    ctx.font = font(SANS, 700, 18);
    trackedText(ctx, 'GÜVENLİ ALAN', 64, 78, 2);
    ctx.restore();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return frame;
}

export interface ExportedVideo {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  duration: number;
}

function supportedRecordingType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

export async function exportVideo(
  project: Project,
  fps: 24 | 30,
  onProgress: (progress: number, time: number) => void,
  signal?: AbortSignal,
): Promise<ExportedVideo> {
  if (!project.questions.length) throw new Error('Video üretmek için en az bir soru ekleyin.');
  const mimeType = supportedRecordingType();
  if (!mimeType || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('Bu tarayıcı canvas video kaydını desteklemiyor. Güncel Chrome, Edge veya Safari kullanın; PNG kapak dışa aktarımı yine kullanılabilir.');
  }
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;
  canvas.style.cssText = 'position:fixed;left:-20px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) { canvas.remove(); throw new Error('Canvas başlatılamadı.'); }
  renderVideoFrame(ctx, project, 0);
  const stream = canvas.captureStream(fps);
  const chunks: BlobPart[] = [];
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    canvas.remove();
    throw new Error('Video kaydedici başlatılamadı. Tarayıcınızın donanım kodlayıcısını kontrol edin.');
  }
  const duration = getVideoDuration(project);

  return new Promise<ExportedVideo>((resolve, reject) => {
    let timer = 0;
    let cancelled = false;
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      stream.getTracks().forEach((track) => track.stop());
      signal?.removeEventListener('abort', abort);
      canvas.remove();
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const abort = () => {
      cancelled = true;
      if (recorder.state !== 'inactive') recorder.stop();
      else fail(new DOMException('Üretim iptal edildi.', 'AbortError'));
    };
    signal?.addEventListener('abort', abort, { once: true });
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => fail(new Error('Video kodlanırken bir hata oluştu.'));
    recorder.onstop = () => {
      if (settled) return;
      if (cancelled) { fail(new DOMException('Üretim iptal edildi.', 'AbortError')); return; }
      settled = true;
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      if (!blob.size) { reject(new Error('Video dosyası oluşturulamadı.')); return; }
      resolve({ blob, mimeType, extension: mimeType.includes('mp4') ? 'mp4' : 'webm', duration });
    };

    const startedAt = performance.now();
    const draw = () => {
      if (cancelled || settled) return;
      const elapsed = (performance.now() - startedAt) / 1000;
      const time = Math.min(elapsed, duration - 0.001);
      renderVideoFrame(ctx, project, time);
      onProgress(Math.min(1, elapsed / duration), time);
      if (elapsed >= duration) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }
      timer = window.setTimeout(draw, 1000 / fps);
    };
    try {
      recorder.start(250);
      draw();
    } catch (error) {
      fail(error instanceof Error ? error : new Error('Video kaydı başlatılamadı.'));
    }
  });
}

export async function exportStill(project: Project, time = 0.8): Promise<Blob> {
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Görsel oluşturulamadı.');
  renderVideoFrame(ctx, project, time);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG dosyası oluşturulamadı.')), 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const namedFile = typeof File !== 'undefined' ? new File([blob], filename, { type: blob.type }) : blob;
  const url = URL.createObjectURL(namedFile);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.setAttribute('download', filename);
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  // Keep both the anchor and object URL alive until the browser has consumed them.
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 5000);
}

export function safeFilename(value: string): string {
  return normalizeTurkish(value)
    .replace(/[^a-z0-9\s-]+/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .slice(0, 80) || 'paper-reel';
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}
