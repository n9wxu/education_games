import { recall, remember } from '../common/storage.js';

const RECORD_KEY = 'math-gator-record';
const LISTED_RUNS = 10;
export const OPERATIONS = { addition: '+', subtraction: '−', multiplication: '×', division: '÷' };

const blankTally = () => ({ right: 0, wrong: 0 });
const add = (tallies, key, count) => { (tallies[key] ??= blankTally())[count]++; };

// This device's best runs, and how the player does with each kind of sum and each number in it.
export class Scores {
  constructor() { this.record = recall(RECORD_KEY, { runs: [], operations: {}, facts: {} }); }

  save() { remember(RECORD_KEY, this.record); }

  note(operation, operands, count) {
    add(this.record.operations, operation, count);
    for (const operand of new Set(operands)) add(this.record.facts, `${operation} ${operand}`, count);
    this.save();
  }

  finishRun(run) {
    this.record.runs = [...this.record.runs, { ...run, date: new Date().toLocaleDateString() }]
      .sort((a, b) => b.score - a.score).slice(0, LISTED_RUNS);
    this.save();
  }

  get runs() { return this.record.runs; }
  operation(name) { return this.record.operations[name] ?? blankTally(); }
  fact(operation, operand) { return this.record.facts[`${operation} ${operand}`] ?? blankTally(); }
}

const PAGES = [overview, ...Object.keys(OPERATIONS).map(operation => scores => factPage(scores, operation))];
export const statsPage = (scores, turn) => PAGES[turn % PAGES.length](scores);

function percentage({ right, wrong }) { return right + wrong === 0 ? null : Math.round(100 * right / (right + wrong)); }

function overview(scores) {
  const best = scores.runs[0]?.score ?? 0;
  const operations = Object.entries(OPERATIONS).map(([operation, sign]) => {
    const { right, wrong } = scores.operation(operation);
    return `<span><b>${sign}</b> ${right} of ${right + wrong} right</span>`;
  });
  return [`<span><b>Best score</b> ${best}</span>`, ...operations].join('');
}

function factPage(scores, operation) {
  const facts = Array.from({ length: 13 }, (_, operand) => {
    const percent = percentage(scores.fact(operation, operand));
    return `<span class="fact"><i style="background:${colorFor(percent)}">${percent === null ? '–' : `${percent}%`}</i>${operand}</span>`;
  });
  return `<b style="font-size:24px">${OPERATIONS[operation]}</b>${facts.join('')}`;
}

function colorFor(percent) {
  if (percent === null) return '#444';
  if (percent >= 80) return '#1f8a3b';
  if (percent >= 60) return '#8f7c00';
  return percent >= 40 ? '#b85c00' : '#cc2200';
}
