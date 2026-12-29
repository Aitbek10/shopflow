import { useState } from 'react';
import { cn } from '../lib/cn';
import { isDemoArt } from '../lib/productImages';
import { modelRenderUrl, modelSlugFor } from '../lib/productModels';
import { productVisualKind, type ProductVisualKind } from '../lib/productVisual';
import styles from './ProductImage.module.css';

const KIND_CLASS: Record<ProductVisualKind, string> = {
  smartphones: styles.smartphones,
  laptops: styles.laptops,
  audio: styles.audio,
  'smart-home': styles.smartHome,
  other: styles.other,
};

function CategoryGlyph({ kind }: { kind: ProductVisualKind }) {
  const common = {
    className: styles.icon,
    viewBox: '0 0 64 64',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.4,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
  };
  switch (kind) {
    case 'smartphones':
      return (
        <svg {...common}>
          <rect x="18" y="5" width="28" height="54" rx="6" />
          <rect x="22" y="12" width="20" height="36" rx="2" opacity="0.35" />
          <path d="M28 9h8" />
          <circle cx="32" cy="53" r="1.6" />
        </svg>
      );
    case 'laptops':
      return (
        <svg {...common}>
          <rect x="11" y="13" width="42" height="28" rx="3" />
          <rect x="15" y="17" width="34" height="20" rx="1.5" opacity="0.35" />
          <path d="M4 47h56l-3.5 5h-49L4 47Z" />
          <path d="M27 49.5h10" />
        </svg>
      );
    case 'audio':
      return (
        <svg {...common}>
          <path d="M12 38V31a20 20 0 0 1 40 0v7" />
          <rect x="8" y="36" width="12" height="18" rx="4" />
          <rect x="44" y="36" width="12" height="18" rx="4" />
          <path d="M14 42v6M50 42v6" opacity="0.5" />
        </svg>
      );
    case 'smart-home':
      return (
        <svg {...common}>
          <path d="M8 30 32 10l24 20" />
          <path d="M14 26v28h36V26" />
          <path d="M26 54V40h12v14" />
          <path d="M25 30a10 10 0 0 1 14 0M28.5 34a5 5 0 0 1 7 0" opacity="0.6" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M10 20 32 9l22 11v24L32 55 10 44V20Z" />
          <path d="M10 20l22 11 22-11M32 31v24" />
          <path d="m21 14.5 22 11" opacity="0.5" />
        </svg>
      );
  }
}

export interface ProductImageProps {
  /** Product image URL (null in demo data -> placeholder). */
  src?: string | null;
  /** Alt text, usually the product name. */
  alt: string;
  /** Category slug for the placeholder gradient + icon. */
  categorySlug?: string | null;
  /** Aspect ratio of the frame. Default "square". Use "fill" to fill a sized parent. */
  aspect?: 'square' | 'landscape' | 'wide' | 'fill';
  /** Corner radius. Default "md" (12px). */
  rounded?: 'none' | 'sm' | 'md' | 'lg';
  /** Small thumbnails (cart rows) get a relatively larger icon; "lg" (product page) stands on coloured paper. */
  size?: 'sm' | 'md' | 'lg';
  /** Eager-load above-the-fold images (product page hero). */
  priority?: boolean;
  className?: string;
}

/**
 * Product picture when `src` is set, otherwise - or when loading fails - a category gradient with
 * a large line icon. Photos are fitted on a plain surface. Demo art (/images/products/*.svg) is
 * shown as the transparent render of its 3D model on the category backdrop, or as the drawing
 * itself if there is no render. The frame has a fixed aspect ratio, so nothing shifts while loading.
 */
export function ProductImage({
  src,
  alt,
  categorySlug,
  aspect = 'square',
  rounded = 'md',
  size = 'md',
  priority = false,
  className,
}: ProductImageProps) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const model = modelSlugFor(src);
  const render = model ? modelRenderUrl(model) : null;
  const shown = [render, src].find((url) => url && !failed.includes(url));
  const kind = productVisualKind(categorySlug);

  return (
    <span
      className={cn(
        styles.frame,
        styles[aspect],
        rounded === 'none' && styles.roundedNone,
        rounded === 'sm' && styles.roundedSm,
        rounded === 'lg' && styles.roundedLg,
        size === 'sm' && styles.sm,
        shown === render && cn(size === 'lg' ? styles.paper : styles.backdrop, KIND_CLASS[kind]),
        className,
      )}
    >
      {shown ? (
        <img
          key={shown}
          className={cn(styles.image, shown === render ? styles.render : isDemoArt(shown) && styles.art)}
          src={shown}
          alt={alt}
          width={400}
          height={400}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : undefined}
          onError={() => setFailed((urls) => [...urls, shown])}
        />
      ) : (
        <span className={cn(styles.placeholder, KIND_CLASS[kind])} role="img" aria-label={alt}>
          <CategoryGlyph kind={kind} />
        </span>
      )}
    </span>
  );
}
