# Online editions

Browser builds of Math Gator, Spelling Invaders and Spelling Sniper for games.julicher.net, played alone or
together through the site's relay. How they work: [docs/design.md](docs/design.md).

    npm test                          # needs a checkout of julicher-games with its relay installed (SITE_FOLDER)
    tools/play.sh spelling-sniper     # http://localhost:8093/play/spelling-sniper/ with a private relay
    npm run dist                      # dist/<game>/, ready to zip

`tools/art.py` remakes Math Gator's web-sized pictures from `../games/math/public/assets`.
