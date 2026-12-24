import { recall, remember } from '../common/storage.js';
import { WORDS, lookUp } from './words.js';

export const STUDY_SIZE = 12;
const STORAGE_KEY = 'spelling-progress';
const blank = () => ({ passed: 0, spelled: 0, streak: 0, mastered: false, seenAt: 0 });
const isMastered = ({ passed, spelled, streak, mastered }) => mastered || (passed >= 10 && spelled >= 3 && streak >= 5);

// What this player has learned, kept on their own device and shared by both spelling games.
export class Progress {
  constructor(records = recall(STORAGE_KEY, {})) { this.records = records; }

  // Returns true when the word has just been mastered.
  note(word, outcome) {
    const record = this.records[word] ??= blank();
    record.seenAt = Date.now();
    if (outcome === 'missed') record.streak = 0;
    else {
      record[outcome]++;
      record.streak++;
    }
    const wasMastered = record.mastered;
    record.mastered = isMastered(record);
    remember(STORAGE_KEY, this.records);
    return record.mastered && !wasMastered;
  }

  get masteredWords() { return Object.keys(this.records).filter(word => this.records[word].mastered && lookUp(word)); }

  studyList(fromLevel) {
    return WORDS.filter(({ word, grade }) => grade >= fromLevel && !this.records[word]?.mastered)
      .slice(0, STUDY_SIZE).map(({ word }) => word);
  }

  wordToReview() {
    return this.masteredWords.sort((a, b) => this.records[a].seenAt - this.records[b].seenAt)[0] ?? null;
  }

  summary() {
    const levels = new Map();
    for (const { word, grade } of WORDS) {
      const level = levels.get(grade) ?? { grade, total: 0, mastered: 0 };
      level.total++;
      if (this.records[word]?.mastered) level.mastered++;
      levels.set(grade, level);
    }
    return [...levels.values()];
  }
}
