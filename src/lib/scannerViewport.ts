export interface ScannerViewportMetrics {
  width: number;
  height: number;
  clientHeight: number;
  visualHeight: number;
  screenHeight: number;
  fullscreen: boolean;
}

/** Standalone iOS can report a layout viewport shorter than its visible screen. */
export function scannerViewportSize(metrics: ScannerViewportMetrics) {
  return {
    width: Math.round(metrics.width),
    height: Math.ceil(Math.max(metrics.height, metrics.clientHeight, metrics.visualHeight,
      metrics.fullscreen ? metrics.screenHeight : 0)),
  };
}

export function readScannerViewport(fullscreen: boolean) {
  return scannerViewportSize({
    width: window.innerWidth,
    height: window.innerHeight,
    clientHeight: document.documentElement.clientHeight,
    visualHeight: window.visualViewport?.height ?? 0,
    screenHeight: window.screen.height,
    fullscreen,
  });
}

/** x=-1 bypasses the plugin's explicit-position aspect-fit branch; the extra
 * point prevents its screen-sized auto-fit branch from restoring 4:3. */
export function nativeFullscreenBounds(size: { width: number; height: number }) {
  return { x: -1, y: 0, width: size.width, height: size.height + 1 };
}
/** The plugin letterboxes its preview layer to the requested ratio. A ratio
 * equal to the screen (portrait height:width) makes the layer cover the whole
 * screen, safe areas included, with aspect-fill. */
export function nativeFullscreenAspectRatio(size: { width: number; height: number }) {
  return `${Math.round(size.height)}:${Math.round(size.width)}`;
}
