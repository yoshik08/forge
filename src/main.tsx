import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { exportText, saveFile } from './store/backup';
import './lib/install';
import './styles.css';

/** Last line of defence: the log is already saved, so offer a reload and a way to keep a copy. */
class Crash extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-5">
        <h1 className="text-3xl font-semibold">Something broke on this screen</h1>
        <p className="text-dim">Your log is saved on this device. Reload to carry on. If it keeps happening, save a backup first.</p>
        <div className="flex gap-2">
          <button type="button" className="btn flex-1" onClick={() => void saveFile('forge-backup.json', exportText())}>Save backup</button>
          <button type="button" className="btn btn-go flex-1" onClick={() => { location.hash = ''; location.reload(); }}>Reload</button>
        </div>
      </main>
    );
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><Crash><App /></Crash></StrictMode>);
