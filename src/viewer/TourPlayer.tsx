import {arrivalView, clampView, savedOpeningView} from '../../shared/presentation';
import { Aperture, ChevronDown, ChevronLeft, ChevronRight, Compass, FolderOpen, Route, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { version } from '../../package.json';
import { DEFAULT_TOUR_MAP_LAYOUT, type DisplayMode, type MapLayout, type Project } from '../../shared/model';
import { FlatPane, MapPane, type AssetReader } from '../components/MapPane';
import { neutralView, PanoramaPane } from '../components/PanoramaPane';
import { snapshotStage, Stage, StageSettings } from '../components/controls';
import '../styles.css';

export function TourPlayer({project, readAsset, onOpenPackage, opening = false}: {
  project: Project; readAsset: AssetReader; onOpenPackage?: () => void; opening?: boolean;
}) {
  const query = new URLSearchParams(location.search);
  const linkedScene = project.scenes.find(item => item.id === query.get('scene'));
  const initialScene = linkedScene ?? project.scenes.find(item => item.id === project.presentation.startSceneId) ?? project.scenes[0];
  const openingView = project.presentation.openingView;
  const savedOpening = linkedScene ? undefined : savedOpeningView(project, initialScene);
  const openingFloor = project.levels.find(item => item.id === savedOpening?.levelId);
  const startsWithMap = Boolean(openingFloor?.mapAssetId) ||
    project.levels.some(item => item.id === initialScene?.levelId && item.mapAssetId);
  const opensFlat = !!openingView && project.presentation.mode === 'flat';
  const openingMapMain = openingView?.mapMain ?? (project.presentation.mapLayout === 'sidebar');
  const [sceneId, setSceneId] = useState(initialScene?.id);
  const [levelId, setLevelId] = useState(openingFloor?.id ?? initialScene?.levelId ?? project.levels[0]?.id);
  const [mode, setMode] = useState<DisplayMode>(opensFlat || startsWithMap ? project.presentation.mode : 'panorama');
  const [frame, setFrame] = useState(project.presentation.frame);
  const [mapMain, setMapMain] = useState(openingMapMain);
  const openingLayout = project.presentation.mapLayout ?? DEFAULT_TOUR_MAP_LAYOUT;
  const [mapLayout, setMapLayout] = useState<MapLayout>(openingLayout);
  const [detachedMap, setDetachedMap] = useState(openingView?.detachedMap ?? false);
  const [showLabels, setShowLabels] = useState(project.presentation.showLabels ?? true);
  const [showPinLabels, setShowPinLabels] = useState(openingView?.showPinLabels ?? false);
  const [showCompass, setShowCompass] = useState(project.presentation.showCompass ?? false);
  const [entryView, setEntryView] = useState(() => {
    const defaultView = initialScene?.defaultView ?? neutralView;
    const useLinkedCamera = Boolean(linkedScene) || (!openingView && query.has('scene'));
    if (!useLinkedCamera) return savedOpening ? clampView(savedOpening.camera, initialScene) : defaultView;
    const requestedView = {...defaultView};
    for (const key of ['yaw', 'pitch', 'zoom'] as const) {
      const raw = query.get(key);
      if (raw !== null && Number.isFinite(Number(raw))) requestedView[key] = Number(raw);
    }
    return clampView({...requestedView, yaw: Math.atan2(Math.sin(requestedView.yaw), Math.cos(requestedView.yaw))}, initialScene);
  });
  const [view, setView] = useState(entryView);
  const [contentPaused,setContentPaused]=useState(false);
  const [stopVisit,setStopVisit]=useState(0);
  const [resetToken, setResetToken] = useState(0);
  const [guided, setGuided] = useState(false);
  const [playing,setPlaying] = useState(false);
  const [ready,setReady] = useState(false);
  const [pageVisible,setPageVisible] = useState(!document.hidden);
  const [lastStop, setLastStop] = useState(0);
  const [notice, setNotice] = useState('');
  const root = useRef<HTMLElement>(null);
  const mapToggle = useRef<HTMLButtonElement>(null);
  const scene = project.scenes.find(item => item.id === sceneId);
  const level = project.levels.find(item => item.id === levelId);
  const route = project.route.sceneIds;
  const index = sceneId ? route.indexOf(sceneId) : -1;
  const mapAvailable = !!level?.mapAssetId || !!project.levels.find(l=>l.id===scene?.levelId)?.mapAssetId;
  const firstMappedLevel = project.levels.find(item => item.mapAssetId);
  const sidebar = mapLayout === 'sidebar'&&project.levels.length>0;
  const mainIsMap = mode === 'map' || (mode === 'combined' && mapMain);
  const sidebarScene = sidebar && mode === 'combined' && !mapMain;
  const sidebarMap = sidebarScene && !detachedMap;
  const panoramaVisible = mode === 'panorama' || (mode === 'combined' && (!sidebar || !mapMain));
  const pinNames = openingView ? {shown: showPinLabels, change: setShowPinLabels} : undefined;
  const counts = new Map<string, number>();
  if (sidebar) {
    for (const item of project.scenes) {
      if (item.levelId) counts.set(item.levelId, (counts.get(item.levelId) ?? 0) + 1);
    }
  }

  function navigate(id: string, showPanorama = false, automatic = false, linkId?:string) {
    if (!automatic) {setPlaying(false);setContentPaused(true);}
    if (id !== sceneId) setReady(false);
    const destination = project.scenes.find(item => item.id === id);
    if (!destination) return;
    const next=arrivalView(project,scene,destination,view,linkId,automatic);setEntryView(next);setView(next);setStopVisit(n=>n+1);if(id===sceneId)setResetToken(n=>n+1);
    setSceneId(id);
    if (destination.levelId) setLevelId(destination.levelId);
    if (!project.levels.some(l=>l.id===destination.levelId && l.mapAssetId)) setMode('panorama');
    if (showPanorama && mode === 'map' && project.levels.some(l=>l.id===destination.levelId && l.mapAssetId)) setMode('combined');
    if (sidebar && showPanorama) setMapMain(false);
    const stop = route.indexOf(id);
    if (stop >= 0) setLastStop(stop);
  }
  useEffect(() => {const changed=()=>setPageVisible(!document.hidden);document.addEventListener('visibilitychange',changed);return()=>document.removeEventListener('visibilitychange',changed);},[]);
  useEffect(() => {
    if (!playing || !guided || !ready || !pageVisible || index < 0) return;
    const timer=window.setTimeout(()=>{
      if (index < route.length-1) navigate(route[index+1],true,true);
      else if(project.route.loop) navigate(route[0],true,true);
      else setPlaying(false);
    },(project.route.stopSeconds?.[sceneId!] ?? project.route.dwellSeconds ?? 10)*1000);
    return()=>clearTimeout(timer);
  },[playing,guided,ready,pageVisible,index,sceneId,stopVisit,project.route]);
  function changeMode(next: DisplayMode) {
    if (sidebar) setMapMain(next === 'map');
    setMode(!mapAvailable&&(next==='map'||next==='combined')?'panorama':next);
  }

  function changeLayout(next: MapLayout) {
    if (next === 'sidebar' || sidebar) setMapMain(next === 'sidebar');
    setMapLayout(next);
  }

  function cycleMapLayout() {
    if (!firstMappedLevel) return;
    const next = mapLayout === 'inset' ? 'split' : mapLayout === 'split' ? 'sidebar' : 'inset';
    if (!level?.mapAssetId) setLevelId(project.levels.find(item => item.id === scene?.levelId && item.mapAssetId)?.id ?? firstMappedLevel.id);
    setMode('combined');
    // Keep the scene in view while cycling. The sidebar's Map tab still opens the full map.
    setMapMain(false);
    setMapLayout(next);
  }

  function resetView() {
    const saved = scene?.id === savedOpening?.sceneId ? savedOpening : undefined;
    const resetFloor = saved ? openingFloor : undefined;
    setResetToken(count => count + 1);
    setMapMain(openingMapMain);
    setFrame(project.presentation.frame);
    setMode(opensFlat || mapAvailable || resetFloor?.mapAssetId ? project.presentation.mode : 'panorama');
    setEntryView(saved ? clampView(saved.camera, scene) : scene?.defaultView ?? neutralView);
    setPlaying(false);
    setMapLayout(openingLayout);
    setDetachedMap(openingView?.detachedMap ?? false);
    if (openingView) {
      setShowLabels(project.presentation.showLabels ?? true);
      setShowPinLabels(openingView.showPinLabels);
    }
    const floor = resetFloor?.id ?? scene?.levelId;
    if (floor) setLevelId(floor);
  }

  const viewerSettings = <>
    {sidebarScene && <button type="button" className="button" onClick={() => setDetachedMap(value => !value)}>
      {detachedMap ? 'Reattach map' : 'Detach map'}
    </button>}
    {(scene || mapAvailable) && <label className="check-row"><input type="checkbox" checked={showCompass}
      onChange={event => setShowCompass(event.target.checked)} /> Show compass</label>}
  </>;

  const map = <MapPane project={project} visible={mode === 'map' || mode === 'combined'} readAsset={readAsset}
    level={level} scene={scene} yaw={view.yaw} setLevel={setLevelId} navigate={id => {
      if (sidebar && mainIsMap) mapToggle.current?.focus();
      navigate(id, true);
    }} showPinLabels={pinNames?.shown ?? showLabels} showLevelPicker={!sidebar} showCompass={showCompass} resetToken={resetToken} />;

  return <main className="tour-player" ref={root}>
    <header className="topbar tour-topbar">
      <div className="brand"><Aperture size={19} aria-hidden /><span>{project.presentation.brandName || '360 Studio Viewer'}</span></div>
      {!sidebar && <div className="topbar-context"><strong>{project.name}</strong>{project.clientName && <span>{project.clientName}</span>}</div>}
      <div className="topbar-end">
        {onOpenPackage && <button type="button" className="button" disabled={opening} onClick={onOpenPackage}><FolderOpen size={16} aria-hidden /> Open package</button>}
      </div>
    </header>
    <div className={`tour-workspace ${sidebar ? 'has-level-sidebar' : ''}`}>
      {sidebar && <aside className="tour-sidebar" aria-label="Tour information and levels">
        <div className="tour-project-details">
          <h1>{project.name}</h1>
          {project.clientName && <p>{project.clientName}</p>}
        </div>
        <details className="tour-sidebar-section" open>
          <summary>Levels <span className="tour-section-count">{project.levels.length}</span><ChevronDown size={15} aria-hidden /></summary>
          <ul className="tour-level-list">
            {project.levels.map(item => {
              const count = counts.get(item.id) ?? 0;
              return <li key={item.id}>
                <button type="button" aria-pressed={item.id === level?.id} onClick={() => setLevelId(item.id)}>
                  <span className="tour-level-color" style={{backgroundColor: item.color}} aria-hidden />
                  <span className="tour-level-name">{item.name}</span>
                  <span className="tour-level-count">{count}<span className="sr-only"> {count === 1 ? 'scene' : 'scenes'}</span></span>
                </button>
              </li>;
            })}
          </ul>
        </details>
        {sidebarMap && <section className="tour-mini-map" aria-label="Level map">{map}</section>}
        <details className="tour-sidebar-section">
          <summary>Settings <ChevronDown size={15} aria-hidden /></summary>
          <StageSettings mapAvailable={mapAvailable} mode={mode} setMode={changeMode} mapLayout={mapLayout} setMapLayout={next => {
            changeLayout(next);
            if (next !== 'sidebar') root.current?.querySelector<HTMLElement>('.stage-dock summary[aria-label="Settings"]')?.focus();
          }}
            showLabels={showLabels} setShowLabels={setShowLabels} pinNames={pinNames} allowSidebar extras={viewerSettings} />
        </details>
      </aside>}
      <div className="tour-main">
        {sidebar && mapAvailable && <div className="tour-view-bar" role="group" aria-label="Main view">
          <button type="button" className="button" ref={mapToggle} aria-pressed={mainIsMap}
            onClick={() => {setMapMain(true); setMode('combined');}}>Map</button>
          <button type="button" className="button" aria-pressed={!mainIsMap} disabled={!scene}
            onClick={() => {setMapMain(false); setMode('combined');}}>Scene</button>
        </div>}
        <Stage mapAvailable={mapAvailable} mode={mode} setMode={changeMode} frame={frame} setFrame={setFrame} mapMain={mapMain}
          cycleMapLayout={{change: cycleMapLayout, disabled: !firstMappedLevel}} detachedMap={detachedMap} settingsExtras={viewerSettings}
          mapLayout={mapLayout} setMapLayout={changeLayout} showLabels={showLabels} setShowLabels={setShowLabels} allowSidebar
          pinNames={pinNames} openingLayout={openingView}
          map={sidebarMap ? null : map}
          panorama={<PanoramaPane project={project} scene={scene} readAsset={readAsset} onView={next => setView(next)} onNavigate={navigate} entryView={entryView} onReadyChange={setReady} onInteraction={reason=>{setPlaying(false);if(reason==='content'||guided)setContentPaused(true);}} motionPaused={contentPaused||(guided && !playing)} resetToken={resetToken} visible={panoramaVisible} showHotspotLabels={showLabels} showCompass={showCompass} />}
          flat={<FlatPane scene={scene} readAsset={readAsset} showCompass={showCompass} />}
          snapshot={() => {
            void snapshotStage(root.current, project.name).catch(error => setNotice(error.message));
          }}
          onError={setNotice} reset={resetView}>
          {notice && <div className="notice" role="status"><div>{notice}</div><button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={15} aria-hidden /></button></div>}
        </Stage>
      </div>
    </div>
    <footer className="tour-footer">
      <label><span className="sr-only">Choose scene</span><select aria-label="Choose scene" value={sceneId??""} onChange={e=>navigate(e.target.value,true)}>{project.scenes.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      {contentPaused&&!guided&&<button className="button" type="button" onClick={()=>setContentPaused(false)}>Resume</button>}
      <div className="scene-caption"><Compass size={17} aria-hidden /><div><strong>{scene?.name ?? 'No panorama selected'}</strong>{scene?.levelId && <span>{project.levels.find(item => item.id === scene.levelId)?.name}</span>}</div></div>
      {mode === 'flat' && scene && project.links.some(item => item.fromSceneId === scene.id && item.behavior?.defaultAction !== false) && <label><span className="sr-only">Go to linked panorama</span><select value="" onChange={e => navigate(e.target.value)}>
        <option value="" disabled>Linked panoramas</option>
        {project.links.filter(item => item.fromSceneId === scene.id && item.behavior?.defaultAction !== false).map(item => <option key={item.id} value={item.toSceneId}>{item.label || project.scenes.find(destination => destination.id === item.toSceneId)?.name}</option>)}
      </select></label>}
      {route.length > 0 && <div className="route-controls">
        {!guided ? <button type="button" className="button primary" onClick={() => {setGuided(true); navigate(route[0], true, true); setContentPaused(false);setPlaying(true);}}><Route size={16} aria-hidden /> Start guided tour</button> : <>
          <button type="button" className="button" onClick={() => {setContentPaused(false);setPlaying(!playing);}}>{playing ? 'Pause' : 'Resume'}</button><button type="button" className="button" onClick={() => {navigate(route[0],true,true);setContentPaused(false);setPlaying(true);}}>Restart</button>
          <button type="button" className="button quiet" onClick={() => {setGuided(false);setPlaying(false);}}>Explore freely</button>
          {index < 0 ? <button type="button" className="button primary" onClick={() => navigate(route[lastStop], true)}>Return to guided tour</button> : <>
            <button type="button" className="button" disabled={index === 0} onClick={() => navigate(route[index - 1], true)}><ChevronLeft size={16} aria-hidden /> Previous</button>
            <span className="route-progress" aria-live="polite">{index + 1} / {route.length}</span>
            <button type="button" className="button primary" disabled={index === route.length - 1} onClick={() => navigate(route[index + 1], true)}>Next <ChevronRight size={16} aria-hidden /></button>
          </>}
        </>}
      </div>}
      <small className="app-version" title="Viewer version">v{version}</small>
    </footer>
  </main>;
}
