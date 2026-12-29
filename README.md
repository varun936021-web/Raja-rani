# Raja Rani

A real-time, five-player browser game of hidden characters, based on the traditional paper-chit game.

## Run it

Needs Node.js 20 or newer. There is nothing to install.

    node server/index.js

Open http://localhost:3000. The console also prints an address for phones on the same Wi-Fi.
If phones cannot connect, allow Node.js through Windows Firewall on private networks.
Set `PORT` to use another port. Run the tests with `node --test`.

To play over the internet, run it on any host that supports a long-lived Node process and WebSockets, behind HTTPS.
Rooms live in memory, so run a single instance; a restart closes all rooms.

## Rules as implemented

- Raja finds Rani (1,000), Rani finds Manthiri (800), Manthiri finds Police (600), Police catches Thirudan (300 and 0).
- A wrong guess swaps the two characters. The new holder searches.
- Whoever holds a character when its correct guess is made gets the points. That character is then settled and cannot be chosen again.
- A player has 60 seconds to choose. If time runs out, or they disconnect for 15 seconds, the server chooses for them.
- The next round starts when all five players press Play again.

Bots can fill empty seats, so you can try the game alone. They only use what their own seat has seen.

A player who enters the name **Varun** (any letter case) can press the **Insert** key to show or hide every other
player's character. There is no on-screen button. Other players are not told. Change `SEER_NAME` in `server/game.js` to use another name.

## Layout

| Path | Purpose |
|---|---|
| `server/game.js` | All rules, timing, scoring, and `viewFor()`, which decides what each player may see |
| `server/index.js`, `server/ws.js` | Static files, rooms, reconnection, WebSocket protocol |
| `public/js/main.js` | Screens and input, drawn from server state |
| `public/js/stage.js` | 3D palace, camera, animations |
| `public/js/dolls.js` | The five characters and card portraits, built in code |
| `public/js/audio.js` | Music and sound effects, synthesised in code |
| `test/` | Rules and secrecy tests, plus five live clients on a real server |

Turn lengths and animation times are in `TIMING` at the top of `server/game.js`.
Three.js (MIT) is bundled in `public/vendor`. The Arima and Catamaran fonts load from Google Fonts, with system fallbacks.
