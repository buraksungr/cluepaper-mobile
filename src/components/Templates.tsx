import { useMemo, useState } from 'react';
import { ArrowRight, Check, Clock3, Ratio, ShieldCheck } from 'lucide-react';
import { createSeedProjects, TYPE_META } from '../data';
import type { CompetitionType, Project } from '../types';
import { getQuestionStart } from '../lib/video';
import { PageHeader } from './UI';
import VideoCanvas from './VideoCanvas';

type Stage = 'cover' | 'question' | 'answer';

function TemplateCard({ project, onUse }: { project: Project; onUse: () => void }) {
  const [stage, setStage] = useState<Stage>('question');
  const time = stage === 'cover' ? 0.8 : getQuestionStart(project, 0) + (stage === 'answer' ? project.countdown + 0.4 : 1.2);
  return (
    <article className="template-card">
      <div className="template-preview">
        <VideoCanvas project={project} time={time} width={360} />
        <span className="template-format-badge">9:16</span>
      </div>
      <div className="template-info">
        <span className="eyebrow">{TYPE_META[project.type].eyebrow}</span>
        <h2>{TYPE_META[project.type].name}</h2>
        <p>{TYPE_META[project.type].description}</p>
        <div className="stage-switch" aria-label="Şablon aşaması">
          {(['cover', 'question', 'answer'] as Stage[]).map((item) => (
            <button key={item} className={stage === item ? 'active' : ''} onClick={() => setStage(item)}>
              {stage === item && <Check size={12} />}{item === 'cover' ? 'Kapak' : item === 'question' ? 'Soru' : 'Cevap'}
            </button>
          ))}
        </div>
        <div className="template-features"><span><Ratio size={14} /> 1080 × 1920</span><span><Clock3 size={14} /> Ayarlanabilir süre</span><span><ShieldCheck size={14} /> Güvenli alan</span></div>
        <button className="button button-dark template-use" onClick={onUse}>Bu şablonla oluştur <ArrowRight size={17} /></button>
      </div>
    </article>
  );
}

export default function Templates({ onUse }: { onUse: (type: CompetitionType) => void }) {
  const projects = useMemo(() => createSeedProjects(), []);
  const byType = Object.fromEntries(projects.map((project) => [project.type, project])) as Record<CompetitionType, Project>;
  return (
    <div className="templates-page page-enter">
      <PageHeader title="Video şablonları" subtitle="Tek görsel dil. Her formata özgü kompozisyon." />
      <div className="design-note"><span className="design-swatch" /><p><strong>Paper Reel görsel sistemi</strong>Fildişi kâğıt, karakterli serif, geometrik çerçeveler ve kontrollü renk. Aşamalar arasında kimlik değişmez.</p></div>
      <div className="template-grid">
        {(Object.keys(TYPE_META) as CompetitionType[]).map((type) => <TemplateCard key={type} project={byType[type]} onUse={() => onUse(type)} />)}
      </div>
    </div>
  );
}
