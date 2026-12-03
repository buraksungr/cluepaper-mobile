import { useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, Check, Pin, Search, ShieldCheck, X } from 'lucide-react';
import { TYPE_META } from '../data';
import { normalizeTurkish } from '../lib/questionQuality';
import { useStudio } from '../store';
import type { Project, Question } from '../types';
import { PageHeader } from './UI';

type Filter = 'all' | 'pinned' | 'used';

export default function Library({ onOpenProject }: { onOpenProject: (project: Project) => void }) {
  const { state, updateQuestion } = useStudio();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const entries = useMemo(() => state.projects.flatMap((project) => project.questions.map((question) => ({ project, question }))), [state.projects]);
  const filtered = entries.filter(({ question }) => {
    const matchesFilter = filter === 'all' || (filter === 'pinned' && question.pinned) || (filter === 'used' && question.used);
    const haystack = normalizeTurkish(`${question.prompt} ${question.answer} ${question.hint}`);
    return matchesFilter && haystack.includes(normalizeTurkish(query));
  }).sort((a, b) => Number(b.question.pinned) - Number(a.question.pinned));
  const usedCount = entries.filter(({ question }) => question.used).length;
  const pinnedCount = entries.filter(({ question }) => question.pinned).length;

  return (
    <div className="library-page page-enter">
      <PageHeader title="Soru kütüphanesi" subtitle="Bütün projelerdeki içerikleri ve kalıcı durumları yönet." />
      <div className="library-stats"><div><strong>{entries.length}</strong><span>Toplam soru</span></div><div><strong>{pinnedCount}</strong><span>Sabitlenen</span></div><div><strong>{usedCount}</strong><span>Kullanıldı</span></div></div>
      <label className="search-box"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Soru, cevap veya ipucu ara" aria-label="Kütüphanede ara" />{query && <button onClick={() => setQuery('')} aria-label="Aramayı temizle"><X size={16} /></button>}</label>
      <div className="filter-tabs">{([['all', 'Tümü'], ['pinned', 'Sabitlenen'], ['used', 'Kullanıldı']] as Array<[Filter, string]>).map(([value, label]) => <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}<span>{value === 'all' ? entries.length : value === 'pinned' ? pinnedCount : usedCount}</span></button>)}</div>
      <div className="persistent-note"><ShieldCheck size={16} /><span>Durum değişiklikleri anında cihazına kaydedilir ve yeni AI üretimlerinde kullanılır.</span></div>
      <div className="library-list">
        {filtered.map(({ project, question }) => <article className="library-question" key={question.id}>
          <div className="library-question-top"><span className="eyebrow">{TYPE_META[question.type].short} · {question.number}. soru</span><div><button className={`flag-button ${question.pinned ? 'pin-active' : ''}`} onClick={() => updateQuestion(project.id, question.id, { pinned: !question.pinned })} aria-label="Sabitleme durumunu değiştir"><Pin size={16} fill={question.pinned ? 'currentColor' : 'none'} /></button><button className={`used-button ${question.used ? 'used-active' : ''}`} onClick={() => updateQuestion(project.id, question.id, { used: !question.used })}>{question.used && <Check size={13} />} Kullanıldı</button></div></div>
          <h2>{question.prompt}</h2>
          <p className="library-answer"><span>Cevap</span>{question.answer}</p>
          <div className="library-question-footer"><span>{project.title} · {question.difficulty}</span><button className="text-button" onClick={() => onOpenProject(project)}>Projede aç <ArrowUpRight size={15} /></button></div>
        </article>)}
      </div>
      {!filtered.length && <div className="empty-state"><BookOpen size={30} /><h2>Sonuç bulunamadı</h2><p>{entries.length ? 'Arama veya filtreyi değiştirerek yeniden deneyin.' : 'Bir proje oluşturduğunda soruların burada birikir.'}</p></div>}
    </div>
  );
}
