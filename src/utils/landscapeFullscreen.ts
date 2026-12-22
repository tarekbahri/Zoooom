export interface FullscreenElementLike {
  requestFullscreen?: (options?: { navigationUI?: 'auto' | 'hide' | 'show' }) => Promise<void> | void;
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export interface FullscreenDocumentLike {
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
  exitFullscreen?: () => Promise<void> | void;
  webkitExitFullscreen?: () => Promise<void> | void;
}

export interface ScreenOrientationLike {
  lock?: (orientation: 'landscape' | 'portrait' | 'any') => Promise<void>;
  unlock?: () => void;
  type?: string;
}

export interface ScreenLike {
  orientation?: ScreenOrientationLike;
}

export interface EnterLandscapeFullscreenResult {
  enteredNativeFs: boolean;
  lockedLandscape: boolean;
  useFallback: boolean;
}

export function isNativeFullscreenActive(doc: FullscreenDocumentLike): boolean {
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isPortraitViewport(width: number, height: number): boolean {
  return height > width;
}

export function formatFullscreenLabel(active: boolean, isAr: boolean): string {
  if (isAr) {
    return active ? 'خروج من ملء الشاشة' : 'ملء الشاشة بالعرض';
  }
  return active ? 'Exit Fullscreen' : 'Landscape Fullscreen';
}

export async function lockLandscapeOrientation(screenObj?: ScreenLike): Promise<boolean> {
  const orientation = screenObj?.orientation;
  const lockFn = orientation?.lock;
  if (!orientation || typeof lockFn !== 'function') return false;
  try {
    await lockFn.call(orientation, 'landscape');
    return true;
  } catch {
    return false;
  }
}

export function unlockScreenOrientation(screenObj?: ScreenLike): void {
  const orientation = screenObj?.orientation;
  const unlockFn = orientation?.unlock;
  if (!orientation || typeof unlockFn !== 'function') return;
  try {
    unlockFn.call(orientation);
  } catch {
    // Ignore unsupported orientation unlock errors (e.g., iOS Safari / desktop)
  }
}

export async function enterLandscapeFullscreen(
  target: FullscreenElementLike | null | undefined,
  doc: FullscreenDocumentLike,
  screenObj?: ScreenLike
): Promise<EnterLandscapeFullscreenResult> {
  if (!target) {
    const lockedLandscape = await lockLandscapeOrientation(screenObj);
    return { enteredNativeFs: false, lockedLandscape, useFallback: true };
  }

  let enteredNativeFs = isNativeFullscreenActive(doc);

  if (!enteredNativeFs) {
    if (typeof target.requestFullscreen === 'function') {
      try {
        await target.requestFullscreen({ navigationUI: 'hide' });
        enteredNativeFs = true;
      } catch {
        try {
          await target.requestFullscreen();
          enteredNativeFs = true;
        } catch {
          enteredNativeFs = false;
        }
      }
    } else if (typeof target.webkitRequestFullscreen === 'function') {
      try {
        await target.webkitRequestFullscreen();
        enteredNativeFs = true;
      } catch {
        enteredNativeFs = false;
      }
    }
  }

  const lockedLandscape = await lockLandscapeOrientation(screenObj);

  return {
    enteredNativeFs,
    lockedLandscape,
    useFallback: !enteredNativeFs,
  };
}

export async function exitLandscapeFullscreen(
  doc: FullscreenDocumentLike,
  screenObj?: ScreenLike
): Promise<void> {
  unlockScreenOrientation(screenObj);
  try {
    if (isNativeFullscreenActive(doc)) {
      if (typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    }
  } catch {
    // Ignore exit fullscreen failures cleanly
  }
}
