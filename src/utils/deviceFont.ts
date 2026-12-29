export const DESKTOP_DEFAULT_FONT_PX = 16;
export const MOBILE_DEFAULT_FONT_PX = 10;
export const MIN_SYSTEM_FONT_PX = 10;
export const MAX_SYSTEM_FONT_PX = 22;

export function isMobileBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return true;
  if (typeof navigator !== 'undefined') {
    const isMobileUA = /Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent
    );
    if (isMobileUA && Math.min(window.screen.width, window.screen.height) < 768) {
      return true;
    }
  }
  return false;
}

export function getDeviceDefaultFontPx(): number {
  return isMobileBrowser() ? MOBILE_DEFAULT_FONT_PX : DESKTOP_DEFAULT_FONT_PX;
}
