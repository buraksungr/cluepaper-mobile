import { ArrowRight, ArrowUpRight, BookOpen, CheckCircle2, Copy, Grid3X3, HardDrive, ListChecks, Plus, Sparkles, Swords } from 'lucide-react';
import { TYPE_META } from '../data';
import { useStudio } from '../store';
import type { AppTab, CompetitionType, Project } from '../types';
import { Brand } from './UI';
import VideoCanvas from './VideoCanvas';

const typeIcons = { crossword: Grid3X3, quiz: ListChecks, duel: Swords };

function relativeDate(value: string): string {
  const diff = Math.max(0, Date.now() - new Date(value).getTime());
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return 'Az önce';
  if (hours < 24) return `${hours} saat önce`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Dün' : `${days} gün önce`;
}

function ProjectRow({ project, onOpen, onDuplicate }: { project: Project; onOpen: () => void; onDuplicate: () => void }) {
  return (
    <article className="project-row">
      <button className="project-open" onClick={onOpen} aria-label={`${project.title} projesini aç`}>
        <div className="project-thumb"><VideoCanvas project={project} width={108} /></div>
        <div className="project-copy">
          <span className="eyebrow">{TYPE_META[project.type].short}</span>
          <h3>{project.title}</h3>
          <p>{project.questions.length} soru <i /> {relativeDate(project.updatedAt)}</p>
          <span className="project-ready"><CheckCircle2 size={13} /> 1080 × 1920</span>
        </div>
      </button>
      <div className="project-row-actions">
        <button className="icon-button subtle" onClick={onDuplicate} aria-label={`${project.title} projesini çoğalt`}><Copy size={17} /></button>
        <button className="icon-button subtle" onClick={onOpen} aria-label={`${project.title} projesini aç`}><ArrowUpRight size={18} /></button>
      </div>
    </article>
  );
}

export default function Home({ onCreate, onOpenProject, onNavigate, notify }: {
  onCreate: (type?: CompetitionType) => void;
  onOpenProject: (project: Project) => void;
  onNavigate: (tab: AppTab) => void;
  notify: (message: string) => void;
}) {
  const { state, duplicateProject } = useStudio();
  const projects = [...state.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const questionCount = state.projects.reduce((sum, project) => sum + project.questions.length, 0);

  return (
    <div className="home-page page-enter">
      <div className="home-topbar">
        <Brand />
        <div className="local-badge"><HardDrive size={14} /> Cihazda kayıtlı</div>
      </div>

      <section className="home-hero">
        <span className="section-kicker"><Sparkles size={14} /> DİKEY İÇERİK STÜDYOSU</span>
        <h1>Bir fikri, izlenen bir<br className="desktop-only" /> yarışmaya dönüştür.</h1>
        <p>Sorunu oluştur, editoryal şablonuna yerleştir ve Reels, Shorts ya da TikTok için üret.</p>
        <button className="button button-primary hero-button" onClick={() => onCreate()}><Plus size={19} /> Yeni yarışma oluştur <ArrowRight size={18} /></button>
        <div className="hero-stats" aria-label="Çalışma alanı özeti">
          <span><strong>{state.projects.length}</strong> proje</span><i />
          <span><strong>{questionCount}</strong> soru</span><i />
          <span><strong>3</strong> video formatı</span>
        </div>
      </section>

      <div className="home-content-grid">
        <section className="home-formats">
          <div className="section-heading"><div><span className="section-index">01</span><h2>Hızlı başlangıç</h2></div><button className="text-button" onClick={() => onNavigate('templates')}>Tüm şablonlar <ArrowRight size={15} /></button></div>
          <div className="format-list">
            {(Object.keys(TYPE_META) as CompetitionType[]).map((type) => {
              const Icon = typeIcons[type];
              return (
                <button className={`format-card format-${type}`} key={type} onClick={() => onCreate(type)}>
                  <span className="format-icon"><Icon size={23} strokeWidth={1.8} /></span>
                  <span className="format-card-copy"><strong>{TYPE_META[type].name}</strong><small>{TYPE_META[type].description}</small></span>
                  <span className="format-arrow"><ArrowUpRight size={19} /></span>
                </button>
              );
            })}
          </div>
          <button className="library-callout" onClick={() => onNavigate('library')}>
            <span className="library-callout-icon"><BookOpen size={22} /></span>
            <span><strong>Soru kütüphanen</strong><small>Sabitlenen ve kullanılan içerikleri tek yerden yönet.</small></span>
            <ArrowRight size={18} />
          </button>
        </section>

        <section className="recent-section">
          <div className="section-heading"><div><span className="section-index">02</span><h2>Son projeler</h2></div><span className="small-muted">Otomatik kaydedilir</span></div>
          <div className="project-list">
            {projects.slice(0, 4).map((project) => (
              <ProjectRow key={project.id} project={project} onOpen={() => onOpenProject(project)} onDuplicate={() => { duplicateProject(project.id); notify('Proje çoğaltıldı.'); }} />
            ))}
          </div>
          {!projects.length && <div className="empty-inline">İlk projeni oluşturduğunda burada görünecek.</div>}
        </section>
      </div>
    </div>
  );
}
