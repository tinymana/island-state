import { useEffect, useRef } from 'react';
import { Renderer } from '../render/renderer';
import { sound } from '../audio/audio';
import { attach } from './input';
import { autosave, boot, closeInspect, G, get, set, setSettings, startView, useG } from './store';
import { Advice, CursorTag, DecisionCard, Dock, Legend, MiniMap, Paused, SideNav, Ticker, Toast, TopBar } from './Hud';
import { Inspector } from './Inspector';
import { Economy, Infrastructure, Population, Statistics } from './Panels';
import { Herald } from './Herald';
import { GameMenu, Loading, Title } from './Title';
import { NewGame } from './NewGame';
void closeInspect; void setSettings;
export function App() {
  const s = useG((g) => g.screen); useEffect(() => { void boot(); const wake = () => sound.start(); addEventListener('pointerdown', wake, { once: true }); return () => removeEventListener('pointerdown', wake); }, []);
  if (s === 'boot' || s === 'loading') return <Loading />; if (s === 'title') return <Title />; if (s === 'new') return <NewGame />; return <Game />;
}
function Game() {
  const cv = useRef<HTMLCanvasElement>(null), panel = useG((g) => g.panel), herald = useG((g) => g.herald), menu = useG((g) => g.menu), insp = useG((g) => !!g.inspect), tray = useG((g) => g.tray);
  useEffect(() => { let off = () => {}; try { const r = new Renderer(cv.current!); r.setAtlas(G.atlas!); G.r = r; if (G.view) startView(); off = attach(cv.current!); (window as any).__island = { G, get, set }; } catch (e: any) { set({ screen: 'title', error: e.message }); } const t = setInterval(() => { if (get().settings.autosave && get().speed > 0 && performance.now() - G.lastSave > 300000) void autosave(); }, 5000); const hide = () => { if (document.hidden && get().settings.autosave && performance.now() - G.lastSave > 60000) void autosave(); }; document.addEventListener('visibilitychange', hide); return () => { off(); clearInterval(t); document.removeEventListener('visibilitychange', hide); G.r = null; }; }, []);
  return <div className={'game' + (panel ? ' has-panel' : '') + (insp ? ' has-insp' : '') + (tray ? ' has-tray' : '')}><canvas id="world" ref={cv} tabIndex={0} aria-label="The islands. Drag to look around." /><TopBar /><SideNav /><Advice /><Ticker /><Legend />{panel === 'economy' && <Economy />}{panel === 'population' && <Population />}{panel === 'infrastructure' && <Infrastructure />}{panel === 'statistics' && <Statistics />}<Inspector /><MiniMap /><Paused /><Dock /><CursorTag /><Toast /><DecisionCard />{herald !== null && <Herald />}{menu && <GameMenu />}</div>;
}
