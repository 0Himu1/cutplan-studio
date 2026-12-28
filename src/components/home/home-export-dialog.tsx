'use client';

import { useState } from 'react';
import { EditorDialog } from '@/components/furniture/editor-dialog';
import type { HomeData } from '@/lib/home/model';
import type { HomeFormat } from './home-export';

const FORMATS: { format: HomeFormat; label: string; note: string }[] = [
  { format: 'dae', label: 'SketchUp (.dae)', note: 'Unzip the download, then use File > Import in SketchUp.' },
  { format: 'glb', label: 'glTF binary (.glb)', note: 'Blender, 3ds Max, web viewers and AR.' },
];

export function HomeExportDialog({ home, name, onClose }: { home: HomeData; name: string; onClose: () => void }) {
  const [working, setWorking] = useState<HomeFormat | null>(null), [message, setMessage] = useState(''), [ceilings, setCeilings] = useState(false);
  const empty = !Object.keys(home.elements).length && !home.kitchens?.length;
  const run = async (format: HomeFormat) => {
    setWorking(format); setMessage('');
    try {
      const { exportHome } = await import('./home-export'), result = await exportHome(format, home, name, ceilings);
      const url = URL.createObjectURL(result.blob), link = document.createElement('a'); link.href = url; link.download = result.fileName; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage([`Downloaded ${result.fileName}.`, result.noCatalog && 'The material list could not be read, so cabinets have their preview colours.', result.skippedTextures > 0 && `${result.skippedTextures} finish picture${result.skippedTextures > 1 ? 's' : ''} could not be loaded; those faces have a plain colour.`].filter(Boolean).join(' '));
    } catch { setMessage('The file could not be made. Try again.'); }
    finally { setWorking(null); }
  };
  return <EditorDialog title="Export 3D model" onClose={() => { if (!working) onClose(); }}>
    <label className="home-trace-row"><input type="checkbox" checked={ceilings} disabled={Boolean(working)} onChange={event => setCeilings(event.target.checked)} />Include ceilings</label>
    <div className="cad-context" role="group" aria-label="3D model formats">
      {FORMATS.map(item => <button type="button" key={item.format} className="cad-export-format" disabled={Boolean(working) || empty} onClick={() => void run(item.format)}><span>{working === item.format ? 'Preparing…' : item.label}</span><small>{item.note}</small></button>)}
    </div>
    <p className="cad-export-note" role="status">{message || (empty ? 'Draw or import a home first.' : 'The whole home at real size, with doors and windows closed.')}</p>
  </EditorDialog>;
}
