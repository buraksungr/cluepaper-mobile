import { useCallback, useState } from 'react';
import { BookOpen, Home as HomeIcon, LayoutTemplate, Plus, Settings as SettingsIcon } from 'lucide-react';
import CreateProject from './components/CreateProject';
import Editor from './components/Editor';
import Home from './components/Home';
import Library from './components/Library';
import PreviewStudio from './components/PreviewStudio';
import Settings from './components/Settings';
import Templates from './components/Templates';
import { Toast } from './components/UI';
import { StudioProvider, useStudio } from './store';
import type { AppTab, CompetitionType, Project } from './types';

type Screen = { name: 'tabs' } | { name: 'editor'; projectId: string } | { name: 'preview'; projectId: string };
type ToastState = { message: string; tone: 'default' | 'success' | 'error'; id: number };

const navItems: Array<{ id: AppTab; label: string; icon: typeof HomeIcon }> = [
  { id: 'home', label: 'Ana Sayfa', icon: HomeIcon },
  { id: 'create', label: 'Oluştur', icon: Plus },
  { id: 'templates', label: 'Şablonlar', icon: LayoutTemplate },
  { id: 'library', label: 'Kütüphane', icon: BookOpen },
  { id: 'settings', label: 'Ayarlar', icon: SettingsIcon },
];

function StudioApp() {
  const { state } = useStudio();
  const [tab, setTab] = useState<AppTab>('home');
  const [screen, setScreen] = useState<Screen>({ name: 'tabs' });
  const [createType, setCreateType] = useState<CompetitionType>('quiz');
  const [createKey, setCreateKey] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((message: string, tone: 'default' | 'success' | 'error' = 'default') => {
    setToast({ message, tone, id: Date.now() });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const navigate = (next: AppTab) => {
    if (next === 'create') {
      setCreateKey((value) => value + 1);
    }
    setTab(next);
    setScreen({ name: 'tabs' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCreate = (type: CompetitionType = 'quiz') => {
    setCreateType(type);
    setCreateKey((value) => value + 1);
    setTab('create');
    setScreen({ name: 'tabs' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditor = (project: Project) => {
    setScreen({ name: 'editor', projectId: project.id });
    window.scrollTo({ top: 0 });
  };
  const openPreview = (project: Project) => {
    setScreen({ name: 'preview', projectId: project.id });
    window.scrollTo({ top: 0 });
  };

  let content;
  if (screen.name === 'editor') {
    const project = state.projects.find((item) => item.id === screen.projectId);
    content = project ? <Editor project={project} onBack={() => navigate('home')} onPreview={() => setScreen({ name: 'preview', projectId: project.id })} onDeleted={() => navigate('home')} onOpenSettings={() => navigate('settings')} notify={notify} /> : null;
  } else if (screen.name === 'preview') {
    const project = state.projects.find((item) => item.id === screen.projectId);
    content = project ? <PreviewStudio project={project} onBack={() => setScreen({ name: 'editor', projectId: project.id })} notify={notify} /> : null;
  } else if (tab === 'home') {
    content = <Home onCreate={openCreate} onOpenProject={openPreview} onNavigate={navigate} notify={notify} />;
  } else if (tab === 'create') {
    content = <CreateProject key={createKey} initialType={createType} onCreated={(project) => setScreen({ name: 'editor', projectId: project.id })} onOpenSettings={() => navigate('settings')} notify={notify} />;
  } else if (tab === 'templates') {
    content = <Templates onUse={openCreate} />;
  } else if (tab === 'library') {
    content = <Library onOpenProject={openEditor} />;
  } else {
    content = <Settings notify={notify} />;
  }

  if (!content) {
    content = <Home onCreate={openCreate} onOpenProject={openPreview} onNavigate={navigate} notify={notify} />;
  }

  return (
    <div className="app-root">
      <main className={`app-container ${screen.name !== 'tabs' ? 'focused-screen' : ''}`}>{content}</main>
      {screen.name === 'tabs' && <nav className="bottom-nav" aria-label="Ana navigasyon">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return <button key={item.id} className={`${active ? 'active' : ''} ${item.id === 'create' ? 'create-nav' : ''}`} onClick={() => item.id === 'create' ? openCreate() : navigate(item.id)} aria-current={active ? 'page' : undefined}><span className="nav-icon"><Icon size={item.id === 'create' ? 22 : 20} strokeWidth={active ? 2.2 : 1.8} /></span><small>{item.label}</small></button>;
        })}
      </nav>}
      {toast && <Toast key={toast.id} message={toast.message} tone={toast.tone} onClose={dismissToast} />}
    </div>
  );
}

export default function App() {
  return <StudioProvider><StudioApp /></StudioProvider>;
}
