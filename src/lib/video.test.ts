import { describe, expect, it } from 'vitest';
import { createSeedProjects } from '../data';
import { buildCrosswordLayout } from './crossword';
import { getQuestionStart, getVideoDuration, getVideoFrame } from './video';

describe('video aşamaları', () => {
  const project = createSeedProjects().find((item) => item.type === 'quiz')!;

  it('kapak → soru → cevap → sonraki soru → kapanış sırasını korur', () => {
    expect(getVideoFrame(project, 0.5).stage).toBe('cover');
    expect(getVideoFrame(project, getQuestionStart(project, 0) + 1).stage).toBe('question');
    expect(getVideoFrame(project, getQuestionStart(project, 0) + project.countdown + 0.2).stage).toBe('answer');
    expect(getVideoFrame(project, getQuestionStart(project, 1) + 1).questionIndex).toBe(1);
    expect(getVideoFrame(project, getVideoDuration(project) - 0.5).stage).toBe('end');
  });

  it('süre her soru ve ortak alanlarla birlikte doğru hesaplanır', () => {
    expect(getVideoDuration(project)).toBe(project.coverSeconds + project.questions.length * (project.countdown + project.revealSeconds) + 2.8);
  });
});

describe('kare bulmaca yerleşimi', () => {
  it('referans örneğindeki kesişimlerde harf çakışması oluşturmaz', () => {
    const project = createSeedProjects().find((item) => item.type === 'crossword')!;
    const layout = buildCrosswordLayout(project.questions);
    expect(layout.cells.size).toBe(36);
    expect(layout.cells.get('0:5')?.letter).toBe('L');
    expect(layout.cells.get('2:10')?.letter).toBe('E');
    expect(layout.cells.get('8:8')?.letter).toBe('İ');
  });
});
