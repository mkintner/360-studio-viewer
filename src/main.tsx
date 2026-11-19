import { Aperture, FolderOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { version } from '../package.json';
import { openTourPackage, type OpenTour } from './reader';
import { TourPlayer } from './viewer/TourPlayer';
import './styles.css';

function ViewerApp() {
  const [tour, setTour] = useState<OpenTour>();
  const [sequence, setSequence] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const current = useRef<OpenTour | undefined>(undefined);
  const attempt = useRef(0);
  const openPicker = () => input.current?.click();

  useEffect(() => () => {
    attempt.current++;
    current.current?.dispose();
  }, []);

  async function open(file: File) {
    const id = ++attempt.current;
    setBusy(true);
    setError('');
    try {
      const candidate = await openTourPackage(file);
      if (id !== attempt.current) {
        candidate.dispose();
        return;
      }
      current.current?.dispose();
      current.current = candidate;
      setTour(candidate);
      setSequence(id);
    } catch (cause) {
      if (id === attempt.current) {
        setError(cause instanceof Error ? cause.message : 'The tour could not be opened.');
      }
    } finally {
      if (id === attempt.current) setBusy(false);
    }
  }

  return <>
    <input ref={input} hidden type="file" accept=".360cnerdai,.zip" onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) void open(file);
    }} />
    {tour ? <TourPlayer key={sequence} project={tour.project} readAsset={tour.readAsset}
      onOpenPackage={openPicker} opening={busy} /> :
      <main className="delivery-gate">
        <div>
          <h1><Aperture aria-hidden size={25} /> 360 Studio Viewer</h1>
          <p>Open an exported .360cnerdai client tour or web ZIP from your device. The viewer reads the archive locally.</p>
          <div className="button-row">
            <button type="button" className="button primary" disabled={busy} onClick={openPicker}>
              <FolderOpen size={17} aria-hidden /> {busy ? 'Opening tour…' : 'Open tour package'}
            </button>
          </div>
          {error && <p role="alert" className="delivery-error">{error}</p>}
          {busy && <span role="status" className="sr-only">Opening tour…</span>}
          <small className="app-version">v{version}</small>
        </div>
      </main>}
    {tour && (error || busy) && <div className="delivery-toast" role={error ? 'alert' : 'status'}>
      {error || 'Opening tour…'}
      {error && <button type="button" onClick={() => setError('')}>Dismiss</button>}
    </div>}
  </>;
}

createRoot(document.getElementById('root')!).render(<ViewerApp />);
