// Gera capturas de tela reais: 1 jogador no desktop, 1 no celular e 4 bots via Socket.IO.
import puppeteer, { type Page } from 'puppeteer-core';
import { io } from 'socket.io-client';
import type { GameView } from '../shared/protocol';

const URL = process.env.URL ?? 'http://localhost:3000';
const OUT = process.env.OUT ?? '/tmp/shots';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

function bot(name: string, code: string) {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  let v: GameView | null = null;
  let busy = false;
  s.on('game:view', (x: GameView) => { v = x; });
  s.emit('room:join', { code, name, avatar: Math.floor(Math.random() * 16) }, () => {});
  setInterval(async () => {
    if (!v?.me || busy || v.status !== 'playing') return;
    const me = v.me, pend = v.pending;
    let a: unknown = null;
    if (pend && pend.playerId === me.id) {
      if (pend.kind === 'turnCheck' || pend.kind === 'drawPhase') a = { type: 'choose', choice: 'draw' };
      else if (pend.kind === 'respondBang' && pend.barrelsLeft > 0) a = { type: 'barrel' };
      else if (pend.kind === 'respondBang') { const m = me.hand.filter(c => c.kind === 'missed'); a = { type: 'respond', cardIds: m.length >= pend.needed && Math.random() < .6 ? m.slice(0, pend.needed).map(c => c.id) : [] }; }
      else if (pend.kind === 'respondIndians' || pend.kind === 'respondDuel') { const b = me.hand.find(c => c.kind === 'bang'); a = { type: 'respond', cardIds: b ? [b.id] : [] }; }
      else if (pend.kind === 'storePick') a = { type: 'choose', choice: v.store[0].id };
      else if (pend.kind === 'kitChoose') a = { type: 'choose', choice: pend.cards!.slice(0, 2).map(c => c.id) };
      else if (pend.kind === 'discardExcess') a = { type: 'discard', cardIds: me.hand.slice(0, pend.count).map(c => c.id) };
      else a = { type: 'choose', choice: 'deck' };
    } else if (!pend && v.turn.playerId === me.id && v.turn.phase === 'play') {
      const e = Object.entries(me.options).filter(([, o]) => o.playable && o.target !== 'playerCard').sort(([a], [b]) => Number(me.hand.find(c => c.id === b)?.kind === 'generalstore') - Number(me.hand.find(c => c.id === a)?.kind === 'generalstore'))[0];
      if (e && Math.random() < .7) { const [cardId, o] = e; a = { type: 'play', cardId, targetId: o.targets?.[0] }; } else a = { type: 'endTurn' };
    }
    if (!a) return;
    busy = true;
    await sleep(700);
    s.emit('game:action', { action: a }, () => { busy = false; });
  }, 300);
  return s;
}

async function shot(p: Page, name: string) { await sleep(500); await p.screenshot({ path: `${OUT}/${name}.png` }); console.log('📸', name); }
async function clickText(p: Page, text: string) {
  return p.evaluate((t) => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent?.includes(t) && !(x as HTMLButtonElement).disabled);
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  }, text);
}

async function main() {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const desk = await browser.newPage();
  await desk.setViewport({ width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 900) });
  await desk.goto(URL, { waitUntil: 'networkidle0' });
  await desk.waitForSelector('#nick');
  await shot(desk, '01-home');
  await desk.type('#nick', 'João');
  await clickText(desk, 'Abrir o saloon');
  await desk.waitForFunction(() => document.body.innerText.includes('Código da sala'));
  const code = await desk.evaluate(() => (document.querySelector('.select-all') as HTMLElement).innerText.trim());
  console.log('sala', code);

  const ctx2 = await browser.createBrowserContext();
  const mob = await ctx2.newPage();
  await mob.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await mob.goto(`${URL}/?sala=${code}`, { waitUntil: 'networkidle0' });
  await mob.waitForSelector('#nick');
  await mob.type('#nick', 'Maria');
  await shot(mob, '02-mobile-join');
  await clickText(mob, 'Entrar na sala');
  for (const n of ['Tonho', 'Rita', 'Zeca', 'Lola']) { bot(n, code); await sleep(150); }
  await sleep(800);
  await shot(desk, '03-lobby');
  await shot(mob, '04-mobile-lobby');
  await clickText(desk, 'Iniciar partida');
  await sleep(1200);
  await shot(desk, '05-role');
  await shot(mob, '06-mobile-role');
  await clickText(desk, 'Entendi');
  await clickText(mob, 'Entendi');

  const humans: [Page, string][] = [[desk, 'desk'], [mob, 'mob']];
  const taken = new Set<string>();
  const t0 = Date.now();
  while (Date.now() - t0 < 120_000 && taken.size < 20) {
    for (const [p, tag] of humans) {
      const txt = await p.evaluate(() => document.body.innerText);
      const has = await p.evaluate(() => ({ feed: !!document.querySelector('[aria-label="Últimas ações"]'), reveal: !!document.querySelector('.anim-reveal') }));
      if (has.feed && !taken.has(tag + '-feed')) { taken.add(tag + '-feed'); await p.screenshot({ path: `${OUT}/13-${tag}-feed.png` }); }
      if (has.reveal && !taken.has(tag + '-reveal')) { taken.add(tag + '-reveal'); await p.screenshot({ path: `${OUT}/14-${tag}-reveal.png` }); }
      if (txt.includes('Fim de jogo') || txt.includes('Jogar novamente') || txt.includes('Aguardando o anfitrião escolher')) {
        if (!taken.has(tag + '-end')) { taken.add(tag + '-end'); await shot(p, `20-${tag}-end`); }
        continue;
      }
      if (txt.includes('Pescar cartas') || txt.includes('Pescar para a')) {
        if (!taken.has(tag + '-draw')) { taken.add(tag + '-draw'); await shot(p, `08-${tag}-draw`); }
        (await clickText(p, 'Pescar cartas')) || (await clickText(p, 'Pescar para a'));
        if (!taken.has(tag + '-glow')) { taken.add(tag + '-glow'); await sleep(250); await p.screenshot({ path: `${OUT}/08b-${tag}-glow.png` }); }
        continue;
      }
      if (txt.includes('Pescar pelo Barril')) { await clickText(p, 'Pescar pelo Barril'); continue; }
      if (txt.includes('Levar o tiro') || txt.includes('Perder 1 vida') || txt.includes('Desistir')) {
        if (!taken.has(tag + '-prompt')) { taken.add(tag + '-prompt'); await shot(p, `12-${tag}-prompt`); }
        (await clickText(p, 'Esquivar')) || (await clickText(p, 'Descartar BANG')) || (await clickText(p, 'Levar o tiro')) || (await clickText(p, 'Perder 1 vida')) || (await clickText(p, 'Desistir'));
        continue;
      }
      if (txt.includes('Descartar (')) {
        await p.evaluate(() => { const cards = [...document.querySelectorAll('[aria-label="Minha mão"] button')] as HTMLButtonElement[]; cards.slice(-4).forEach(c => c.click()); });
        await sleep(200); await clickText(p, 'Descartar (');
        continue;
      }
      const storeBtns = await p.$$('[aria-label="Armazém"] button');
      if (storeBtns.length) {
        if (!taken.has(tag + '-store')) { taken.add(tag + '-store'); await shot(p, `15-${tag}-store`); }
        await storeBtns[0].click(); await sleep(500);
        if (!taken.has(tag + '-store2')) { taken.add(tag + '-store2'); await p.screenshot({ path: `${OUT}/16-${tag}-store-taken.png` }); }
        continue;
      }
      if (txt.includes('Armazém') && !taken.has(tag + '-storewait')) { taken.add(tag + '-storewait'); await p.screenshot({ path: `${OUT}/17-${tag}-store-watch.png` }); }
      if (txt.includes('Ficar com estas 2') || txt.includes('Pescar do baralho')) {
        await p.evaluate(() => { const b = [...document.querySelectorAll('[role=alertdialog] button')] as HTMLButtonElement[]; b.slice(0, 2).forEach(x => x.click()); });
        await clickText(p, 'Ficar com estas 2'); await clickText(p, 'Pescar do baralho');
        continue;
      }
      if (txt.includes('Encerrar turno')) {
        if (!taken.has(tag + '-turn')) { taken.add(tag + '-turn'); await shot(p, `10-${tag}-myturn`); }
        // tenta jogar uma carta jogável
        const played = await p.evaluate(() => {
          const cards = [...document.querySelectorAll('[aria-label="Minha mão"] button')] as HTMLButtonElement[];
          const c = cards.find(x => !x.className.includes('opacity-45'));
          if (c) c.click();
          return !!c;
        });
        if (played) {
          await sleep(300);
          if (!taken.has(tag + '-select')) { taken.add(tag + '-select'); await shot(p, `11-${tag}-select`); }
          const ok = await p.evaluate(() => {
            const bs = [...document.querySelectorAll('[aria-label="Minha área"] button')] as HTMLButtonElement[];
            const b = bs.find(x => /^Jogar |↔|Carta da mão/.test(x.textContent ?? '') && !x.disabled);
            if (b) b.click();
            return !!b;
          });
          await sleep(400);
          if (ok) { const t2 = await p.evaluate(() => document.body.innerText); if (t2.includes('Carta da mão')) await clickText(p, 'Carta da mão'); continue; }
        }
        await clickText(p, 'Encerrar turno');
        continue;
      }
      if (!taken.has(tag + '-wait') && Date.now() - t0 > 4000) { taken.add(tag + '-wait'); await shot(p, `09-${tag}-waiting`); }
    }
    await sleep(400);
  }
  await shot(desk, '30-desk-final');
  await shot(mob, '31-mob-final');
  await browser.close();
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
