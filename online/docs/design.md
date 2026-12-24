# The online games: design

Math Gator, Spelling Invaders and Spelling Sniper for games.julicher.net. The family server's versions in
`../games` keep accounts and a teacher page. These have no server of their own: a browser runs the game.

## Who runs the game

The Meetpoint relay only passes messages (`docs/network-games.md` in the julicher-games repository), so one
player's browser is the host. It runs the rules (`rules.js`) ten times a second and sends everyone a view to
draw. The others send what they do. A game alone is the same room without a relay.

- Every second the host also sends the whole game state. When the host leaves, or its browser goes quiet for
  four seconds, the relay names another player as host and that player carries on from the last snapshot.
- A dropped player's place and score are kept for 45 seconds. Nothing is thrown at them and they lose no
  lives meanwhile. A player is known by an id kept in their browser tab.
- If everyone is cut off at once, the first one back reopens the room under its old code.
- `rules.js` never reads a clock and never touches the page: time arrives as milliseconds passed to `step`,
  so a new host needs nothing but the state.

Change `version` in a game's `main.js` whenever two builds would play or talk differently.

## What stays on the player's device

Best runs, results per number and mastered words are in the browser's local storage. The host never sees
them; a player brings along only the twelve words they are studying. A word is mastered as on the family
server: ten times let fall correctly, three times rescued or spelled, and the last five in a row right.

## Words

`npm run words -- <dictionary>` rebuilds `web/spelling/words.json` from the family server's lists and
misspelling rules. Give it a dictionary with plurals and verb endings, such as Debian's `american-english`.
It leaves out real words and rude ones; a test checks that no misspelling is itself a listed word.

## Music

The spelling games play the family server's tracker modules, one at a time in random order. `tracker.js` is
a worker that renders them with libopenmpt; `band.js` queues the sound ahead of the audio clock. The modules
belong to their composers, named in `web/spelling/tracks.js` and in each game's menu, and are not covered by
this repository's license. `tools/dist.mjs` copies them from `../shared/audio`.
