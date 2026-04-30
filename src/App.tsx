import { useEffect, useState } from 'react';
import { CaptureBar } from './components/CaptureBar';
import { SkyView } from './views/SkyView';
import { ListView } from './views/ListView';
import { ArchiveView } from './views/ArchiveView';
import { wakeDueSnoozes } from './db/operations';

type View = 'sky' | 'list' | 'archive';

export function App() {
  const [view, setView] = useState<View>('sky');

  // On startup, wake any snoozed stars whose time has come.
  // Cheap, idempotent, and has to happen somewhere.
  useEffect(() => {
    wakeDueSnoozes();
  }, []);

  // Cmd-L (or Ctrl-L) toggles between sky and list. Archive is a separate
  // destination — the shortcut never lands there.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setView(v => (v === 'list' ? 'sky' : 'list'));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Pensieve</div>
        <nav className="view-switch">
          <button
            className={view === 'sky' ? 'active' : ''}
            onClick={() => setView('sky')}
          >
            Sky
          </button>
          <button
            className={view === 'list' ? 'active' : ''}
            onClick={() => setView('list')}
          >
            List
          </button>
          <button
            className={view === 'archive' ? 'active' : ''}
            onClick={() => setView('archive')}
          >
            Archive
          </button>
          <span className="kbd-hint">⌘L</span>
        </nav>
      </header>

      <main className="main">
        <CaptureBar />
        {view === 'sky' && <SkyView />}
        {view === 'list' && <ListView />}
        {view === 'archive' && <ArchiveView />}
      </main>
    </div>
  );
}
