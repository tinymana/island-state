import { Host } from './host';
const h = new Host((m, t) => (self as any).postMessage(m, t ?? [])); self.onmessage = (e: MessageEvent) => h.handle(e.data); setInterval(() => h.step(performance.now()), 33);
