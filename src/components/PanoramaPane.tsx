import {clampView,normalizedYaw} from '../../shared/presentation';
import {InfoPopup} from '../viewer/InfoPopup';
import {SurfaceVideo} from '../viewer/SurfaceVideo';
import {claimMedia} from '../viewer/MediaPlayer';
import {useMotion} from '../viewer/useMotion';
import {effectiveTripodCover} from '../../shared/model';
import {tripodCorners} from '../viewer/tripod';
import { Viewer } from '@photo-sphere-viewer/core';
import { projectionFamily } from '../../shared/projections';
import { projectionPanoramaSource, projectionViewerAdapter } from '../viewer/projectionSources';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import { Aperture, Compass, Navigation2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Project, Scene, Viewpoint } from '../../shared/model';
import type { AssetReader } from './MapPane';
import { pinInk } from './pinInk';

export const neutralView: Viewpoint = {yaw: 0, pitch: 0, zoom: 50};
const assetScheme = 'studio-tour-asset:';
const assetPath = (id: string) => assetScheme + id;

function applyView(viewer: Viewer, view: Viewpoint) {
  viewer.zoom(view.zoom);
  viewer.rotate(view);
}

export function PanoramaPane({scene, project, readAsset, onNavigate, onView, entryView, onReadyChange, showHotspotLabels, showCompass = project.presentation.showCompass, resetToken, visible, onInteraction, motionPaused}: {
  scene?: Scene; project: Project; readAsset: AssetReader; onNavigate: (id: string, showPanorama?: boolean, automatic?: boolean, linkId?: string) => void;
  onView: (view: Viewpoint, sceneId: string) => void; entryView?: Viewpoint; resetToken: number; visible: boolean;
  onInteraction?: (reason?: 'content') => void; motionPaused?: boolean;
  onReadyChange?: (ready: boolean) => void; showHotspotLabels?: boolean; showCompass?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const current = useRef({scene, project, readAsset, onNavigate, onView, entryView, visible});
  current.current = {scene, project, readAsset, onNavigate, onView, entryView, visible};
  const handledReset = useRef(resetToken);
  const [compassYaw, setCompassYaw] = useState(0);
  const [coverImage, setCoverImage] = useState<string>();
  const cover = effectiveTripodCover(project, scene);
  const [infoId,setInfoId]=useState<string>();
  const [error, setError] = useState('');
  const [loadedScene, setLoadedScene] = useState('');
  const loadedMedia = useRef<{viewer: Viewer; id: string; assetId: string; previewId?: string; tiles: Scene['tiles']; ready: boolean; resetOnLoad: boolean} | undefined>(undefined);
  const family = projectionFamily(scene?.projection);
  const shouldMount = Boolean(scene) && (visible || viewer.current !== null);

  function sceneForMedia(media: NonNullable<typeof loadedMedia.current>) {
    const selected = current.current.scene;
    return selected?.id === media.id && selected.assetId === media.assetId
      && selected.previewAssetId === media.previewId && selected.tiles === media.tiles ? selected : undefined;
  }

  useEffect(() => {
    if (!host.current || !shouldMount) return;
    const container = host.current;
    let instance: Viewer;
    try {
      instance = new Viewer({
        container,
        adapter: projectionViewerAdapter(current.current.scene?.projection),
        plugins: [MarkersPlugin],
        navbar: false,
        keyboard: false,
        rendererParameters: {preserveDrawingBuffer: true},
      });
    } catch {
      setError('360° rendering is unavailable. Use Flat view to see this panorama.');
      return;
    }
    viewer.current = instance;
    let disposed = false;
    const decoding = new Set<() => void>();
    function decode(blob: Blob) {
      return new Promise<HTMLImageElement>((resolve, reject) => {
        if (disposed) {reject(new DOMException('Panorama closed', 'AbortError')); return;}
        const url = URL.createObjectURL(blob);
        const image = new Image();
        const release = () => {
          decoding.delete(cancel);
          URL.revokeObjectURL(url);
          image.onload = null;
          image.onerror = null;
        };
        const cancel = () => {release(); image.removeAttribute('src'); reject(new DOMException('Panorama closed', 'AbortError'));};
        decoding.add(cancel);
        image.onload = () => {release(); resolve(image);};
        image.onerror = () => {release(); reject(new Error('Unable to decode panorama image.'));};
        image.src = url;
      });
    }
    const loader = instance.textureLoader;
    const originalImage = loader.loadImage.bind(loader);
    loader.blobToImage = decode;
    const originalFile = loader.loadFile.bind(loader);
    const load = (url: string, progress?: (percent: number) => void) =>
      current.current.readAsset(url.slice(assetScheme.length)).then(blob => {progress?.(100); return blob;});

    // The adapter schedules only visible tiles. Its string keys resolve through the same
    // reader for local projects, hosted tours and seekable offline packages.
    loader.loadFile = (url, progress, key) => url.startsWith(assetScheme) ? load(url, progress) : originalFile(url, progress, key);
    loader.loadImage = (url, progress, key) => url.startsWith(assetScheme)
      ? load(url, progress).then(decode)
      : originalImage(url, progress, key);

    function report() {
      const media = loadedMedia.current;
      // A panorama can still emit camera events while hidden or being replaced.
      if (!current.current.visible || !media?.ready || media.viewer !== instance || !sceneForMedia(media)) return;
      const raw={...instance.getPosition(),zoom:instance.getZoomLevel()};
      const limit=clampView(raw,current.current.scene);
      if(Math.abs(normalizedYaw(raw.yaw-limit.yaw))>1e-6||Math.abs(raw.pitch-limit.pitch)>1e-6||Math.abs(raw.zoom-limit.zoom)>1e-6){applyView(instance,limit);return;}
      const {yaw, pitch} = raw;
      setCompassYaw(yaw);
      current.current.onView({yaw, pitch, zoom: instance.getZoomLevel()}, media.id);
    }
    instance.addEventListener('position-updated', report);
    instance.addEventListener('zoom-updated', report);
    instance.getPlugin<MarkersPlugin>(MarkersPlugin)?.addEventListener('select-marker', event => {
      const link = current.current.project.links.find(item => item.id === event.marker.id && item.behavior?.defaultAction !== false);
      const info=current.current.project.infoSpots?.find(s=>s.id===event.marker.id&&s.behavior?.defaultAction!==false);if(info)setInfoId(info.id);
      if (link) current.current.onNavigate(link.toSceneId,true,false,link.id);
    });
    return () => {
      disposed = true;
      for (const cancel of decoding) cancel();
      viewer.current = null;
      loadedMedia.current = undefined;
      instance.destroy();
    };
  }, [shouldMount, family]);

  const mediaId = scene?.assetId;
  const sceneId = scene?.id;
  const previewId = scene?.previewAssetId;
  const tiles = scene?.tiles;
  useEffect(() => {
    const instance = viewer.current;
    const item = current.current.scene;
    if (!instance || !item || !visible) return;
    const previous = loadedMedia.current;
    if (previous?.viewer === instance && sceneForMedia(previous)) {
      const remembered = current.current.entryView;
      if (previous.ready && remembered) applyView(instance, remembered);
      return;
    }
    const expected = {viewer: instance, id: item.id, assetId: item.assetId, previewId: item.previewAssetId, tiles: item.tiles, ready: false, resetOnLoad: false};
    const startingView = clampView(current.current.entryView ?? item.defaultView,item);
    loadedMedia.current = expected;
    setError('');
    setLoadedScene('');
    setInfoId(undefined);
    void instance.setPanorama(projectionPanoramaSource(item, assetPath), {position: startingView, zoom: startingView.zoom, transition: false}).then(success => {
      if (loadedMedia.current !== expected || !success) return;
      const selected = sceneForMedia(expected);
      if (expected.resetOnLoad) {
        const resetView = selected ? current.current.entryView ?? selected.defaultView : item.defaultView;
        applyView(instance, resetView);
      }
      expected.ready = true;
      if (selected) current.current.onView({...instance.getPosition(), zoom: instance.getZoomLevel()}, item.id);
      setCompassYaw(instance.getPosition().yaw);
      setLoadedScene(item.id);
    }).catch(() => {
      if (loadedMedia.current === expected) {
        loadedMedia.current = undefined;
        setError('This panorama could not be loaded. Check the source media or use Flat view.');
      }
    });
  }, [shouldMount, family, sceneId, mediaId, previewId, tiles, visible]);

  const isReady = Boolean(sceneId && loadedScene === sceneId && loadedMedia.current?.assetId === mediaId);
  const motion = useMotion(viewer, scene?.rotation ?? project.presentation.rotation, isReady, visible, motionPaused === true || !!infoId);
  useEffect(()=>{if(infoId){motion.setPaused(true);onInteraction?.('content');claimMedia('info-popup');}},[infoId]);
  useEffect(() => {if (motionPaused === false) motion.setPaused(false);}, [motionPaused]);
  useEffect(() => {
    onReadyChange?.(isReady && visible);
    return () => onReadyChange?.(false);
  }, [isReady, visible, onReadyChange]);

  useEffect(() => {
    let cancelled = false;
    setCoverImage(undefined);
    if (!cover.assetId) return;
    void readAsset(cover.assetId).then(createImageBitmap).then(image => {
      try {
        if (cancelled) return;
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1024;
        const context = canvas.getContext('2d'); if (!context) return;
        context.beginPath(); context.arc(512,512,512,0,Math.PI*2); context.clip();
        if (cover.background !== 'transparent') {context.fillStyle = cover.background; context.fillRect(0,0,1024,1024);}
        const ratio = Math.min(1024/image.width,1024/image.height);
        context.drawImage(image,(1024-image.width*ratio)/2,(1024-image.height*ratio)/2,image.width*ratio,image.height*ratio);
        setCoverImage(canvas.toDataURL('image/png'));
      } finally {image.close();}
    }).catch(() => {if (!cancelled) setError('The tripod logo could not be loaded.');});
    return () => {cancelled = true;};
  }, [cover.assetId, cover.background, readAsset]);

  useEffect(() => {
    const markers = viewer.current?.getPlugin<MarkersPlugin>(MarkersPlugin);
    if (!markers) return;
    const outgoing = loadedScene === sceneId ? project.links.filter(item => item.fromSceneId === sceneId && item.behavior?.defaultAction !== false) : [];
    const definitions = outgoing.map(link => {
      const destination = project.scenes.find(item => item.id === link.toSceneId);
      const level = project.levels.find(item => item.id === destination?.levelId);
      const name = link.label || destination?.name || 'Linked panorama';
      const label = level && level.id !== scene?.levelId ? `${name} · ${level.name}` : name;
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'pano-hotspot';
      const color = level?.color;
      if (color) {
        element.style.setProperty('--pin-color', color);
        element.style.setProperty('--pin-ink', pinInk(color));
      }
      element.setAttribute('aria-label', label);
      element.title = label;
      const eye = document.createElement('span');
      eye.className = 'pano-hotspot-eye';
      eye.setAttribute('aria-hidden', 'true');
      element.append(eye);
      if (showHotspotLabels) {
        const caption = document.createElement('span');
        caption.className = 'pano-hotspot-label';
        caption.setAttribute('aria-hidden', 'true');
        caption.textContent = label;
        element.append(caption);
      }
      element.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        current.current.onNavigate(link.toSceneId,true,false,link.id);
      });
      return {id: link.id, position: {yaw: link.yaw, pitch: link.pitch}, element};
    });
    for(const info of project.infoSpots?.filter(s=>s.sceneId===sceneId&&s.behavior?.defaultAction!==false&&!(s.content.type==='video'&&s.content.display==='surface'))??[]){const element=document.createElement('button');element.type='button';element.className='pano-info';element.setAttribute('aria-label',info.title);element.textContent=({info:'i',image:'▧',video:'▶',audio:'♫',link:'↗'} as const)[info.icon];element.title=info.title;element.addEventListener('click',()=>setInfoId(info.id));definitions.push({id:info.id,position:{yaw:info.yaw,pitch:info.pitch},element});}
    const desired=new Set(definitions.map(d=>d.id));desired.add('__tripod_cover');
    for(const marker of markers.getMarkers())if(!desired.has(marker.id))markers.removeMarker(marker.id);
    for(const def of definitions){const old=markers.getMarkers().find(m=>m.id===def.id);if(old)markers.updateMarker(def);else markers.addMarker(def);}
    if(markers.getMarkers().some(m=>m.id==='__tripod_cover'))markers.removeMarker('__tripod_cover');
    if (coverImage && cover.enabled && loadedScene === sceneId) markers.addMarker({id: '__tripod_cover', imageLayer: coverImage, position: tripodCorners(cover), hideList: true});
  }, [coverImage, cover.enabled, cover.size, cover.yaw, cover.pitch, cover.rotation, loadedScene, project.infoSpots, project.kind, project.links, project.scenes, project.levels, sceneId, scene?.levelId, showHotspotLabels]);

  useEffect(() => {
    const instance = viewer.current;
    if (!instance || !visible) return;
    const frame = requestAnimationFrame(() => instance.autoSize());
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  useEffect(() => {
    if (handledReset.current === resetToken) return;
    handledReset.current = resetToken;
    const instance = viewer.current;
    const media = loadedMedia.current;
    if (!instance || !media) return;
    const selected = sceneForMedia(media);
    if (!selected) return;
    if (!media.ready) {
      media.resetOnLoad = true;
      return;
    }
    applyView(instance, current.current.entryView??selected.defaultView);
    if (!current.current.visible) current.current.onView({...instance.getPosition(), zoom: instance.getZoomLevel()}, media.id);
  }, [resetToken]);

  const bearing = scene?.northHeading === undefined ? undefined : scene.northHeading + compassYaw;
  const degrees = bearing === undefined ? undefined : ((Math.round(bearing * 180 / Math.PI) % 360) + 360) % 360;
  return <div className="panorama-pane" onPointerDown={() => {motion.interact();onInteraction?.();}} onWheel={() => {motion.interact();onInteraction?.();}}>
    <div className="panorama-host" ref={host} aria-label="Interactive panorama" tabIndex={scene && visible ? 0 : -1} onKeyDown={e => {
      const instance = viewer.current;
      if (!instance || e.target !== e.currentTarget) return;
      const pos = instance.getPosition();
      const step = .12;
      if (e.key === 'ArrowLeft') instance.rotate({...pos, yaw: pos.yaw - step});
      else if (e.key === 'ArrowRight') instance.rotate({...pos, yaw: pos.yaw + step});
      else if (e.key === 'ArrowUp') instance.rotate({...pos, pitch: Math.min(Math.PI / 2, pos.pitch + step)});
      else if (e.key === 'ArrowDown') instance.rotate({...pos, pitch: Math.max(-Math.PI / 2, pos.pitch - step)});
      else if (e.key === '+' || e.key === '=') instance.zoom(Math.min(100, instance.getZoomLevel() + 5));
      else if (e.key === '-') instance.zoom(Math.max(0, instance.getZoomLevel() - 5));
      else return;
      motion.interact();onInteraction?.();e.preventDefault();
    }} />
    {isReady&&visible&&viewer.current&&(project.infoSpots??[]).filter(s=>s.sceneId===sceneId&&s.behavior?.defaultAction!==false&&s.content.type==='video'&&s.content.display==='surface').map(spot=><SurfaceVideo key={spot.id} spot={spot} viewer={viewer.current!} project={project} readAsset={readAsset} onInteract={()=>{motion.setPaused(true);onInteraction?.('content');}} onOpen={()=>setInfoId(spot.id)} visible={visible} suspended={infoId===spot.id}/>)}
    {infoId&&project.infoSpots?.find(s=>s.id===infoId)&&<InfoPopup key={infoId} spot={project.infoSpots.find(s=>s.id===infoId)!} project={project} readAsset={readAsset} onClose={()=>setInfoId(undefined)} onInteract={()=>{motion.setPaused(true);onInteraction?.('content');}}/>}
    {project.kind === 'tour' && (scene?.rotation??project.presentation.rotation)?.enabled && <button type="button" className="button pano-motion" onPointerDown={e => e.stopPropagation()} onClick={() => motion.setPaused(!motion.paused)}>{motion.paused ? 'Resume rotation' : 'Pause rotation'}</button>}
    {showCompass && scene && visible && <div className="pano-compass" role="img" aria-label={degrees === undefined ? 'Compass uncalibrated' : isReady ? `Facing ${degrees} degrees` : 'Compass loading'}>
      {bearing === undefined || !isReady
        ? <><Compass size={18} aria-hidden /><span>{bearing === undefined ? 'North not set' : 'Loading heading'}</span></>
        : <><Navigation2 size={18} aria-hidden style={{transform: `rotate(${-bearing}rad)`}} /><span>{degrees}°</span></>}
    </div>}
    {(!scene || error) && <div className="empty-pane panorama-empty"><Aperture size={26} aria-hidden /><strong>{error || 'Select a panorama'}</strong></div>}
  </div>;
}
