import { element } from '../common/markup.js';
import { Cockpit } from '../spelling/cockpit.js';
import { CAPACITY } from '../spelling/falling.js';
import { sounds } from '../spelling/sound.js';
import * as rules from './rules.js';

const GAME = { app: 'spelling-sniper', version: '1', title: 'Spelling Sniper', capacity: CAPACITY, rules };
const MENU = {
  lead: 'Shoot the misspelled words, then spell them right.',
  help: [
    'Shoot a <b>misspelled</b> word. The game freezes for everyone while you type the correct spelling.',
    'Get it right to score. Get it wrong and the word keeps falling. You have 20 seconds.',
    'Let words that are spelled right fall past.',
    'A misspelled word of your color that reaches the bottom costs a life.',
    'Move with the arrow keys or A and D, and fire with Space or the up arrow. Or tap a word to aim and fire.',
    'P or Escape pauses the game for everyone.',
    'Up to eight players. Join a game at any time with its code.',
  ],
};

const news = cockpit => ({
  spelled: ({ word, points, by, name }) => {
    sounds.spelled();
    cockpit.effects.caption(`${cockpit.isMe(by) ? 'Yes' : name}: ${word}, +${points}`, '#44dd88', 260);
    if (cockpit.isMe(by)) cockpit.celebrateHere('#44dd88');
  },
  misspelled: ({ word, answer, by, name }) => {
    sounds.wrong();
    cockpit.effects.shake(150);
    cockpit.effects.caption(cockpit.isMe(by) ? `Not "${answer}". It is spelled ${word}` : `${name} is still working on ${word}`, '#ff9944', 260);
  },
  badShot: ({ text, by, name }) => {
    const isMine = cockpit.isMe(by);
    if (isMine) sounds.oops();
    cockpit.effects.caption(isMine ? `"${text}" is spelled right. Let it fall!` : `${name} shot a correct word`, '#ffaa00');
  },
  gotAway: ({ word, text }) => {
    sounds.lifeLost();
    cockpit.effects.shake(170);
    cockpit.effects.caption(`"${text}" got away. It is spelled ${word}`, '#ff6677', 500);
  },
  outOfTime: () => cockpit.effects.caption('Out of time!', '#ffaa00', 300),
});

function onView(cockpit, { spelling, pausedBy }) {
  const isMine = spelling !== null && cockpit.isMe(spelling.by);
  showSpellForm(isMine ? spelling : null);
  element('freeze-cover').hidden = spelling === null || isMine;
  if (spelling) element('freeze-text').textContent = `${spelling.name} is spelling a word…`;
  element('pause-cover').hidden = pausedBy === null;
  if (pausedBy) element('pause-text').textContent = `${pausedBy.name} paused the game.`;
  element('pause').textContent = pausedBy ? '▶' : '⏸';
}

function showSpellForm(spelling) {
  const form = element('spell-form');
  const isOpening = spelling !== null && form.hidden;
  form.hidden = spelling === null;
  if (spelling) element('spell-clock').textContent = `${spelling.left} seconds`;
  if (!isOpening) return;
  element('spell-word').textContent = spelling.text;
  element('spell-answer').value = '';
  element('spell-answer').focus();
  cockpit.held.clear();
  cockpit.bullets.clear();
  sounds.caught();
}

const togglePause = ours => ours.act({ act: ours.view?.pausedBy ? 'resume' : 'pause' });

const cockpit = new Cockpit({
  game: GAME, menu: MENU, fallSpeed: rules.FALL_SPEED, news, onView,
  onEnter: () => { element('spell-form').hidden = true; },
  keys: ours => ({ p: () => togglePause(ours), escape: () => togglePause(ours) }),
});
element('spell-form').addEventListener('submit', event => {
  event.preventDefault();
  const answer = element('spell-answer').value.trim();
  if (answer) cockpit.act({ act: 'spell', answer });
});
element('pause').addEventListener('click', () => togglePause(cockpit));
cockpit.start();
