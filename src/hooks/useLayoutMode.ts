import { useEffect, useState } from 'react';

export type DetectedDeviceType = 'iphone' | 'ipad' | 'desktop';
export type ViewportOrientation = 'portrait' | 'landscape';
export type LayoutMode = 'phone' | 'tablet-portrait' | 'tablet-landscape';

export interface LayoutDetectionInput {
  width: number;
  height: number;
  maxTouchPoints?: number;
  userAgent?: string;
}

export interface LayoutModeState {
  deviceType: DetectedDeviceType;
  orientation: ViewportOrientation;
  mode: LayoutMode;
  isLandscapeTablet: boolean;
  isCompactPhone: boolean;
  width: number;
  height: number;
}

/**
 * Pure, deterministic device + orientation classifier.
 * Handles iPadOS Safari (which reports "Macintosh" in UA with maxTouchPoints > 1),
 * classic iPad UA, Android tablets, iPhone / compact mobile phones, and landscape desktops.
 */
export function detectLayoutMode(input: LayoutDetectionInput): LayoutModeState {
  const width = Math.max(0, Math.round(input.width || 0));
  const height = Math.max(0, Math.round(input.height || 0));
  const maxTouchPoints = input.maxTouchPoints ?? 0;
  const ua = input.userAgent ?? '';

  const orientation: ViewportOrientation = width > height ? 'landscape' : 'portrait';
  const shortEdge = Math.min(width, height);
  const longEdge = Math.max(width, height);

  const isIphoneUa = /\b(iPhone|iPod)\b/i.test(ua);
  const isAndroidPhoneUa = /\bAndroid\b/i.test(ua) && /\bMobile\b/i.test(ua);
  const isIpadUa =
    /\biPad\b/i.test(ua) ||
    (/\bMacintosh\b/i.test(ua) && maxTouchPoints > 1) ||
    (/\bAndroid\b/i.test(ua) && !/\bMobile\b/i.test(ua));

  let deviceType: DetectedDeviceType;
  if (isIphoneUa || isAndroidPhoneUa) {
    deviceType = 'iphone';
  } else if (isIpadUa) {
    deviceType = 'ipad';
  } else if (shortEdge < 600 && longEdge <= 960) {
    deviceType = 'iphone';
  } else if (maxTouchPoints > 1 && shortEdge >= 600 && longEdge <= 1450) {
    deviceType = 'ipad';
  } else {
    deviceType = 'desktop';
  }

  // Landscape tablet layout activates for iPads in landscape (e.g. 1024x768, 1180x820, 1366x1024)
  // AND wide desktop/laptop landscape viewports (width >= 900, width > height, height >= 560)
  // while NEVER triggering on iPhones (neither portrait nor cramped phone landscape).
  const isLandscapeTablet =
    deviceType !== 'iphone' &&
    orientation === 'landscape' &&
    width >= 880 &&
    height >= 540;

  const isCompactPhone = deviceType === 'iphone' || shortEdge < 600;

  const mode: LayoutMode = isLandscapeTablet
    ? 'tablet-landscape'
    : deviceType === 'ipad' || (!isCompactPhone && orientation === 'portrait')
      ? 'tablet-portrait'
      : 'phone';

  return {
    deviceType,
    orientation,
    mode,
    isLandscapeTablet,
    isCompactPhone,
    width,
    height,
  };
}

function readWindowLayout(): LayoutModeState {
  if (typeof window === 'undefined') {
    return detectLayoutMode({ width: 390, height: 844 });
  }
  return detectLayoutMode({
    width: window.innerWidth,
    height: window.innerHeight,
    maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  });
}

export function useLayoutMode(): LayoutModeState {
  const [layout, setLayout] = useState<LayoutModeState>(() => readWindowLayout());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const update = () => {
      const next = readWindowLayout();
      setLayout((prev) =>
        prev.mode === next.mode &&
        prev.deviceType === next.deviceType &&
        prev.orientation === next.orientation &&
        prev.isLandscapeTablet === next.isLandscapeTablet &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next
      );
    };

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return layout;
}
