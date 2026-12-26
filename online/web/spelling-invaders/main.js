import { element } from '../common/markup.js';
import { Cockpit } from '../spelling/cockpit.js';
import { CAPACITY } from '../spelling/falling.js';
import { sounds } from '../spelling/sound.js';
import * as rules from './rules.js';

const GAME = { app: 'spelling-invaders', version: '1', title: 'Spelling Invaders', capacity: CAPACITY, rules };
const MENU = {
  lead: 'Rescue the words that are spelled right. Let the misspelled ones fall.',
  help: [
    'Shoot a word that is spelled <b>right</b> to rescue it. Shooting a misspelled word costs a life.',
    'Words in your color are yours. Letting one that is spelled right fall past you costs a life.',
    'You can rescue other players\' words for half the points, but a new misspelling falls for you, and taking one its owner is lined up under is a foul.',
    'Move with the arrow keys or A and D, and fire with Space or the up arrow. Or tap a word to aim and fire.',
    'A bomb (B) clears every misspelling. You start with one and earn another for each word you master.',
    'P calls a 15-second timeout. You have three.',
    'Up to eight players. Join a game at any time with its code.',
  ],
};

const news = cockpit => ({
  rescued: ({ word, points, by, name, wasStolen }) => {
    const { effects } = cockpit;
    if (!cockpit.isMe(by)) return effects.caption(`${name}: +${points} ${word}`, '#44cc88', 140 + Math.random() * 120);
    sounds.rescue();
    effects.caption(`Rescued ${word}! +${points}`, '#44ff88', 460, cockpit.x);
    if (wasStolen) effects.caption('Not yours: here comes a misspelling', '#ffaa00', 380);
  },
  wrongShot: ({ text, by }) => {
    if (cockpit.isMe(by)) sounds.wrong();
    cockpit.effects.caption(`"${text}" is a misspelling!`, '#ff6644');
    cockpit.effects.shake(150);
  },
  missed: ({ word, owner }) => {
    if (cockpit.isMe(owner)) sounds.oops();
    cockpit.effects.caption(`Missed: ${word}`, '#ff9944', 500);
  },
  foul: ({ name }) => cockpit.effects.caption(`FOUL! ${name} took a claimed word`, '#ffaa00', 240),
  bombed: ({ name, color, places }) => {
    for (const { x, y } of places) cockpit.effects.burst(x, y, color);
    cockpit.effects.caption(`${name}: SUPER BOMB!`, '#ffaa00');
    cockpit.effects.shake(250);
    sounds.bomb();
  },
});

function onView(cockpit, { timeout }) {
  element('pause-cover').hidden = timeout === null;
  if (timeout) element('pause-text').textContent = `${timeout.name} called a timeout. Back in ${timeout.left}.`;
  const { bombs = 0, timeouts = 0 } = cockpit.me ?? {};
  const isMyTimeout = timeout !== null && cockpit.isMe(timeout.by);
  element('bomb').textContent = `💣 ${bombs}`;
  element('bomb').disabled = bombs === 0;
  element('pause').textContent = isMyTimeout ? '▶' : `⏸ ${timeouts}`;
  element('pause').disabled = !isMyTimeout && (timeout !== null || timeouts === 0);
}

const dropBomb = cockpit => cockpit.act({ act: 'bomb' });
const togglePause = cockpit => cockpit.act({ act: cockpit.view?.timeout ? 'resume' : 'pause' });

const cockpit = new Cockpit({
  game: GAME, menu: MENU, fallSpeed: rules.FALL_SPEED, news, onView,
  keys: ours => ({ b: () => dropBomb(ours), p: () => togglePause(ours), escape: () => togglePause(ours) }),
});
element('bomb').addEventListener('click', () => dropBomb(cockpit));
element('pause').addEventListener('click', () => togglePause(cockpit));
cockpit.start();
