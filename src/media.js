// Picks lighter media for phones and data-saver connections, so the page loads quickly on cellular.
const conn = navigator.connection || {};
export const saveData = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');
export const phone = saveData || Math.min(screen.width, innerWidth) < 600;
// every clip in assets/video has a lighter -sm.mp4 twin (854 or 960 px wide)
export const clip = (url) => (phone && url ? url.replace(/(-720)?\.mp4$/, '-sm.mp4') : url);
// the hero film: phone 540p, tablet 720p, desktop 1080p
export const heroClip = () => (phone ? 'assets/video/hero-sm.mp4' : innerWidth < 1100 ? 'assets/video/hero-720.mp4' : 'assets/video/hero.mp4');
