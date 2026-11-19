import { Link2, Navigation2, MapPin, Mountain } from 'lucide-react';
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Level, Project, Scene } from '../../shared/model';
import {projectionNorthPosition} from '../../shared/projections';
import { pinInk } from './pinInk';

export type AssetReader = (id: string) => Promise<Blob>;

const fitMap = {zoom: 1, x: 0, y: 0};
type MapView = typeof fitMap;

function clampMapView(view: MapView, field: HTMLElement, fit: HTMLElement): MapView {
  const maxX = Math.max(0, (fit.offsetWidth * view.zoom - field.clientWidth) / 2);
  const maxY = Math.max(0, (fit.offsetHeight * view.zoom - field.clientHeight) / 2);
  const x = Math.min(maxX, Math.max(-maxX, view.x));
  const y = Math.min(maxY, Math.max(-maxY, view.y));
  return x === view.x && y === view.y ? view : {...view, x, y};
}

export function useAssetUrl(readAsset: AssetReader, id?: string) {
  const [state, setState] = useState<{id?: string; url?: string; error?: string}>({});
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let url: string | undefined;
    void readAsset(id).then(blob => {
      if (cancelled) return;
      url = URL.createObjectURL(blob);
      setState({id, url});
    }).catch(() => {
      if (!cancelled) setState({id, error: 'The image could not be read.'});
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [readAsset, id]);
  return id && state.id === id ? state : {};
}

export function MapPane({project, readAsset, level, scene, yaw, setLevel, navigate, visible = true, showPinLabels = false, showLevelPicker = true, showCompass = project.presentation.showCompass, resetToken}: {
  project: Project; readAsset: AssetReader; level?: Level; scene?: Scene; yaw: number;
  setLevel: (id: string) => void; navigate: (id: string) => void;
  visible?: boolean; showPinLabels?: boolean; showLevelPicker?: boolean; showCompass?: boolean; resetToken?: number;
}) {
  const asset = useAssetUrl(readAsset, visible ? level?.mapAssetId : undefined);
  const [loadedRatio, setRatio] = useState(1);
  const field = useRef<HTMLDivElement>(null);
  const fit = useRef<HTMLDivElement>(null);
  const [mapView, setMapView] = useState(fitMap);
  const [panning, setPanning] = useState(false);
  const drag = useRef<{id: number; x: number; y: number; moved: boolean} | null>(null);
  const suppressClick = useRef(false);
  const metadata = level?.mapAssetId ? project.assets[level.mapAssetId] : undefined;
  const ratio = metadata?.width && metadata.height ? metadata.width / metadata.height : loadedRatio;
  const markers = project.scenes.filter(item => item.levelId === level?.id && item.position);
  const mapLinks = level?.mapLinks ?? [];
  const actualLevel = project.levels.find(item => item.id === scene?.levelId);

  useLayoutEffect(() => {
    setMapView(fitMap);
    setPanning(false);
    drag.current = null;
    suppressClick.current = false;
  }, [level?.id, level?.mapAssetId, resetToken, visible]);

  useEffect(() => {
    const viewport = field.current;
    const base = fit.current;
    if (!viewport || !base || !asset.url) return;
    function zoomMap(event: WheelEvent) {
      if (!event.deltaY || !viewport || !base) return;
      event.preventDefault();
      const box = viewport.getBoundingClientRect();
      const x = event.clientX - box.left - box.width / 2;
      const y = event.clientY - box.top - box.height / 2;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.height : 1);
      setMapView(previous => {
        const zoom = Math.min(8, Math.max(1, previous.zoom * Math.exp(-delta * .002)));
        if (zoom === previous.zoom) return previous;
        if (zoom === 1) return fitMap;
        const scale = zoom / previous.zoom;
        return clampMapView({zoom, x: x + (previous.x - x) * scale, y: y + (previous.y - y) * scale}, viewport, base);
      });
    }
    const observer = new ResizeObserver(() => {
      if (viewport.clientWidth && viewport.clientHeight) setMapView(view => clampMapView(view, viewport, base));
    });
    observer.observe(viewport);
    observer.observe(base);
    viewport.addEventListener('wheel', zoomMap, {passive: false});
    return () => {
      observer.disconnect();
      viewport.removeEventListener('wheel', zoomMap);
    };
  }, [asset.url]);

  function finishPan(pointerId: number) {
    if (drag.current?.id !== pointerId) return;
    drag.current = null;
    setPanning(false);
  }

  return <div className="map-pane">
    <div className="map-toolbar">
      {showLevelPicker
        ? <label><span className="sr-only">Map level</span><select value={level?.id ?? ''} onChange={e => setLevel(e.target.value)}>{project.levels.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        : <strong className="tour-map-level">{level?.name ?? 'Level map'}</strong>}
      {actualLevel && actualLevel.id !== level?.id && <button type="button" title={`Return to ${actualLevel.name}`} onClick={() => setLevel(actualLevel.id)}><MapPin size={14} aria-hidden /> Current level</button>}
      {asset.url && level?.showMapSimulationNotice !== false && <p className="map-simulation-notice">AI-simulated map · Illustrative only</p>}
    </div>
    <div className={`map-field ${mapView.zoom > 1 ? 'can-pan' : ''} ${panning ? 'is-panning' : ''}`} ref={field}
      onPointerDown={e => {
        suppressClick.current = false;
        if (e.button === 1 && asset.url) e.preventDefault(); // Disable middle-button autoscroll.
        if (drag.current || mapView.zoom === 1 || e.pointerType !== 'mouse' || ![0, 1].includes(e.button)) return;
        const target = e.target as Element;
        if (e.button === 0 && target.closest('button')) return; // Keep pin clicks.
        target.setPointerCapture(e.pointerId);
        drag.current = {id: e.pointerId, x: e.clientX, y: e.clientY, moved: false};
        setPanning(true);
      }}
      onPointerMove={e => {
        const active = drag.current;
        const base = fit.current;
        if (!active || active.id !== e.pointerId || !base) return;
        const dx = e.clientX - active.x;
        const dy = e.clientY - active.y;
        if (!active.moved && Math.hypot(dx, dy) < 4) return;
        active.moved = true;
        active.x = e.clientX;
        active.y = e.clientY;
        suppressClick.current = true;
        const viewport = e.currentTarget;
        setMapView(view => view.zoom === 1 ? view : clampMapView({...view, x: view.x + dx, y: view.y + dy}, viewport, base));
      }}
      onPointerUp={e => finishPan(e.pointerId)} onPointerCancel={e => finishPan(e.pointerId)}
      onLostPointerCapture={e => finishPan(e.pointerId)}
      onClickCapture={e => {
        if (e.detail > 0 && suppressClick.current) {
          e.stopPropagation();
          suppressClick.current = false;
        }
      }}>
      {asset.url ? <div className="map-fit" ref={fit} style={{width: `min(100cqw, ${ratio * 100}cqh)`, aspectRatio: ratio}}>
        <div className="map-sheet" style={{
          width: `${mapView.zoom * 100}%`, height: `${mapView.zoom * 100}%`,
          transform: `translate(calc(-50% + ${mapView.x}px), calc(-50% + ${mapView.y}px))`,
        }}>
          <img src={asset.url} alt={`${level?.name ?? 'Level'} map`} draggable={false} onLoad={e => {
            const img = e.currentTarget;
            if (img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight);
          }} />
          {showCompass && <div className="image-north map-north" role="img"
            aria-label={level?.northBearing === undefined ? 'Map north, assuming north is up' : 'Map north'}
            title={level?.northBearing === undefined ? 'Map north · Top of image assumed north' : 'Map north'}>
            <Navigation2 size={14} aria-hidden style={{transform: `rotate(${-(level?.northBearing ?? 0)}rad)`}} /><span>N</span>
          </div>}
          {markers.map(item => {
            const active = scene?.id === item.id;
            const color = level?.color;
            const {x, y} = item.position!;
            const style = {
              left: `${x * 100}%`, top: `${y * 100}%`,
              ...(color ? {'--pin-color': color, '--pin-ink': pinInk(color)} : {}),
            } as CSSProperties;
            return <button type="button" key={item.id} className={`map-marker ${active ? 'is-active' : ''}`}
              style={style} aria-label={item.name} title={item.name} aria-current={active ? 'location' : undefined}
              onClick={() => navigate(item.id)}>
              {active && (item.heading !== undefined || (item.northHeading !== undefined && level?.northBearing !== undefined)) ? <Navigation2 size={19} aria-hidden style={{transform: `rotate(${(item.northHeading !== undefined && level?.northBearing !== undefined ? item.northHeading - level.northBearing : item.heading ?? 0) + yaw}rad)`}} /> : <MapPin size={17} aria-hidden />}
              {showPinLabels && <span className="map-marker-label" aria-hidden
                data-align={x < .25 ? 'left' : x > .75 ? 'right' : undefined} data-above={y > .88 || undefined}>{item.name}</span>}
            </button>;
          })}
          {mapLinks.map(link => {
            const destination = project.scenes.find(item => item.id === link.toSceneId);
            if (!destination) return null;
            const destinationLevel = project.levels.find(item => item.id === destination.levelId);
            const label = link.label?.trim() || `Go to ${destination.name || 'panorama'}`;
            const name = destinationLevel?.name ? `${label} · ${destinationLevel.name}` : label;
            const {x, y} = link.position;
            return <button type="button" key={link.id} className="map-marker map-link-marker"
              style={{left: `${x * 100}%`, top: `${y * 100}%`}} aria-label={name}
              title={name} onClick={() => navigate(destination.id)}>
              <Link2 size={17} aria-hidden />
              {showPinLabels && <span className="map-marker-label" aria-hidden
                data-align={x < .25 ? 'left' : x > .75 ? 'right' : undefined} data-above={y > .88 || undefined}>{name}</span>}
            </button>;
          })}
        </div>
      </div> : <div className="empty-pane"><Mountain size={24} aria-hidden /><strong>{asset.error ?? (level?.mapAssetId ? 'Loading map…' : 'No map on this level')}</strong></div>}
    </div>
  </div>;
}

export function FlatPane({scene, readAsset, showCompass}: {scene?: Scene; readAsset: AssetReader; showCompass?: boolean}) {
  const {url, error} = useAssetUrl(readAsset, scene?.previewAssetId ?? scene?.assetId);
  if (!url || !scene) return <div className="empty-pane"><Mountain size={24} aria-hidden /><strong>{error ?? (scene ? 'Loading panorama…' : 'Select a panorama')}</strong></div>;
  const ratio = scene.width / scene.height;
  const north = scene.northHeading === undefined ? undefined : projectionNorthPosition(scene.projection,scene.width,scene.height,scene.northHeading);
  return <div className="flat-field">
    <div className="flat-sheet" style={{width: `min(100cqw, ${ratio * 100}cqh)`, aspectRatio: ratio}}>
      <img className="flat-pano" src={url} alt={scene.name} />
      {scene.projection?.type==='cubemap'&&<div className="projection-front-caption">Cubemap front face · Use 360° view for all six faces</div>}
      {showCompass && (north === undefined
        ? <div className="image-north map-north" role="img" aria-label={scene.northHeading===undefined?'Compass uncalibrated':'North outside this image'}>{scene.northHeading===undefined?'North not set':'North outside this image'}</div>
        : <div className="image-north flat-north" role="img" aria-label="North on panorama" title="North on panorama"
          style={{left: `clamp(14px, ${north*100}%, 100% - 14px)`}}>N</div>)}
    </div>
  </div>;
}
