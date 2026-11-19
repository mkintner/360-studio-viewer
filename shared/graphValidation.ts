import {z} from 'zod';
import type {Project} from './model.js';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const coordinate = z.number().finite().min(-1_000_000).max(1_000_000);
const point = z.object({x: coordinate, y: coordinate});
const sceneGraphSnapshotSchema = z.object({
  appearance: z.object({
    path: z.enum(['bezier', 'smoothstep', 'step', 'straight']),
    cornerRadius: z.number().finite().min(0).max(48), curvature: z.number().finite().min(.1).max(1),
    lineWidth: z.number().finite().min(1).max(5), lineColor: z.string().regex(/^#[0-9a-f]{6}$/i),
    arrow: z.enum(['closed', 'open', 'none']), arrowSize: z.number().finite().min(8).max(32),
    animated: z.boolean(), showLabels: z.boolean(), cardRadius: z.number().finite().min(0).max(24), showGrid: z.boolean(),
  }).optional(),
  positions: z.record(id, point).refine(value => Object.keys(value).length <= 10_000, 'Too many graph positions'),
  groups: z.array(z.object({
    id, name: z.string().min(1).max(160), color: z.string().regex(/^#[0-9a-f]{6}$/i),
    sceneIds: z.array(id).min(1).max(10_000), position: point, collapsed: z.boolean().optional(),
  })).max(1000),
  workspace: z.object({mode: z.enum(['map', 'panorama', 'combined', 'flat']), graphOpen: z.boolean(), previewVisible: z.boolean(), libraryCollapsed: z.boolean(), inspectorCollapsed: z.boolean(),
    frame: z.enum(['fit', '16:9', '9:16', '1:1', '4:3', '2.35:1']), mapLayout: z.enum(['inset', 'split', 'sidebar']), mapMain: z.boolean(), showLabels: z.boolean()}).optional(),
  viewport: point.extend({zoom: z.number().finite().min(.1).max(2)}).optional(),
});
export const sceneGraphSchema = sceneGraphSnapshotSchema.extend({
  savedLayouts: z.array(sceneGraphSnapshotSchema.extend({id, name: z.string().min(1).max(160)})).max(10).optional(),
  snapToGrid: z.boolean().optional(), gridSize: z.number().int().min(8).max(128).optional(),
});

export function graphReferenceErrors(project: Pick<Project, 'graph' | 'scenes'>): string[] {
  if (!project.graph) return [];
  const errors: string[] = [];
  const scenes = new Set(project.scenes.map(scene => scene.id));
  const savedIds = new Set<string>();
  for (const saved of project.graph.savedLayouts ?? []) {
    if (savedIds.has(saved.id)) errors.push('Saved graph layout identifiers must be unique');
    savedIds.add(saved.id);
  }
  for (const layout of [project.graph, ...project.graph.savedLayouts ?? []]) {
    const members = new Set<string>(), groups = new Set<string>();
    if (Object.keys(layout.positions).some(id => !scenes.has(id))) errors.push('Scene graph references an unknown scene');
    for (const group of layout.groups) {
      if (groups.has(group.id)) errors.push('Scene graph group identifiers must be unique');
      groups.add(group.id);
      for (const id of group.sceneIds) {
        if (!scenes.has(id)) errors.push('Scene graph group references an unknown scene');
        if (members.has(id)) errors.push('A scene can belong to only one graph group');
        members.add(id);
      }
    }
  }
  return [...new Set(errors)];
}
