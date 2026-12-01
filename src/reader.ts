import { BlobReader, Reader, ZipReader, type FileEntry } from '@zip.js/zip.js';
import { limits } from '../shared/limits';
import { mediaSignature } from '../shared/media';
import type { Asset, PackageManifest, Project } from '../shared/model';
import { savedOpeningView } from '../shared/presentation';
import { parseManifest } from '../shared/validation';
import { hashBlob } from './core/hash';
import { validateMediaBlob } from './core/mediaValidation';

export type { Asset, PackageManifest, Project } from '../shared/model';

export interface OpenTour {
  project: Project;
  readAsset(id: string): Promise<Blob>;
  dispose(): void;
}

/** Validate a client-tour manifest and reject editable projects. */
export function parseTourManifest(input: unknown): PackageManifest {
  const manifest = parseManifest(input);
  if (manifest.project.kind !== 'tour') {
    throw new Error('This is an editable project. Export a client tour from 360 Studio Builder first.');
  }
  return manifest;
}

const MANIFEST = 'manifest.json';
const WEB_PLAYER = 'index.html';
const MAX_MANIFEST = limits.manifestBytes;
const MAX_WEB_PLAYER = limits.webPlayerBytes;
const MAX_ASSET = limits.assetBytes;
const MAX_ENTRIES = limits.archiveEntries;
const MAX_ARCHIVE = limits.archiveBytes;
function checkRead(index: number, length: number) {
  if (!Number.isSafeInteger(index) || index < 0 || !Number.isSafeInteger(length) || length < 0 || length > limits.rangeReadBytes) {
    throw new Error('Package ZIP metadata is too large or invalid');
  }
}

class BoundedBlobReader extends BlobReader {
  override readUint8Array(index: number, length: number) {
    checkRead(index, length);
    return super.readUint8Array(index, length);
  }
}

export interface TourPackageSource {
  size: number;
  read(start: number, length: number): Promise<Uint8Array>;
  dispose?(): void | Promise<void>;
}

class RangeReader extends Reader<TourPackageSource> {
  constructor(private readonly source: TourPackageSource) {
    super(source);
    this.size = source.size;
  }
  override async readUint8Array(index: number, length: number) {
    checkRead(index, length);
    const requested = Math.max(0, Math.min(this.size - index, length));
    if (!requested) return new Uint8Array();
    const bytes = await this.source.read(index, requested);
    if (bytes.byteLength !== requested) throw new Error('The package changed while it was open');
    return bytes;
  }
}

const assetPath = /^assets\/[A-Za-z0-9_-]{1,128}\.(?:png|jpg|webp|mp4|mp3|wav|m4a)$/;

async function readEntry(entry: FileEntry, mime: string, limit: number, signal?: AbortSignal): Promise<Blob> {
  if (entry.uncompressedSize > limit) throw new Error(`Package entry is too large: ${entry.filename}`);
  const chunks: BlobPart[] = [];
  let written = 0;
  const sink = new WritableStream<Uint8Array>({
    write(chunk) {
      written += chunk.byteLength;
      if (written > limit || written > entry.uncompressedSize) throw new Error('Package entry expanded beyond its declared size');
      chunks.push(new Blob([chunk.slice()]));
    },
  });
  await entry.getData(sink, { checkSignature: true, useWebWorkers: false, signal });
  if (written !== entry.uncompressedSize) throw new Error(`Package entry size differs: ${entry.filename}`);
  return new Blob(chunks, { type: mime });
}

async function hasMediaSignature(blob: Blob, mime: Asset['mime']) {
  return mediaSignature(new Uint8Array(await blob.slice(0, 12).arrayBuffer()), mime);
}

async function inspectArchive(file: Blob | TourPackageSource) {
  let archive: ZipReader<unknown> | undefined;
  const controller = new AbortController();
  const dispose = () => {
    if (controller.signal.aborted) return;
    controller.abort();
    void archive?.close().catch(() => undefined);
    if (!(file instanceof Blob)) void Promise.resolve().then(() => file.dispose?.()).catch(() => undefined);
  };
  try {
    if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_ARCHIVE) {
      throw new Error('Package size is invalid or exceeds the archive limit');
    }
    const reader = file instanceof Blob ? new BoundedBlobReader(file) : new RangeReader(file);
    archive = new ZipReader(reader, { strictness: 'strict', useWebWorkers: false });
    const entries = new Map<string, FileEntry>();
    const paths = new Set<string>();
    let total = 0;
    for await (const entry of archive.getEntriesGenerator()) {
      if (entry.directory || entry.encrypted || entry.symlink || entry.executable || (entry.unixMode && (entry.unixMode & 0o170000) !== 0o100000)) {
        throw new Error('Package contains a non-regular file');
      }
      if (entry.filename !== MANIFEST && entry.filename !== WEB_PLAYER && entry.filename !== 'youtube-player.html' && !assetPath.test(entry.filename)) {
        throw new Error(`Unexpected package path: ${entry.filename}`);
      }
      const normalized = entry.filename.toLowerCase();
      if (paths.has(normalized)) throw new Error('Package contains duplicate paths');
      paths.add(normalized);
      total += entry.uncompressedSize;
      const entryLimit = entry.filename === MANIFEST ? MAX_MANIFEST
        : entry.filename === WEB_PLAYER ? MAX_WEB_PLAYER : MAX_ASSET;
      if (!Number.isSafeInteger(entry.uncompressedSize) || entry.uncompressedSize < 1
        || entries.size >= MAX_ENTRIES || total > MAX_ARCHIVE || entry.uncompressedSize > entryLimit) {
        throw new Error('Package exceeds size or file count limits');
      }
      entries.set(entry.filename, entry);
    }
    const manifestEntry = entries.get(MANIFEST);
    if (!manifestEntry) throw new Error('Package manifest is missing');
    const metadata = await readEntry(manifestEntry, 'application/json', MAX_MANIFEST);
    const { project } = parseTourManifest(JSON.parse(await metadata.text()));
    const hasWebPlayer = entries.has(WEB_PLAYER);
    const hasHelper = entries.has('youtube-player.html');
    if (hasHelper && !hasWebPlayer) throw new Error('Unexpected player helper');
    // Web exports contain the same validated tour data plus a standalone player.
    // Only the manifest and declared media are read; bundled HTML is never loaded or stored.
    const assets = Object.values(project.assets);
    if (assets.length + 1 + Number(hasWebPlayer) + Number(hasHelper) !== entries.size) throw new Error('Package contains missing or undeclared files');
    for (const asset of assets) {
      if (entries.get(asset.path)?.uncompressedSize !== asset.size) throw new Error(`Missing or truncated asset: ${asset.name}`);
    }
    return {
      project,
      async readAsset(asset: Asset) {
        controller.signal.throwIfAborted();
        const blob = await readEntry(entries.get(asset.path)!, asset.mime, asset.size, controller.signal);
        if (await hashBlob(blob, controller.signal) !== asset.sha256 || !await hasMediaSignature(blob, asset.mime)) {
          throw new Error(`Asset failed integrity verification: ${asset.name}`);
        }
        if (!asset.mime.startsWith('image/')) await validateMediaBlob(blob, asset.mime);
        return blob;
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

export function openTourPackage(file: Blob) {
  return openClientPackage(file);
}

export function openTourPackageSource(source: TourPackageSource) {
  return openClientPackage(source);
}

async function openClientPackage(source: Blob | TourPackageSource): Promise<OpenTour> {
  const archive = await inspectArchive(source);
  const { project } = archive;
  let disposed = false;
  try {
    const scene = project.scenes.find(item => item.id === project.presentation.startSceneId)!;
    const level = project.levels.find(item => item.id === scene.levelId);
    const saved = savedOpeningView(project, scene);
    const openingLevel = project.levels.find(item => item.id === saved?.levelId);
    const openingAssetIds = new Set([scene.previewAssetId!, level?.mapAssetId, openingLevel?.mapAssetId]);
    const openingImages = new Map<string, Blob>();
    for (const id of openingAssetIds) {
      if (!id) continue;
      const asset = project.assets[id];
      const blob = await archive.readAsset(asset);
      if (typeof createImageBitmap === 'function') {
        try {
          const image = await createImageBitmap(blob);
          image.close();
        } catch {
          throw new Error(`Opening image could not be decoded: ${asset.name}`);
        }
      }
      openingImages.set(id, blob);
    }
    return {
      project,
      async readAsset(id: string) {
        if (disposed) throw new Error('Tour package is closed.');
        if (!Object.hasOwn(project.assets, id)) throw new Error(`Unknown asset: ${id}`);
        const initial = openingImages.get(id);
        if (initial) {
          openingImages.delete(id);
          return initial;
        }
        return archive.readAsset(project.assets[id]);
      },
      dispose() {
        disposed = true;
        openingImages.clear();
        archive.dispose();
      },
    };
  } catch (error) {
    archive.dispose();
    throw error;
  }
}
