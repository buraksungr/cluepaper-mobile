import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, Expand, FileImage, Pause, Play, Share2, Shield, SkipBack, SkipForward, Video, X } from 'lucide-react';
import { TYPE_META } from '../data';
import { downloadBlob, exportStill, exportVideo, formatTime, getQuestionStart, getVideoDuration, getVideoFrame, safeFilename, type ExportedVideo } from '../lib/video';
import { useStudio } from '../store';
import type { Project } from '../types';
import { Modal, PageHeader, Toggle } from './UI';
import VideoCanvas from './VideoCanvas';

type ExportStatus = 'idle' | 'recording' | 'done' | 'error';

export default function PreviewStudio({ project, onBack, notify }: {
  project: Project;
  onBack: () => void;
  notify: (message: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const { state, patchProject } = useStudio();
  const duration = getVideoDuration(project);
  const [time, setTime] = useState(0.8);
  const [playing, setPlaying] = useState(false);
  const [safeArea, setSafeArea] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<ExportStatus>('idle');
  const [exportProgress, setExportProgress] = useState(0);
  const [exportTime, setExportTime] = useState(0);
  const [exported, setExported] = useState<ExportedVideo | null>(null);
  const [exportError, setExportError] = useState('');
  const timeRef = useRef(time);
  const exportAbort = useRef<AbortController | null>(null);
  timeRef.current = time;
  const frame = getVideoFrame(project, time);

  useEffect(() => { setTime(0.8); setPlaying(false); }, [project.id]);
  useEffect(() => { if (time > duration) setTime(0.8); }, [duration, time]);

  useEffect(() => {
    if (!playing) return;
    let animation = 0;
    const started = performance.now() - timeRef.current * 1000;
    const tick = (now: number) => {
      const next = (now - started) / 1000;
      if (next >= duration) {
        setTime(duration - 0.001);
        setPlaying(false);
        return;
      }
      setTime(next);
      animation = requestAnimationFrame(tick);
    };
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [playing, duration]);

  const togglePlay = () => {
    if (time >= duration - 0.05) setTime(0.8);
    setPlaying((value) => !value);
  };

  const jumpQuestion = (direction: number) => {
    setPlaying(false);
    if (frame.stage === 'cover') setTime(direction > 0 ? getQuestionStart(project, 0) + 0.45 : 0.8);
    else if (frame.stage === 'end') setTime(direction > 0 ? 0.8 : getQuestionStart(project, project.questions.length - 1) + 0.45);
    else {
      const index = Math.max(0, Math.min(project.questions.length - 1, frame.questionIndex + direction));
      setTime(getQuestionStart(project, index) + 0.45);
    }
  };

  const createPng = async () => {
    try {
      const blob = await exportStill(project);
      downloadBlob(blob, `${safeFilename(project.title)}-kapak-1080x1920.png`);
      notify('1080×1920 PNG kapak indirildi.', 'success');
    } catch (error) { notify(error instanceof Error ? error.message : 'PNG üretilemedi.', 'error'); }
  };

  const startExport = async () => {
    setPlaying(false);
    setExportStatus('recording');
    setExportProgress(0);
    setExportTime(0);
    setExportError('');
    const controller = new AbortController();
    exportAbort.current = controller;
    try {
      const result = await exportVideo(project, state.settings.exportFps, (progress, currentTime) => {
        setExportProgress(progress);
        setExportTime(currentTime);
      }, controller.signal);
      setExported(result);
      setExportStatus('done');
      patchProject(project.id, { lastExportedAt: new Date().toISOString() });
      const filename = `${safeFilename(project.title)}-1080x1920.${result.extension}`;
      downloadBlob(result.blob, filename);
      notify(`${filename} hazır ve indirildi.`, 'success');
    } catch (error) {
      if (controller.signal.aborted) {
        setExportStatus('idle');
      } else {
        setExportError(error instanceof Error ? error.message : 'Video üretilemedi.');
        setExportStatus('error');
      }
    } finally { exportAbort.current = null; }
  };

  const downloadAgain = () => {
    if (!exported) return;
    downloadBlob(exported.blob, `${safeFilename(project.title)}-1080x1920.${exported.extension}`);
  };

  const shareVideo = async () => {
    if (!exported) return;
    const file = new File([exported.blob], `${safeFilename(project.title)}.${exported.extension}`, { type: exported.mimeType });
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
      notify('Bu cihaz dosya paylaşımını desteklemiyor. İndirilen videoyu galeriden paylaşabilirsin.', 'error');
      return;
    }
    try { await navigator.share({ files: [file], title: project.title }); } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      notify('Paylaşım açılamadı. Videoyu indirerek paylaşabilirsin.', 'error');
    }
  };

  const closeExport = () => {
    if (exportStatus === 'recording') return;
    setExportOpen(false);
    setExportStatus('idle');
    setExported(null);
  };

  return (
    <div className="preview-page page-enter">
      <PageHeader title="Video önizleme" subtitle={`${project.title} · ${TYPE_META[project.type].name}`} onBack={onBack} action={<span className="step-badge">03 / 03</span>} />
      <div className="preview-layout">
        <section className="player-column">
          <div className="video-player-shell">
            <VideoCanvas project={project} time={time} width={540} showSafeArea={safeArea} />
            <div className="player-stage-badge">{frame.stage === 'cover' ? 'KAPAK' : frame.stage === 'end' ? 'KAPANIŞ' : frame.stage === 'answer' ? `CEVAP ${frame.questionIndex + 1}` : `SORU ${frame.questionIndex + 1}`}</div>
          </div>
          <div className="player-controls">
            <input className="timeline" type="range" min={0} max={duration} step={0.01} value={time} style={{ '--progress': `${(time / duration) * 100}%` } as React.CSSProperties} onChange={(event) => { setPlaying(false); setTime(Number(event.target.value)); }} aria-label="Video zaman çizelgesi" />
            <div className="player-control-row">
              <span className="time-code">{formatTime(time)} <i>/</i> {formatTime(duration)}</span>
              <div className="playback-buttons"><button onClick={() => jumpQuestion(-1)} aria-label="Önceki soru"><SkipBack size={19} /></button><button className="play-button" onClick={togglePlay} aria-label={playing ? 'Duraklat' : 'Oynat'}>{playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}</button><button onClick={() => jumpQuestion(1)} aria-label="Sonraki soru"><SkipForward size={19} /></button></div>
              <span className="player-resolution">1080p</span>
            </div>
          </div>
          <div className="chapter-strip"><button className={frame.stage === 'cover' ? 'active' : ''} onClick={() => { setPlaying(false); setTime(0.8); }}>Kapak</button>{project.questions.map((question, index) => <button key={question.id} className={frame.questionIndex === index && (frame.stage === 'question' || frame.stage === 'answer') ? 'active' : ''} onClick={() => { setPlaying(false); setTime(getQuestionStart(project, index) + 0.45); }}>{index + 1}</button>)}<button className={frame.stage === 'end' ? 'active' : ''} onClick={() => { setPlaying(false); setTime(duration - 1); }}>Son</button></div>
        </section>

        <aside className="export-panel">
          <div className="export-panel-heading"><span className="section-kicker">ÜRETİM AYARLARI</span><h2>Yayınlamaya hazır.</h2><p>Önizlemedeki aşamalar ve tasarım, aynı video motoruyla dışa aktarılır.</p></div>
          <div className="output-specs"><div><span>ÇÖZÜNÜRLÜK</span><strong>1080 × 1920</strong></div><div><span>ORAN</span><strong>9:16 dikey</strong></div><div><span>SÜRE</span><strong>{formatTime(duration)}</strong></div><div><span>KARE HIZI</span><strong>{state.settings.exportFps} fps</strong></div></div>
          <div className="timing-settings"><label>Süre / soru</label><div className="segmented-control">{[3, 4, 5, 8].map((seconds) => <button key={seconds} className={project.countdown === seconds ? 'active' : ''} onClick={() => { setTime(0.8); patchProject(project.id, { countdown: seconds }); }}>{seconds} sn</button>)}</div><label>Cevap gösterimi</label><div className="segmented-control">{[2, 2.5, 3].map((seconds) => <button key={seconds} className={project.revealSeconds === seconds ? 'active' : ''} onClick={() => { setTime(0.8); patchProject(project.id, { revealSeconds: seconds }); }}>{seconds} sn</button>)}</div></div>
          <div className="safe-area-toggle"><span><Shield size={17} /><span><strong>Güvenli alan çizgileri</strong><small>Yalnızca önizlemede görünür</small></span></span><Toggle checked={safeArea} onChange={setSafeArea} label="Güvenli alan çizgilerini göster" /></div>
          <button className="button button-primary export-button" onClick={() => { setExportOpen(true); setExportStatus('idle'); setExported(null); }}><Video size={18} /> Videoyu üret <Expand size={17} /></button>
          <button className="button button-secondary" onClick={createPng}><FileImage size={18} /> PNG kapak indir</button>
          <p className="export-footnote"><Check size={13} /> Reels, Shorts ve TikTok için güvenli yerleşim</p>
        </aside>
      </div>

      {exportOpen && <Modal title={exportStatus === 'done' ? 'Videon hazır' : 'Dikey video üret'} onClose={exportStatus === 'recording' ? undefined : closeExport} className="export-sheet">
        {exportStatus === 'idle' && <div className="export-start"><div className="export-summary-icon"><Video size={28} /></div><h3>{project.title}</h3><p>{project.questions.length} soru · {formatTime(duration)} · 1080 × 1920 · {state.settings.exportFps} fps</p><div className="export-format-note">Cihazın desteklediği en uygun <strong>MP4 veya WebM</strong> kodlayıcısı kullanılır.</div><button className="button button-primary" onClick={startExport}><Video size={18} /> Üretimi başlat</button><small>Üretim video süresi kadar sürer. Bu sırada uygulamayı açık tut.</small></div>}
        {exportStatus === 'recording' && <div className="export-recording"><div className="export-live-preview"><VideoCanvas project={project} time={exportTime} width={180} /><span className="recording-dot">KAYIT</span></div><h3>Video kare kare üretiliyor</h3><p>{formatTime(exportTime)} / {formatTime(duration)}</p><div className="export-progress"><span style={{ width: `${exportProgress * 100}%` }} /></div><strong>%{Math.floor(exportProgress * 100)}</strong><button className="text-button danger-text" onClick={() => exportAbort.current?.abort()}><X size={15} /> Üretimi iptal et</button></div>}
        {exportStatus === 'done' && exported && <div className="export-done"><span className="success-mark"><Check size={28} /></span><h3>{project.title}</h3><p>{(exported.blob.size / 1024 / 1024).toFixed(1)} MB · {exported.extension.toUpperCase()} · 1080 × 1920</p><button className="button button-primary" onClick={downloadAgain}><Download size={18} /> Tekrar indir</button><button className="button button-secondary" onClick={shareVideo}><Share2 size={18} /> Paylaş</button></div>}
        {exportStatus === 'error' && <div className="export-error"><h3>Üretim tamamlanamadı</h3><p>{exportError}</p><button className="button button-primary" onClick={startExport}>Tekrar dene</button><button className="text-button" onClick={closeExport}>Kapat</button></div>}
      </Modal>}
    </div>
  );
}
