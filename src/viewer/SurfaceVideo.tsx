import { useEffect, useRef, useState } from 'react';
import type { Viewer } from '@photo-sphere-viewer/core';
import type { InfoSpot, Project, SurfaceCorners } from '../../shared/model';
import { convex, cssProjection, type Point } from '../../shared/surfaces';
import { MediaPlayer, type MediaReader } from './MediaPlayer';

export function projectCorners(viewer: Viewer, corners: SurfaceCorners): Point[] | undefined {
  const direction = viewer.getPosition();
  if (corners.some(point => Math.sin(point.pitch) * Math.sin(direction.pitch)
    + Math.cos(point.pitch) * Math.cos(direction.pitch) * Math.cos(point.yaw - direction.yaw) < .03)) return;
  const points = corners.map(point => viewer.dataHelper.sphericalCoordsToViewerCoords(point));
  return convex(points) ? points : undefined;
}

export function SurfaceVideo({spot, viewer, project, readAsset, onInteract, onOpen, visible, suspended = false}: {
  spot: InfoSpot; viewer: Viewer; project: Project; readAsset: MediaReader; onInteract: () => void;
  onOpen: () => void; visible: boolean; suspended?: boolean;
}) {
  const content = spot.content;
  if (content.type !== 'video' || !content.corners) return null;
  return <Surface spot={spot} content={content} corners={content.corners} viewer={viewer} project={project}
    readAsset={readAsset} onInteract={onInteract} onOpen={onOpen} visible={visible} suspended={suspended} />;
}

function Surface({spot, content, corners, viewer, project, readAsset, onInteract, onOpen, visible, suspended}: {
  spot: InfoSpot; content: Extract<InfoSpot['content'], {type: 'video'}>; corners: SurfaceCorners; viewer: Viewer;
  project: Project; readAsset: MediaReader; onInteract: () => void; onOpen: () => void; visible: boolean; suspended: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    let raf = 0;
    const render = () => {
      const node = box.current;
      const points = visible ? projectCorners(viewer, corners) : undefined;
      if (node) {
        const host = node.parentElement;
        const inside = !!points && Math.max(...points.map(point => point.x)) > 0
          && Math.min(...points.map(point => point.x)) < (host?.clientWidth ?? 0)
          && Math.max(...points.map(point => point.y)) > 0
          && Math.min(...points.map(point => point.y)) < (host?.clientHeight ?? 0);
        setActive(inside);
        node.style.display = points ? 'block' : 'none';
        node.style.transform = points ? cssProjection(points) ?? 'none' : 'none';
        node.dataset.corners = points ? JSON.stringify(points) : '';
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [viewer, visible, corners]);
  return <div ref={box} className="video-surface" data-title={spot.title} data-source={content.source.kind}
    data-youtube={content.source.kind === 'youtube'} onPointerDown={event => {
      const target = event.target as HTMLElement;
      if (target.closest('button, a') || !target.closest('video') || event.clientY > target.getBoundingClientRect().bottom - 44) {
        event.stopPropagation();
      }
    }}>
    <MediaPlayer content={content} project={project} readAsset={readAsset} playerId={`surface-${spot.id}`}
      onInteract={onInteract} active={active} suspended={suspended || !visible} />
    <button className="surface-enlarge" type="button" onClick={() => { onInteract(); onOpen(); }}>Enlarge</button>
  </div>;
}
