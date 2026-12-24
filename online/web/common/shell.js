import { Room } from './room.js';
import { element, escapeHtml, show } from './markup.js';
import { openSiteFrame } from './site-frame.js';
import { recall, remember } from './storage.js';
import { reloadIfOutdated } from './update.js';

const NAME_KEY = 'player-name';
const ROOM_REFRESH_MS = 4000;
const UPDATE_CHECK_MS = 30000;
const TROUBLE = {
  unreachable: 'The game server can\'t be reached. You can still play alone.',
  'no-room': 'There is no game with that code. It may have ended.',
  away: 'Everyone in that game has lost their connection. Try again in a moment.',
  full: 'That game is full.',
  'too-many-rooms': 'Too many games are open from your internet connection. Close one first, or join it.',
  kicked: 'You were removed from the game.',
  idle: 'The game closed because nothing happened for a while.',
  'too old': 'That game had been open for a very long time, so it closed. Start a new one.',
};
const explain = why => TROUBLE[why] ?? `The game could not be opened (${why}).`;

// Password managers take a name beside a code for a sign-in form. They leave search boxes alone.
const NOT_A_SIGN_IN = 'type="search" autocomplete="off" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"';

const MENU = ({ title, lead, help }) => `
  <div class="sheet">
    <h1>${title}</h1>
    <p class="lead">${lead}</p>
    <label class="field">Your name <input id="name" name="gamer" ${NOT_A_SIGN_IN} maxlength="12" spellcheck="false" placeholder="Player"></label>
    <div id="extras"></div>
    <div class="choices">
      <button id="alone" class="primary">Play alone</button>
      <button id="host-public">Host an open game</button>
      <button id="host-private">Host a private game</button>
    </div>
    <form id="join-form" class="field" role="search" autocomplete="off">
      <label>Friend's game <input id="join-room" name="room" ${NOT_A_SIGN_IN} maxlength="6" placeholder="ABC123" autocapitalize="characters" spellcheck="false"></label>
      <button>Join</button>
    </form>
    <p id="menu-message" class="message" role="alert"></p>
    <h2>Open games</h2>
    <ul id="rooms" class="list"></ul>
    <details open><summary>How to play</summary><ul>${help.map(line => `<li>${line}</li>`).join('')}</ul></details>
    <a id="all-games" href="../../">All games</a>
  </div>`;

const GAME_BAR = `
  <span id="bar-status"></span>
  <button id="fullscreen" aria-label="Full screen">⛶</button>
  <button id="leave">Leave</button>`;

// Kept per tab, so reloading returns you to your place while two tabs can be two players.
function playerId() {
  let id = sessionStorage.getItem('player-id');
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('player-id', id);
  }
  return id;
}

function fitStage({ width, height }) {
  const { clientWidth, clientHeight } = element('area');
  const scale = Math.min(clientWidth / width, clientHeight / height);
  Object.assign(element('stage').style, {
    width: `${width}px`, height: `${height}px`,
    transform: `scale(${scale})`,
    left: `${(clientWidth - width * scale) / 2}px`, top: `${(clientHeight - height * scale) / 2}px`,
  });
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

// The menu, the bar above the game and the comings and goings, the same for every game. `stage` draws the
// game itself: enter(room), view(view), news(item) and exit().
export async function startShell({ game, menu, profile, stage }) {
  let room = null;
  let isOpening = false;
  const isIdleAtMenu = () => room === null && !isOpening;

  element('menu').innerHTML = MENU({ title: game.title, ...menu });
  element('bar').innerHTML = GAME_BAR;
  const extras = element('menu-extras');
  if (extras) element('extras').append(extras.content);
  const siteFrame = await openSiteFrame({ game: game.title, beforeLeaving: () => room?.leave(), fallbackLink: element('all-games') });

  const options = () => ({ game, player: { id: playerId(), name: element('name').value.trim(), profile: profile() } });

  function showMenu(message = '') {
    room = null;
    stage.exit();
    siteFrame.leaveChat();
    siteFrame.show();
    history.replaceState(null, '', location.pathname);
    element('menu-message').textContent = message;
    element('menu').hidden = false;
    element('game').hidden = true;
    menu.onShow?.();
    refreshRooms();
  }

  async function open(opening) {
    if (isOpening) return;
    isOpening = true;
    element('menu-message').textContent = 'Opening…';
    try {
      play(await opening());
    } catch (error) {
      showMenu(explain(error.message));
    } finally {
      isOpening = false;
    }
  }

  function play(opened) {
    room = opened
      .on('view', view => showView(view))
      .on('news', item => stage.news(item))
      .on('connection', connected => { element('connection').hidden = connected; })
      .on('ended', why => showMenu(explain(why)));
    if (room.code) history.replaceState(null, '', `#${room.code}`);
    element('connection').hidden = true;
    element('menu').hidden = true;
    element('game').hidden = false;
    siteFrame.hide();
    fitStage(stage.size);
    stage.enter(room);
  }

  function showView(view) {
    const names = room.playerCount === 1 ? 'just you so far' : `${room.playerCount} players`;
    show(element('bar-status'), room.code
      ? `Code <span class="code">${escapeHtml(room.code)}</span>, ${names}`
      : 'Playing alone');
    if (room.code) siteFrame.joinChat({ code: room.code, name: nameIn(view) });
    stage.view(view);
  }

  // The host gives a second player of the same name a number.
  const nameIn = view => (view.players ?? view.ships).find(({ id }) => id === room.me.id)?.name ?? room.me.name;

  function leave() {
    room?.leave();
    showMenu();
    updateFromMenu();
  }

  async function refreshRooms() {
    if (element('menu').hidden) return;
    const rooms = await fetch(`/v1/apps/${game.app}/${game.version}/rooms`)
      .then(reply => (reply.ok ? reply.json() : []), () => []);
    show(element('rooms'), rooms.map(roomRow).join('') || '<li>No open games right now.</li>');
  }

  function roomRow({ room: id, name, info }) {
    const players = Number(info?.players) || 1;
    const isFull = players >= game.capacity;
    return `<li><span class="grow">${escapeHtml(name)}, ${players} of ${game.capacity} players</span>
      <button data-room="${escapeHtml(id)}" ${isFull ? 'disabled' : ''}>${isFull ? 'Full' : 'Join'}</button></li>`;
  }

  const updateFromMenu = () => isIdleAtMenu() && reloadIfOutdated(isIdleAtMenu);

  element('alone').addEventListener('click', () => open(async () => Room.alone(options())));
  element('host-public').addEventListener('click', () => open(() => Room.host(options(), true)));
  element('host-private').addEventListener('click', () => open(() => Room.host(options(), false)));
  element('join-form').addEventListener('submit', event => {
    event.preventDefault();
    const code = element('join-room').value.trim().toUpperCase();
    if (code) open(() => Room.join(options(), { code }));
  });
  element('rooms').addEventListener('click', ({ target }) => {
    const id = target.closest('button')?.dataset.room;
    if (id) open(() => Room.join(options(), { room: id }));
  });
  element('name').addEventListener('input', ({ target }) => remember(NAME_KEY, target.value));
  element('fullscreen').addEventListener('click', toggleFullscreen);
  element('leave').addEventListener('click', leave);
  new ResizeObserver(() => fitStage(stage.size)).observe(element('area'));
  document.addEventListener('gesturestart', event => event.preventDefault());
  new Worker(new URL('./metronome.js', import.meta.url)).onmessage = () => room?.beat();
  setInterval(refreshRooms, ROOM_REFRESH_MS);
  setInterval(updateFromMenu, UPDATE_CHECK_MS);

  element('name').value = recall(NAME_KEY, '');
  const invitedTo = location.hash.slice(1).toUpperCase();
  showMenu();
  if (invitedTo) {
    element('join-room').value = invitedTo;
    if (element('name').value) open(() => Room.join(options(), { code: invitedTo }));
  }
}
