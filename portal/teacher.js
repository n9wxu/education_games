'use strict';
// Unified teacher interface, mounted at /teacher.
//   /teacher               → teacher.html
//   /teacher/api/*         → password-gated JSON API spanning all games
// Word data (lists/words/mastery/sessions) lives in one shared DB, so most
// endpoints hit the DB directly; live actions (kick, list-changed) fan out to
// the mounted game instances.
const express   = require('express');
const path      = require('path');
const bcrypt    = require('bcryptjs');
const Anthropic = require('@anthropic-ai/sdk');
const db        = require('../shared/db');

const WIZARD_MODEL = process.env.WIZARD_MODEL || 'claude-opus-4-8';

const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || 'teacher';

module.exports = function createTeacher(mounted) {
  const router = express.Router();
  const games  = Object.values(mounted);
  const spelling = ['spelling', 'sniper'].map(k => mounted[k]).filter(Boolean);

  const notifyListChanged = () => spelling.forEach(g => g.broadcast && g.broadcast('listChanged'));
  const kickEverywhere   = (id, reason) => games.forEach(g => g.kickPlayer && g.kickPlayer(id, reason));

  // Self-contained teacher.html under /teacher
  router.get('/', (req, res) => res.sendFile(path.join(__dirname, 'teacher.html')));
  router.use(express.json());

  // ─── Password gate for the API ──────────────────────────────────────────────
  router.use('/api', (req, res, next) => {
    const pw = req.headers['x-teacher-password'] || req.query.pw;
    if (pw !== TEACHER_PASSWORD) return res.status(403).json({ error: 'Forbidden' });
    next();
  });

  router.get('/api/verify', (req, res) => res.json({ ok: true }));

  // ─── Players (combined math + spelling view) ────────────────────────────────
  router.get('/api/players', (req, res) => {
    res.json(db.allPlayers().map(p => ({
      ...p,
      math:  db.getStats(p.id),
      focus: db.getFocusFacts(p.id),
      spellingMastery: db.allMastery(p.id),
    })));
  });

  router.delete('/api/players/:id', (req, res) => {
    const pid = Number(req.params.id);
    if (!pid) return res.status(400).json({ error: 'Bad id' });
    kickEverywhere(pid, 'Account removed by teacher');
    db.deletePlayer(pid);
    res.json({ ok: true });
  });

  router.post('/api/players/:id/reset-password', async (req, res) => {
    const pid = Number(req.params.id);
    const { newPassword } = req.body || {};
    if (!pid || !newPassword || String(newPassword).length < 4) return res.status(400).json({ error: 'Bad request' });
    db.resetPassword(pid, await bcrypt.hash(String(newPassword), 8));
    res.json({ ok: true });
  });

  // ─── Math: focus facts ──────────────────────────────────────────────────────
  router.get('/api/players/:id/focus', (req, res) => res.json(db.getFocusFacts(Number(req.params.id))));
  router.post('/api/players/:id/focus', (req, res) => {
    const pid = Number(req.params.id);
    if (!pid) return res.status(400).json({ error: 'Bad id' });
    db.setFocusFacts(pid, req.body?.facts || []);
    if (mounted.math && mounted.math.pushFocus) mounted.math.pushFocus(pid, db.getFocusFacts(pid));
    res.json({ ok: true });
  });

  // ─── Spelling: per-player mastery & recommendations ─────────────────────────
  router.get('/api/players/:id/mastery', (req, res) => res.json(db.masteryWithWords(Number(req.params.id))));
  router.get('/api/players/:id/recommendations', (req, res) => res.json(db.recommendations(Number(req.params.id))));

  // ─── Spelling: word lists ───────────────────────────────────────────────────
  router.get('/api/word-lists', (req, res) => {
    res.json(db.allLists().map(l => ({ ...l, words: db.wordsForList(l.id) })));
  });
  router.post('/api/word-lists', (req, res) => {
    const { name, grade_level } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Name required' });
    res.json({ id: db.createList(name, grade_level || 1) });
  });
  router.post('/api/word-lists/:id/activate', (req, res) => {
    db.toggleListActive(Number(req.params.id), (req.body || {}).active !== false);
    notifyListChanged();
    res.json({ ok: true });
  });
  router.patch('/api/word-lists/:id', (req, res) => {
    const id = Number(req.params.id);
    const list = db.getList(id);
    if (!list) return res.status(404).json({ error: 'List not found' });
    const { name, grade_level } = req.body || {};
    const newName = String(name ?? list.name).trim();
    const newGrade = Number(grade_level ?? list.grade_level) || list.grade_level;
    if (!newName) return res.status(400).json({ error: 'Name required' });
    db.updateList(id, newName, newGrade);
    if (newGrade !== list.grade_level) {
      // Words carry their own grade (it drives misspelling difficulty); keep them in step with the list.
      const { buildVariantPool } = require('../games/spelling-invaders/misspeller');
      for (const w of db.wordsForList(id)) db.setWordGrade(w.id, newGrade, buildVariantPool(w.word, newGrade));
    }
    notifyListChanged();
    res.json({ ok: true });
  });
  router.delete('/api/word-lists/:id', (req, res) => {
    db.deleteList(Number(req.params.id));
    notifyListChanged();
    res.json({ ok: true });
  });
  router.post('/api/word-lists/:id/words', (req, res) => {
    const { word, grade_level } = req.body || {};
    if (!word) return res.status(400).json({ error: 'Word required' });
    const { buildVariantPool } = require('../games/spelling-invaders/misspeller');
    const variants = buildVariantPool(word, grade_level || 1);
    const wid = db.addWord(Number(req.params.id), word, grade_level || 1, variants);
    res.json({ id: wid, word: String(word).toLowerCase(), variants });
  });
  router.delete('/api/word-lists/:listId/words/:wordId', (req, res) => {
    db.deactivateWord(Number(req.params.wordId));
    res.json({ ok: true });
  });

  // ─── Typing Train: per-student progress ─────────────────────────────────────
  router.get('/api/players/:id/typing', (req, res) => {
    const pid = Number(req.params.id);
    res.json({
      progress:   db.typGetProgress(pid),
      keyStats:   db.typGetKeyStats(pid),
      recentLaps: db.typRecentLaps(pid),
    });
  });

  // ─── Typing Train: story library ────────────────────────────────────────────
  router.get('/api/typing-stories', (req, res) => res.json(db.typAllStories()));
  router.post('/api/typing-stories', (req, res) => {
    const { title, author, grade_level, body } = req.body || {};
    if (!title || !body) return res.status(400).json({ error: 'Title and text are required' });
    res.json({ id: db.typAddStory(String(title).slice(0, 200), author || null, 'teacher', grade_level || 3, String(body), false) });
  });
  router.post('/api/typing-stories/:id/activate', (req, res) => {
    db.typToggleStory(Number(req.params.id), (req.body || {}).active !== false);
    res.json({ ok: true });
  });
  router.delete('/api/typing-stories/:id', (req, res) => {
    db.typDeleteStory(Number(req.params.id));
    res.json({ ok: true });
  });

  // ─── Game Wizard: AI helper key ─────────────────────────────────────────────
  // Stored in the DB (dashboard is password-gated); never returned to the client.
  // A key in the server environment takes precedence and can't be edited here.
  router.get('/api/ai-key', (req, res) => {
    const envKey = !!process.env.ANTHROPIC_API_KEY;
    const dbKey  = !!db.getSetting('anthropic_api_key');
    res.json({ set: envKey || dbKey, source: envKey ? 'env' : (dbKey ? 'db' : 'none'), editable: !envKey, model: WIZARD_MODEL });
  });
  router.post('/api/ai-key', async (req, res) => {
    if (process.env.ANTHROPIC_API_KEY) return res.status(409).json({ error: 'A key is already set in the server environment; change it there.' });
    const key = (req.body || {}).key;
    if (!key || typeof key !== 'string' || key.trim().length < 20) return res.status(400).json({ error: 'That does not look like an API key.' });
    try {
      await new Anthropic({ apiKey: key.trim() }).models.retrieve(WIZARD_MODEL);   // validates auth cheaply
    } catch (e) {
      return res.status(400).json({ error: 'The key was rejected: ' + String(e.message || 'invalid').slice(0, 140) });
    }
    db.setSetting('anthropic_api_key', key.trim());
    res.json({ ok: true });
  });
  router.delete('/api/ai-key', (req, res) => { db.delSetting('anthropic_api_key'); res.json({ ok: true }); });

  // ─── Game Wizard: requests kids submitted ───────────────────────────────────
  router.get('/api/game-requests', (req, res) => res.json(db.gameReqAll()));
  router.get('/api/game-requests/:id', (req, res) => {
    const r = db.gameReqGet(Number(req.params.id));
    if (!r) return res.status(404).json({ error: 'Not found' });
    res.json(r);
  });
  router.post('/api/game-requests/:id/status', (req, res) => {
    const ok = ['submitted', 'approved', 'rejected', 'building', 'done'];
    const s = (req.body || {}).status;
    if (!ok.includes(s)) return res.status(400).json({ error: 'Bad status' });
    db.gameReqSetStatus(Number(req.params.id), s);
    res.json({ ok: true });
  });
  router.delete('/api/game-requests/:id', (req, res) => { db.gameReqDelete(Number(req.params.id)); res.json({ ok: true }); });

  // ─── Skate 'n' Add ──────────────────────────────────────────────────────────
  router.get('/api/skate', (req, res) => res.json(db.skateAll()));
  router.get('/api/skate/:id/facts', (req, res) => res.json(db.skateFacts(Number(req.params.id))));

  // ─── Rocket Read ────────────────────────────────────────────────────────────
  router.get('/api/reading', (req, res) => res.json(db.readingAll()));

  // ─── Newer games (shared arcade stats) ──────────────────────────────────────
  router.get('/api/arcade/:game', (req, res) => res.json(db.arcadeAll(req.params.game)));

  // ─── Spelling: recent sessions ──────────────────────────────────────────────
  router.get('/api/sessions', (req, res) => res.json(db.allSessions()));

  // ─── Live snapshot across all games ─────────────────────────────────────────
  router.get('/api/live', (req, res) => {
    const live = {};
    for (const [key, g] of Object.entries(mounted)) live[key] = g.getLive ? g.getLive() : null;
    res.json(live);
  });

  return router;
};
