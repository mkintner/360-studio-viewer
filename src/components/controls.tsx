import {snapshotMedia} from '../viewer/snapshotMedia';
import { ArrowLeftRight, Expand, Focus, Layers2, Maximize, RectangleHorizontal, Ratio, Camera, Map as MapIcon, Orbit, Settings, Shrink } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type PointerEvent, type ReactNode } from 'react';
import type { DisplayMode, FrameRatio, MapLayout, OpeningInset, TourOpeningView } from '../../shared/model';

export const modeLabels: Record<DisplayMode, string> = {map: 'Map', panorama: '360°', combined: 'Map + 360°', flat: 'Flat'};
export const frameLabels: Record<FrameRatio, string> = {fit: 'Fit', '16:9': '16:9', '9:16': '9:16', '1:1': '1:1', '4:3': '4:3', '2.35:1': '2.35:1'};
export const mapLayoutLabels: Record<MapLayout, string> = {inset: 'Floating inset', split: 'Side by side', sidebar: 'Level sidebar'};
const modeIcons = {map: MapIcon, panorama: Orbit, combined: Layers2, flat: RectangleHorizontal};
type Icon = ComponentType<{size?: number; 'aria-hidden'?: boolean}>;

export function IconButton({icon: Glyph, label, onClick, disabled, pressed}: {icon: Icon; label: string; onClick: () => void; disabled?: boolean; pressed?: boolean}) {
  return <button type="button" className="icon-button" title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}><Glyph size={17} aria-hidden /></button>;
}

function DockMenu({label, icon: Glyph, children}: {label: string; icon: Icon; children: (close: () => void) => ReactNode}) {
  const menu = useRef<HTMLDetailsElement>(null);
  function close() {
    if (!menu.current) return;
    menu.current.open = false;
    menu.current.querySelector('summary')?.focus();
  }
  useEffect(() => {
    const closeOutside = (event: globalThis.PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);
  return <details className="dock-menu" ref={menu} onKeyDown={e => {
    if (e.key === 'Escape' && e.currentTarget.open) {e.stopPropagation(); close();}
  }}>
    <summary className="icon-button" title={label} aria-label={label}><Glyph size={17} aria-hidden /></summary>
    <div className="dock-popover" role="group" aria-label={label}>
      <span className="eyebrow">{label}</span>
      {children(close)}
    </div>
  </details>;
}

function Options<T extends string>({label, icon, values, value, change}: {label: string; icon: Icon; values: Record<T, string>; value: T; change: (value: T) => void}) {
  return <DockMenu label={label} icon={icon}>{close => (Object.keys(values) as T[]).map(option =>
    <button key={option} type="button" aria-pressed={value === option} onClick={() => {change(option); close();}}>{values[option]}</button>
  )}</DockMenu>;
}

type Inset = {x: number; y: number; width: number; height: number};
const defaultSplitWidth = 36;
const insetEdge = 12;
const insetBottom = 58;
const sizeLabels = {small: 'Small', medium: 'Medium', large: 'Large'};
function constrain(rect: Inset, canvasWidth: number, canvasHeight: number, minimumY: number): Inset {
  const maxWidth = Math.max(1, canvasWidth - 2 * insetEdge);
  const maxHeight = Math.max(1, canvasHeight - minimumY - insetBottom);
  const width = Math.min(maxWidth, Math.max(150, rect.width));
  const height = Math.min(maxHeight, Math.max(100, rect.height));
  return {width, height, x: Math.max(insetEdge, Math.min(rect.x, canvasWidth - width - insetEdge)),
    y: Math.max(minimumY, Math.min(rect.y, canvasHeight - height - insetBottom))};
}

function positionInset(saved: OpeningInset, width: number, height: number, minimumY: number): Inset {
  const availableWidth = Math.max(1, width - 2 * insetEdge);
  const availableHeight = Math.max(1, height - minimumY - insetBottom);
  const size = constrain({
    x: insetEdge, y: minimumY, width: saved.width * availableWidth, height: saved.height * availableHeight,
  }, width, height, minimumY);
  return {
    ...size, x: insetEdge + saved.x * Math.max(0, availableWidth - size.width),
    y: minimumY + saved.y * Math.max(0, availableHeight - size.height),
  };
}

type PinNamesControl = {shown: boolean; change: (show: boolean) => void};

export function StageSettings({mode, setMode, mapLayout, setMapLayout, showLabels, setShowLabels, pinNames, allowSidebar = false, mapAvailable=true, extras}: {
  mode: DisplayMode; setMode: (mode: DisplayMode) => void;
  mapLayout: MapLayout; setMapLayout: (layout: MapLayout) => void;
  showLabels: boolean; setShowLabels: (show: boolean) => void;
  pinNames?: PinNamesControl;
  allowSidebar?: boolean;mapAvailable?:boolean; extras?: ReactNode;
}) {
  return <div className="stage-settings">
    {mapAvailable&&<label className="check-row"><input type="checkbox" checked={mode === 'map' || mode === 'combined'}
      onChange={event => setMode(event.target.checked ? 'combined' : 'panorama')} /> Show map</label>}
    <label className="check-row"><input type="checkbox" checked={showLabels}
      onChange={event => setShowLabels(event.target.checked)} /> {pinNames ? 'Show arrow names' : 'Show names'}</label>
    {mapAvailable && pinNames && <label className="check-row"><input type="checkbox" checked={pinNames.shown}
      onChange={event => pinNames.change(event.target.checked)} /> Show pin names</label>}
    {mapAvailable&&<label className="field">Map layout<select value={mapLayout} onChange={event => {
      setMode('combined');
      setMapLayout(event.target.value as MapLayout);
    }}>{Object.entries(mapLayoutLabels).filter(([value]) => allowSidebar || value !== 'sidebar')
      .map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
    {extras}
  </div>;
}

export function Stage({mode, setMode, frame, setFrame, mapMain, swap, cycleMapLayout, detachedMap = false, mapLayout, setMapLayout, showLabels, setShowLabels, pinNames, allowSidebar = false, openingLayout, map, panorama, flat, reset, snapshot, onError, children, settingsExtras, mapAvailable=true}: {
  mode: DisplayMode; setMode: (mode: DisplayMode) => void; frame: FrameRatio; setFrame: (frame: FrameRatio) => void;
  mapMain: boolean; swap?: () => void; cycleMapLayout?: {change: () => void; disabled: boolean}; detachedMap?: boolean; map: ReactNode; panorama: ReactNode; flat: ReactNode;
  mapLayout: MapLayout; setMapLayout: (layout: MapLayout) => void; allowSidebar?: boolean;mapAvailable?:boolean;
  showLabels: boolean; setShowLabels: (show: boolean) => void;
  pinNames?: PinNamesControl;
  openingLayout?: Pick<TourOpeningView, 'inset' | 'splitWidth'>;
  reset: () => void; snapshot: () => void; onError: (message: string) => void; children?: ReactNode; settingsExtras?: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const gesture = useRef<{x: number; y: number; rect: Inset; resize: boolean} | null>(null);
  const [size, setSize] = useState<keyof typeof sizeLabels>('medium');
  const [inset, setInset] = useState<Inset>();
  const [fullscreen, setFullscreen] = useState(false);
  const [splitWidth, setSplitWidth] = useState<number>();
  const [bounds, setBounds] = useState({width: 0, height: 0});

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setBounds({width: element.clientWidth, height: element.clientHeight});
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const changed = () => setFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

  const ratio = frame === 'fit' ? 0 : Number(frame.split(':')[0]) / Number(frame.split(':')[1]);
  const canvasWidth = ratio ? Math.min(bounds.width, bounds.height * ratio) : bounds.width;
  const canvasHeight = ratio ? canvasWidth / ratio : bounds.height;
  const combined = mode === 'combined';
  const sidebar = mapLayout === 'sidebar';
  const split = combined && mapLayout === 'split';
  const mapInset = combined && !mapMain && (sidebar ? detachedMap : !split);
  const panoInset = combined && !split && !sidebar && mapMain;
  const minimumY = mapMain ? 46 : insetEdge;
  const boundInset = (rect: Inset) => constrain(rect, canvasWidth, canvasHeight, minimumY);
  const requestedInset = inset ?? (openingLayout?.inset
    ? positionInset(openingLayout.inset, canvasWidth, canvasHeight, minimumY)
    : {x: Infinity, y: insetEdge, width: 300, height: 220});
  const shownInset = boundInset(requestedInset);
  const shownSplitWidth = splitWidth ?? openingLayout?.splitWidth ?? defaultSplitWidth;
  const style = {left: shownInset.x, top: shownInset.y, width: shownInset.width, height: shownInset.height};
  function drag(e: PointerEvent<HTMLButtonElement>, resize: boolean) {
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = {x: e.clientX, y: e.clientY, rect: shownInset, resize};
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current;
    if (!active || !canvas.current) return;
    const dx = e.clientX - active.x;
    const dy = e.clientY - active.y;
    const {rect} = active;
    setInset(boundInset(active.resize ? {...rect, width: rect.width + dx, height: rect.height + dy} : {...rect, x: rect.x + dx, y: rect.y + dy}));
  }
  function handles(label: string) {
    return <>
      <button className="inset-handle" type="button" aria-label={`Move ${label} inset with arrow keys`} onPointerDown={e => drag(e, false)} onPointerMove={move} onLostPointerCapture={() => {gesture.current = null;}} onKeyDown={e => moveByKey(e, false)}>{label}</button>
      <button className="inset-resize" type="button" aria-label={`Resize ${label} inset with arrow keys`} title="Resize inset" onPointerDown={e => drag(e, true)} onPointerMove={move} onLostPointerCapture={() => {gesture.current = null;}} onKeyDown={e => moveByKey(e, true)}><Expand size={14} aria-hidden /></button>
    </>;
  }
  function moveByKey(e: React.KeyboardEvent, resize: boolean) {
    if (!canvas.current || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const x = e.key === 'ArrowLeft' ? -12 : e.key === 'ArrowRight' ? 12 : 0;
    const y = e.key === 'ArrowUp' ? -12 : e.key === 'ArrowDown' ? 12 : 0;
    setInset(boundInset(resize ? {...shownInset, width: shownInset.width + x, height: shownInset.height + y} : {...shownInset, x: shownInset.x + x, y: shownInset.y + y}));
  }
  function resizeSplit(width: number) {
    setSplitWidth(Math.min(70, Math.max(25, Math.round(width))));
  }
  return <div className="stage" ref={stage}>
    <div className={`stage-canvas ${split ? 'stage-split' : ''}`} ref={canvas} style={{
      width: canvasWidth, height: canvasHeight,
      gridTemplateColumns: split ? `minmax(0, ${shownSplitWidth}fr) 10px minmax(0, ${100 - shownSplitWidth}fr)` : undefined,
    }}>
      <div className={`stage-pane ${mapInset ? 'stage-inset' : ''}`} hidden={mode !== 'map' && !(combined && (!sidebar || mapMain || mapInset))} style={mapInset ? style : undefined}>
        {mapInset && handles('Map')}{map}
      </div>
      <div className={`stage-pane ${panoInset ? 'stage-inset' : ''}`} hidden={mode !== 'panorama' && !(combined && (!sidebar || !mapMain))} style={panoInset ? style : undefined}>
        {panoInset && handles('360°')}{panorama}
      </div>
      {split && <div className="stage-divider" role="separator" aria-label="Resize map and panorama" aria-orientation="vertical"
        aria-valuemin={25} aria-valuemax={70} aria-valuenow={shownSplitWidth} aria-valuetext={`${shownSplitWidth}% map width`} tabIndex={0}
        onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId) || !canvas.current) return;
          const box = canvas.current.getBoundingClientRect();
          resizeSplit((event.clientX - box.left - 5) / Math.max(1, box.width - 10) * 100);
        }}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            resizeSplit(shownSplitWidth + (event.key === 'ArrowLeft' ? -3 : 3));
          } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            resizeSplit(event.key === 'Home' ? 25 : 70);
          }
        }} />}
      {mode === 'flat' && <div className="stage-pane">{flat}</div>}
    </div>
    {children}
    <div className="stage-dock" aria-label="Canvas controls">
      <Options label="Framing" icon={Ratio} values={frameLabels} value={frame} change={setFrame} />
      {(mapInset || panoInset) && <Options label="Inset size" icon={Expand} values={sizeLabels} value={size} change={value => {
          const width = {small: 220, medium: 300, large: 420}[value];
          setSize(value);
          setInset({...requestedInset, width, height: width * .72});
        }} />}
      <DockMenu label="Settings" icon={Settings}>{() => <StageSettings
        mapAvailable={mapAvailable} mode={mode} setMode={setMode} mapLayout={mapLayout} setMapLayout={setMapLayout}
        showLabels={showLabels} setShowLabels={setShowLabels} pinNames={pinNames} allowSidebar={allowSidebar} extras={settingsExtras} />}</DockMenu>
      <IconButton label="Take snapshot" icon={Camera} onClick={snapshot} />
      <IconButton label="Reset view" icon={Focus} onClick={() => {
        setInset(undefined);
        setSize('medium');
        setSplitWidth(undefined);
        reset();
      }} />
      <IconButton label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} icon={fullscreen ? Shrink : Maximize} onClick={() => {
        const result = document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen();
        if (!result) onError('Fullscreen is unavailable in this browser.');
        else void result.catch(() => onError('Fullscreen is unavailable in this browser.'));
      }} />
      <Options label="View" icon={modeIcons[mode]} values={mapAvailable?modeLabels:{panorama:'360°',flat:'Flat'} as Record<DisplayMode,string>} value={mode} change={setMode} />
      {cycleMapLayout && <IconButton label="Swap map layout" icon={ArrowLeftRight} onClick={cycleMapLayout.change} disabled={cycleMapLayout.disabled} />}
      {swap && combined && !split && !sidebar && <IconButton label="Swap map and panorama" icon={ArrowLeftRight} onClick={swap} />}
    </div>
  </div>;
}

export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function snapshotStage(root: HTMLElement | null, title: string) {
  const stage = root?.querySelector('.stage-canvas');
  if (!(stage instanceof HTMLElement)) return Promise.reject(new Error('The canvas is unavailable.'));
  const box = stage.getBoundingClientRect();
  const scale = devicePixelRatio || 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.width * scale);
  canvas.height = Math.ceil(box.height * scale);
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('The snapshot canvas is unavailable.'));
  context.scale(scale, scale);
  context.fillStyle = '#111214';
  context.fillRect(0, 0, box.width, box.height);
  const panes = [...stage.querySelectorAll('.stage-pane:not([hidden])')].sort((a,b)=>Number(a.classList.contains('stage-inset'))-Number(b.classList.contains('stage-inset')));
  let painted = false;
  for (const pane of panes) {
    const image = pane.querySelector('img.flat-pano, .map-sheet img, .panorama-host canvas');
    if (!(image instanceof HTMLImageElement || image instanceof HTMLCanvasElement)) continue;
    const rect = image.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    if (image instanceof HTMLImageElement && (!image.complete || !image.naturalWidth)) continue;
    let {width, height} = rect;
    if (image instanceof HTMLImageElement && image.classList.contains('flat-pano')) {
      const fit = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      width = image.naturalWidth * fit;
      height = image.naturalHeight * fit;
    }
    const mapField = image.closest('.map-field');
    context.save();
    if (mapField) {
      const clip = mapField.getBoundingClientRect();
      context.beginPath();
      context.rect(clip.x - box.x, clip.y - box.y, clip.width, clip.height);
      context.clip();
    }
    context.drawImage(image, rect.x - box.x + (rect.width - width) / 2, rect.y - box.y + (rect.height - height) / 2, width, height);
    context.restore();
    snapshotMedia(pane,context,box);
    painted = true;
  }
  if (!painted) return Promise.reject(new Error('Open a map or panorama before taking a snapshot.'));
  if(stage.querySelector('[data-youtube="true"], [data-source="url"]')){const notice=document.createElement('div');notice.className='notice';notice.role='status';notice.textContent='External video surfaces are labeled in snapshots; their live frames are not captured.';root?.append(notice);setTimeout(()=>notice.remove(),8000);}
  return new Promise<void>((resolve, reject) => canvas.toBlob(blob => {
    if (!blob) {reject(new Error('The snapshot could not be created.')); return;}
    downloadFile(blob, `${title.replace(/[^a-z0-9_-]+/gi, '-') || 'tour'}-snapshot.png`);
    resolve();
  }, 'image/png'));
}
