const TEXT = {
  ko: { title: '이거 깰 수 있어?', start: '펭귄을 밀어서 별에 딱 세워 줘!', friend: n => `친구는 ${n}번 만에 깼대!`, miss: '앗, 별을 지나쳤어!', bump: '꽁! 막혔어.', slide: '주르륵…', long: '여기서 어떻게 풀지?', moves: n => `${n}번 밀었어`, undo: '되돌리기', again: '처음부터', mute: '소리',
    warm: '몸풀기 통과!', warmNote: '이제 진짜 문제야.\n별이 바로 코앞이야. 쉬워 보이지?', next: '진짜 문제 풀기', win: n => `${n}번 만에 탈출!`, best: n => `가장 짧은 길은 ${n}번이야.\n더 빨리 갈 수 있을까?`, perfect: '제일 짧은 길을 찾았어!\n너 천재야?', beat: n => `친구 기록 ${n}번을 이겼어!`,
    send: '친구한테 보내기', replay: '한 번 더', copied: '주소를 복사했어! 카톡에 붙여 넣어 줘', more: '이런저런 퍼즐이 70층까지 있는 등불탑,\n별숲의 약속에서 올라가 볼래?', store: '구글 플레이에서 보기', twin: '이것도 해 볼래? 찰싹 짝꿍', share: n => `나 ${n}번 만에 깼어. 너는?`, board: '얼음판. 방향키로 펭귄을 밀어요.' },
  en: { title: 'Can you solve this?', start: 'Slide the penguin to stop on the star!', friend: n => `Your friend did it in ${n}!`, miss: 'Oops, slid right past it!', bump: 'Bonk! Blocked.', slide: 'Wheee…', long: 'So… how do you solve this?', moves: n => `${n} ${n === 1 ? 'slide' : 'slides'}`, undo: 'Undo', again: 'Restart', mute: 'Sound',
    warm: 'Warm-up done!', warmNote: 'Now the real one.\nThe star is right there. Looks easy, huh?', next: 'Try the real one', win: n => `Out in ${n} slides!`, best: n => `The shortest way is ${n}.\nCan you do better?`, perfect: 'That is the shortest way!\nAre you a genius?', beat: n => `You beat your friend's ${n}!`,
    send: 'Send to a friend', replay: 'One more time', copied: 'Link copied! Paste it to a friend', more: 'Climb a 70-floor tower of puzzles\nin Starwood Promise', store: 'See it on Google Play', twin: 'Try Slap Twins too', share: n => `I did it in ${n}. Can you?`, board: 'Ice board. Slide the penguin with the arrow keys.' },
};
const query = new URLSearchParams(location.search), wanted = /\/en\/(index\.html)?$/.test(location.pathname) ? 'en' : query.get('lang') || navigator.language || 'ko';
const lang = wanted.toLowerCase().startsWith('ko') ? 'ko' : 'en', T = TEXT[lang];
const friend = /^\d{1,3}$/.test(query.get('n') || '') && +query.get('n') >= 10 ? +query.get('n') : 0;
const STAGES = [
  { size: 6, start: 16, goal: 23, rocks: [2, 15, 18, 26, 34], best: 4 },
  { size: 7, start: 3, goal: 5, rocks: [10, 14, 20, 22, 32, 38, 42, 47], best: 10 },
];
const STEP = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const KEYS = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', w: 'up', d: 'right', s: 'down', a: 'left' };
const $ = id => document.getElementById(id), board = $('board'), hero = $('hero'), face = hero.firstElementChild, done = $('done');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let stage, level = 0, at, moves, trail, busy = false, queued = null, over = false, quiet = false, round = 0;
document.documentElement.lang = lang; document.title = T.title;
for (const dir in STEP) new Image().src = `img/penguin-${dir}.png`;

let audio, bank;
// Real recordings, all CC0 (SOUNDS.txt): where each one starts and how long it is. A tick at .05 s shows how far decoding moved them.
const SOUNDS = {slide:[[0.1,0.5]],bump:[[0.68,0.33]],miss:[[1.09,0.5]],win:[[1.67,1.53]]}, turn = {};
const file = fetch(new URL('sounds.mp3', import.meta.url)).then(answer => answer.arrayBuffer()).catch(() => null);
function play(name) {
  if (quiet) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume();
    bank ||= file.then(data => audio.decodeAudioData(data)).then(buffer => { const data = buffer.getChannelData(0); let i = 0; while (i < buffer.sampleRate * .095 && Math.abs(data[i]) < .2) i++; return { buffer, shift: i / buffer.sampleRate - .05 }; });
    bank.then(({ buffer, shift }) => { const takes = SOUNDS[name], [from, long] = takes[turn[name] = ((turn[name] ?? -1) + 1) % takes.length], source = audio.createBufferSource(); source.buffer = buffer; source.connect(audio.destination); source.start(0, Math.max(0, from + shift), long); }).catch(() => {});
  } catch {}
}
const say = text => { $('say').textContent = text; };
const replay = (node, name) => { node.classList.remove(name); void node.offsetWidth; node.classList.add(name); };
const place = ms => { hero.style.transitionDuration = `${ms}ms`; hero.style.transform = `translate(${at % stage.size * 100}%,${Math.floor(at / stage.size) * 100}%)`; };
function status() { $('count').textContent = T.moves(moves); $('undo').disabled = $('again').disabled = !trail.length || over; }

function open(index) {
  level = index; stage = STAGES[index]; done.hidden = true; round++;
  const cells = $('cells'), n = stage.size; cells.replaceChildren(); cells.style.gridTemplate = `repeat(${n},1fr)/repeat(${n},1fr)`;
  hero.style.width = hero.style.height = `${100 / n}%`;
  for (let i = 0; i < n * n; i++) { const cell = document.createElement('i'), rock = stage.rocks.indexOf(i), art = i === stage.goal ? 'star' : rock >= 0 ? rock % 4 === 1 ? 'rock-awake' : 'rock' : ''; if (art) { cell.className = i === stage.goal ? 'goal' : 'rock'; cell.innerHTML = `<img src="img/${art}.svg" alt="" draggable="false">`; } cells.append(cell); }
  moves = 0; restart(); say(friend && index === 1 ? T.friend(friend) : T.start);
}
function restart() { at = stage.start; trail = []; over = busy = false; queued = null; hero.classList.remove('win', 'bump'); face.src = 'img/penguin-down.png'; place(0); status(); }

function push(dir) {
  if (over) return; if (busy) { queued = dir; return; }
  const n = stage.size, [dx, dy] = STEP[dir]; let x = at % n, y = Math.floor(at / n), far = 0, missed = false;
  face.src = `img/penguin-${dir}.png`;
  for (;;) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= n || b >= n || stage.rocks.includes(b * n + a)) break; if (y * n + x === stage.goal && far) missed = true; x = a; y = b; far++; }
  if (!far) { replay(hero, 'bump'); play('bump'); say(T.bump); return; }
  trail.push(at); at = y * n + x; moves++; busy = true; over = at === stage.goal; status();
  const ms = calm ? 60 : 90 + far * 48, now = round; place(ms); play('slide');
  setTimeout(() => {
    if (now !== round) return; busy = false;
    if (over) { win(now); return; }
    if (missed) { replay($('cells').children[stage.goal], 'miss'); play('miss'); }
    say(missed ? T.miss : moves >= 20 && moves % 10 === 0 ? T.long : T.slide);
    const next = queued; queued = null; if (next) push(next);
  }, ms);
}
function act(cls, text, run) { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = () => run(b); return b; }
function win(now) {
  hero.classList.add('win'); face.src = 'img/penguin-down.png'; play('win');
  setTimeout(() => {
    if (now !== round) return;
    const real = level === 1, count = moves, acts = $('acts'); acts.replaceChildren();
    done.querySelector('h2').textContent = real ? T.win(count) : T.warm;
    $('note').textContent = !real ? T.warmNote : count <= stage.best ? T.perfect : friend && count < friend ? T.beat(friend) : T.best(stage.best);
    if (!real) acts.append(act('main', T.next, () => open(1)));
    else {
      const more = document.createElement('p'), store = document.createElement('a');
      more.textContent = T.more; store.className = 'button'; store.textContent = T.store; store.rel = 'noopener'; store.target = '_blank';
      store.href = `https://play.google.com/store/apps/details?id=dev.starwood.promise&hl=${lang}&referrer=${encodeURIComponent('utm_source=icepuzzle&utm_medium=web')}`;
      const twin = document.createElement('a'); twin.className = 'also'; twin.textContent = T.twin; twin.href = `https://0gam-b.github.io/starwood-twin-cards/${lang === 'ko' ? '' : 'en/'}`; twin.rel = 'noopener'; twin.target = '_blank';
      acts.append(act('main', T.send, b => send(count, b)), act('', T.replay, () => open(1)), more, store, twin);
    }
    done.hidden = false; done.querySelector('h2').focus({ preventScroll: true });
  }, calm ? 100 : 1100);
}
async function send(count, button) {
  const link = new URL(lang === 'ko' ? './' : 'en/', new URL('./', document.baseURI)); link.searchParams.set('n', Math.min(count, 999));
  const text = T.share(count);
  if (navigator.share) { try { await navigator.share({ title: T.title, text, url: link.href }); return; } catch (error) { if (error.name === 'AbortError') return; } }
  const line = `${text}\n${link.href}`; let ok = false;
  try { await navigator.clipboard.writeText(line); ok = true; } catch { const area = document.createElement('textarea'); area.value = line; document.body.append(area); area.select(); try { ok = document.execCommand('copy'); } catch {} area.remove(); }
  if (ok) button.textContent = T.copied; else prompt(T.send, link.href);
}

// Slide a finger anywhere, or tap the side of the penguin you want to go to.
let touch = null;
$('app').addEventListener('pointerdown', event => { if (event.target.closest('button,a,#done') || event.button) return; touch = { id: event.pointerId, x: event.clientX, y: event.clientY, used: false }; });
const aim = (dx, dy) => Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up';
addEventListener('pointermove', event => { if (!touch || touch.id !== event.pointerId || touch.used) return; const dx = event.clientX - touch.x, dy = event.clientY - touch.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return; touch.used = true; push(aim(dx, dy)); });
addEventListener('pointerup', event => {
  if (!touch || touch.id !== event.pointerId) return; const { used } = touch; touch = null; if (used || !event.target.closest('#board')) return;
  const box = hero.getBoundingClientRect(), dx = event.clientX - box.x - box.width / 2, dy = event.clientY - box.y - box.height / 2;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > box.width / 2) push(aim(dx, dy));
});
addEventListener('pointercancel', () => { touch = null; });
addEventListener('keydown', event => { const dir = KEYS[event.key]; if (!dir || event.ctrlKey || event.metaKey || event.altKey || !done.hidden) return; event.preventDefault(); if (!event.repeat) push(dir); });
$('undo').onclick = () => { if (busy || over || !trail.length) return; at = trail.pop(); face.src = 'img/penguin-down.png'; place(120); status(); };
$('again').onclick = () => { if (over) return; round++; moves = 0; restart(); say(T.start); };
$('mute').onclick = () => { quiet = !quiet; paintMute(); };
function paintMute() { $('mute').setAttribute('aria-pressed', String(!quiet)); $('mute').setAttribute('aria-label', T.mute); $('mute').innerHTML = `<svg viewBox="0 0 12 12" shape-rendering="crispEdges" fill="#4b3a33"><path d="M1 4h2v4H1zM3 3h2v6H3zM5 1h1v10H5z"/>${quiet ? '<path d="M8 4h1v1H8zM10 4h1v1h-1zM9 5h1v2H9zM8 7h1v1H8zM10 7h1v1h-1z"/>' : '<path d="M7 4h1v4H7zM9 2h1v8H9z"/>'}</svg>`; }
$('title').textContent = T.title; $('undo').textContent = T.undo; $('again').textContent = T.again; board.setAttribute('aria-label', T.board); paintMute();
open(friend || query.has('real') ? 1 : 0);
