import { useEffect, useRef, useState } from 'react';
import type { InfoContent, Project } from '../../shared/model';
import { canPlayMedia, playbackSessionKey } from './mediaPlaybackState';
import type { AssetReader } from '../components/MapPane';

export type MediaReader = AssetReader;

export function useMediaUrl(id: string | undefined, readAsset: MediaReader) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    setUrl('');
    setError('');
    if (!id) return;
    let disposed = false;
    let local = '';
    void readAsset(id).then(blob => {
      if (disposed) return;
      local = URL.createObjectURL(blob);
      setUrl(local);
    }).catch(() => {
      if (!disposed) setError('This media could not be loaded.');
    });
    return () => {
      disposed = true;
      if (local) URL.revokeObjectURL(local);
    };
  }, [id, readAsset]);
  return {url, error};
}

type PlaybackSession = {time: number; muted: boolean; volume: number; playing: boolean; roomExited?: boolean};
const playbackSessions = new WeakMap<Project, Map<string, PlaybackSession>>();
export const claimMedia = (id: string) => window.dispatchEvent(new CustomEvent('studio-viewer-media-active', {detail: id}));

export function MediaPlayer({content, project, readAsset, onInteract, active = true, playerId, suspended = false}: {
  content: Extract<InfoContent, {type: 'audio' | 'video'}>; project: Project; readAsset: MediaReader;
  onInteract: () => void; active?: boolean; playerId: string; suspended?: boolean;
}) {
  if (content.type === 'video' && content.source.kind === 'youtube') {
    return <div className="content-player">
      <a className="media-poster" onClick={onInteract} href={`https://www.youtube.com/watch?v=${content.source.videoId}`}
        target="_blank" rel="noopener noreferrer">Watch on YouTube</a>
    </div>;
  }
  return <LocalMedia content={content} project={project} readAsset={readAsset} onInteract={onInteract}
    active={active} playerId={playerId} suspended={suspended} />;
}

function LocalMedia({content, project, readAsset, onInteract, active, playerId, suspended}: {
  content: Extract<InfoContent, {type: 'audio' | 'video'}>; project: Project; readAsset: MediaReader;
  onInteract: () => void; active: boolean; playerId: string; suspended: boolean;
}) {
  const upload = content.type === 'audio' ? content.assetId : content.source.kind === 'upload' ? content.source.assetId : undefined;
  const remote = content.type === 'video' && content.source.kind === 'url' ? content.source.url : undefined;
  const [allowed, setAllowed] = useState(false);
  const loaded = useMediaUrl(upload, readAsset);
  const url = remote ? allowed ? remote : '' : loaded.url;
  const media = useRef<HTMLMediaElement>(null);
  const policy = content.type === 'video' ? content.offscreenBehavior ?? 'pause' : 'pause';
  const returnPolicy = content.type === 'video' ? content.returnBehavior ?? 'restart' : 'resume';
  const auto = content.type === 'video' && content.autoplay;
  const sessionKey = playbackSessionKey(project, playerId, content);
  const session = useRef<PlaybackSession | undefined>(undefined);
  if (!session.current) {
    let projectSessions = playbackSessions.get(project);
    if (!projectSessions) {
      projectSessions = new Map();
      playbackSessions.set(project, projectSessions);
    }
    const previous = projectSessions.get(sessionKey);
    if (previous?.roomExited && playerId.startsWith('surface-')) {
      if (returnPolicy === 'restart') previous.time = 0;
      previous.roomExited = false;
    }
    session.current = previous ?? {
      time: 0, muted: content.type === 'video' && (content.muted ?? true),
      volume: content.type === 'video' ? content.volume ?? 1 : 1, playing: false,
    };
    projectSessions.set(sessionKey, session.current);
  }
  const state = session.current;
  const [pageHidden, setPageHidden] = useState(document.hidden);
  const [failed, setFailed] = useState(false);
  const effectiveActive = canPlayMedia({active, offscreenBehavior: policy, suspended, hidden: pageHidden});
  const attempted = useRef(false);
  const pausedByViewer = useRef(false);
  const resume = useRef(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const hide = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', hide);
    const stop = (event: Event) => {
      if ((event as CustomEvent).detail === playerId || state.muted || state.volume === 0) return;
      resume.current = false;
      state.playing = false;
      media.current?.pause();
    };
    window.addEventListener('studio-viewer-media-active', stop);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('studio-viewer-media-active', stop);
      pausedByViewer.current = true;
      if (media.current) state.time = media.current.currentTime;
      state.roomExited = playerId.startsWith('surface-');
      media.current?.pause();
    };
  }, [playerId, state]);

  useEffect(() => {
    const element = media.current;
    if (!element || !url) return;
    // Set the intended volume before any autoplay attempt.
    element.muted = state.muted;
    element.volume = state.volume;
    if (!effectiveActive) {
      if (!pausedByViewer.current) resume.current = !element.paused;
      pausedByViewer.current = true;
      element.pause();
      return;
    }
    const shouldResume = pausedByViewer.current && resume.current;
    pausedByViewer.current = false;
    if (shouldResume && returnPolicy === 'restart') element.currentTime = 0;
    if (shouldResume || (!attempted.current && (auto || state.playing || allowed))) {
      attempted.current = true;
      void element.play().catch(() => setBlocked(true));
    }
  }, [allowed, auto, effectiveActive, returnPolicy, state, url]);

  function restore() {
    const element = media.current;
    if (!element) return;
    element.currentTime = Math.min(state.time, Number.isFinite(element.duration) ? element.duration : state.time);
  }

  function remember() {
    const element = media.current;
    if (!element || pausedByViewer.current) return;
    if (element.readyState >= 1) state.time = element.currentTime;
    state.muted = element.muted;
    state.volume = element.volume;
    if (!element.paused && !state.muted && state.volume > 0) claimMedia(playerId);
  }

  const events = {
    onLoadedMetadata: restore,
    onTimeUpdate: remember,
    onVolumeChange: remember,
    onPlay: () => {state.playing = true; setBlocked(false); if (!state.muted && state.volume > 0) claimMedia(playerId);},
    onPause: () => {if (!pausedByViewer.current) state.playing = false;},
    onError: () => setFailed(true),
  };
  return <div className="content-player" onClick={onInteract}>
    {remote && !allowed ? <button type="button" className="media-poster" onClick={() => setAllowed(true)}>Load online video</button> :
      url ? content.type === 'audio'
        ? <audio ref={media as React.RefObject<HTMLAudioElement>} src={url} controls {...events} />
        : <video ref={media as React.RefObject<HTMLVideoElement>} src={url} controls playsInline
            loop={content.loop} preload="metadata" {...events} />
      : <p>{loaded.error || 'Loading media…'}</p>}
    {blocked && <button type="button" className="button media-play" onClick={() => {
      void media.current?.play().catch(() => setBlocked(true));
    }}>Play</button>}
    {failed && <p role="status">This media could not be played.</p>}
  </div>;
}
