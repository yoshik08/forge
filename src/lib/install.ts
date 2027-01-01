/** Chrome and Edge announce that the app can be installed. Keep the event until someone asks for it. */
interface PromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let waiting: PromptEvent | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); waiting = e as PromptEvent; tell(); });
  addEventListener('appinstalled', () => { waiting = null; tell(); });
}
export const canInstall = (): boolean => !!waiting;
export const onInstallChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export async function install(): Promise<void> { const p = waiting; if (!p) return; waiting = null; tell(); await p.prompt(); }
export const isInstalled = (): boolean => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
