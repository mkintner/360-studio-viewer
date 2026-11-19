import type {ImageGalleryItem} from './model.js';

export const galleryLimits = {images: 20, caption: 1000, alt: 300} as const;

export function galleryField(item: ImageGalleryItem, field: 'caption' | 'alt'): string {
  return `gallery-${item.id}-${field}`;
}
