# WebSocket Deliverable Plan

Goal: replace the fake Live Standings feed with a real WebSocket connection, so when anyone finishes a round, every open Leaderboard updates right away. This is what the README's Technologies section promises: "Realtime broadcast of leaderboard updates as players finish rounds".

Rubric items:
- **Backend listens for WebSocket connection**
- **Frontend makes WebSocket connection**
- **Data sent over WebSocket connection**
- **WebSocket data displayed**
- **Application is fully functional**

## Where things stand now

The live feed is mocked in `src/services/gameNotifier.js`:

| Piece | What it does now | Becomes |
| --- | --- | --- |
| `GameNotifier.addHandler` / `removeHandler` | Starts and stops a `setTimeout` chain that makes up rounds for the 7 seed players | Listens to a real WebSocket |
| `makeFakeRound()` / `FAKE_PLAYERS` | Fake rounds, shown in the feed and merged into the table but never saved | **Removed** (see decision 1) |
| `GameNotifier.broadcastEvent(...)` in `game.jsx` | The browser announces its own round, but only to itself | **Removed.** The server announces the round after saving it |
| `leaderboard.jsx` | Merges live rounds into the table and lists them in the feed | Mostly unchanged. Gets a connection status, an online count, and "started a round" events |

The public shape of `GameNotifier` (`addHandler`, `removeHandler`, `getRecentEvents`) stays the same, so the Leaderboard needs very few changes.

| File | Change |
| --- | --- |
| `service/peerProxy.js` | **New.** Owns the WebSocket server: accepting connections on `/ws`, figuring out who each one is, heartbeats, and `broadcast()`. Same split as Simon. |
| `service/index.js` | Starts `peerProxy` after `app.listen`. `POST /api/score` calls `broadcast()` after saving. Shutdown closes the sockets too. |
| `service/database.js` | `getRecentRounds()` for the feed's history (step 6) and an index for it. |
| `vite.config.mjs` | Proxies `/ws` to port 4000 with `ws: true`. |
| `src/services/gameNotifier.js` | Rewritten around a real `WebSocket`, with reconnecting. |
| `src/game/game.jsx` | Stops broadcasting rounds itself. Sends "round started" (step 12). |
| `src/leaderboard/leaderboard.jsx` | Status indicator, online count, new event type. |

## How it differs from Simon

| Simon | EarShot | Why |
| --- | --- | --- |
| The server relays whatever any browser sends to every other browser | **The server sends round results itself**, after `POST /api/score` saves them, using the score it computed | Otherwise anyone could open the browser console and announce a fake 1000-point round. Same idea as server-side scoring in the Service deliverable. |
| Doesn't know who is on the other end of a socket | Reads the auth cookie during the handshake and looks up the user | Messages a browser sends can be labeled with the real name, so nobody can pose as another player |
| Accepts upgrades on any path | Only `/ws`; anything else is refused | Keeps the URL space tidy, the same reason the API lives under `/api` |
| No limit on incoming messages | `maxPayload` limit, JSON parsed inside `try/catch`, unknown types ignored, simple rate limit | A bad message can't crash the server or spam everyone |
| Connects once and never reconnects | Reconnects with backoff, shows "Live" / "Reconnecting…", reloads the table after reconnecting | A redeploy or Wi-Fi blip shouldn't leave the page silently dead |
| `removeHandler` has a bug (`filter` result is thrown away) | Fixed (our current mock already does this correctly) | |
| The heartbeat `setInterval` is never cleared | Cleared on shutdown, along with closing every socket | So `pm2 restart` still shuts down cleanly (DB step 11) |

## Messages

Every message is JSON: `{ type, value, time }`.

| Type | Direction | `value` | When |
| --- | --- | --- | --- |
| `history` | server → one browser | the 10 most recent rounds | Right after it connects, so the feed isn't empty |
| `roundFinished` | server → everyone | `{ name, score, accuracy, avgTimeMs, date }` | After `POST /api/score` saves a round |
| `presence` | server → everyone | `{ online: 3 }` | Whenever someone connects or disconnects |
| `roundStarted` | browser → server, then server → everyone else | `{ name }` (name added by the server) | A logged-in player starts a round |

`_id`, `tones`, tokens, and password hashes are never sent over the socket.

---

## Step-by-step

There is one commit per step, 16 in all, which covers the 12-commit goal. Each step ends with something you can test.

### Step 0: Commit this plan
- [x] Commit `websocket-plan.md`. (`explanations/websocket-explanations.md` is created too, but the folder is gitignored.)

### Step 1: Backend listens on `/ws`
- [x] `npm install ws` in `service/`. (Got `ws@8.23.1`.)
- [x] `service/peerProxy.js`: `new WebSocketServer({ noServer: true })`, and an `upgrade` handler on the HTTP server that only accepts `/ws` (anything else gets its socket destroyed). Log each connect and disconnect. (Also an `error` listener on each socket, so a socket error can't crash the server.)
- [x] `index.js`: call `peerProxy(httpServer)` right after `app.listen`.
- [x] Test (scripted, using `ws` as a client): connecting to `ws://localhost:4000/ws` opens. `/other` is refused. Normal `/api` requests still work. (6/6 passed, on port 4100 with `--dev`. `/ws?x=1` opens too, and `/api/health` refuses an upgrade.)

### Step 2: Vite proxies the WebSocket in dev
- [x] `vite.config.mjs`: add `'/ws': { target: 'ws://localhost:4000', ws: true }`.
- [x] Test: with `npm run dev` (service) and `npm run dev` (Vite) running, a socket to `ws://localhost:5173/ws` reaches the backend (the backend logs the connection). (3/3 passed: the socket opens through Vite, `/api` still proxies, and the app still loads.)

### Step 3: Heartbeat and clean shutdown
- [x] Ping every client every 10 s; one that didn't answer the last ping gets `terminate()`d (a laptop that went to sleep never says goodbye).
- [x] `peerProxy` returns a `close()` that clears the interval and closes every socket. `shutdown()` in `index.js` calls it before `httpServer.close()`. Otherwise an open WebSocket could keep the server from closing. (Each socket gets a `1001` "going away" close frame, then `terminate()`, so shutdown doesn't wait for the browser's reply.)
- [x] Test: SIGINT with two sockets open still exits 0 within the 1 s limit, and both clients see the close. (Same in-process wrapper as DB step 11, since Windows can't send SIGINT to another process.)
  - **Before the fix:** the safety timer had to kill the server (exit 1 after 1030 ms), and clients saw `1006` (connection dropped). **After:** exit 0 in 21 ms, and both clients got `1001 "Server shutting down"`.
  - Heartbeat (scripted, ~25 s): a client with `autoPong: false` was dropped at ~19.5 s (2nd heartbeat), and a normal client was pinged twice and stayed open. (8/8 passed across both tests.)

### Step 4: Know who is connected
- [x] During the upgrade, read the `token` cookie from the request headers (`cookie-parser` doesn't run on upgrades, so parse it with the `cookie` package) and look it up with `DB.getUserByToken`. Only plain strings, the same rule as `findUser`. (`cookie@^0.7.2` added as a direct dependency, the same version Express already uses. `index.js` passes its own `findUser` into `peerProxy`, so the string rule lives in one place.)
- [x] Logged-in sockets get `socket.userName`. **Guests can still connect** (they can see the leaderboard, so they can see the feed), they just can't send anything. (Sending is steps 11–12. The log now says who connected: `WebSocket connected: emma (1 open)` / `guest`.)
- [x] Check the `Origin` header matches the site, so another website can't open a socket as your logged-in user. (Origin's host must equal the request's `Host`, otherwise 403. No Origin at all, as with a test script, is allowed: only browsers carry someone's cookies.)
- [x] **Extra:** if the database can't be reached to check the cookie, the handshake is refused with **503** instead of quietly treating a logged-in player as a guest. Guests don't need the database, so they still connect.
- [x] Test (scripted): with a valid cookie the server knows the name. Without one it's a guest. A forged `j:{"$ne":null}` cookie is a guest. A wrong `Origin` is refused. (15/15 passed, plus: other sites, a sibling subdomain, a different port, and `Origin: null` → 403; old cookie after logout → guest; test user deleted afterward. Through Vite, a page on `localhost:5173` is allowed, since Vite passes `Host` through unchanged (2/2). DB down → 503 with a cookie, guest still opens (2/2). Steps 1 and 3 tests still pass.)

### Step 5: The server broadcasts finished rounds
- [x] `peerProxy` exports `broadcast(type, value)`, which sends to every open socket. (It's returned next to `close`. The JSON is built once and sent only to sockets whose `readyState` is `OPEN`.)
- [x] `POST /api/score` calls `broadcast('roundFinished', entry)` **after** the round is saved, with the server's own entry (no `tones`, no `_id`). (The same `saved` object as the HTTP response.)
- [x] Test (scripted): two sockets open, one player posts a round over HTTP → both sockets get the same `roundFinished` with the server-computed score. A rejected round (400/401) broadcasts nothing. (16/16 passed. The request also included `score: 1000, name: 'frequencyfox'`, and both were ignored. The test user and round were deleted afterward. The step 3 shutdown test still passes.)
- The frontend still uses the mock until step 7, so the app works the same at this commit. Real broadcasts are just going out with no page listening yet.

### Step 6: History when you connect
- [x] `database.js`: `getRecentRounds(limit)`, the newest rounds across all players (no `_id`/`tones`), plus a ~~`{ date: -1 }`~~ **`{ date: -1, _id: -1 }`** index. (`_id` breaks ties, the same as `getScoresByName`, and the index matches the full sort, as DB step 10 found.)
- [x] On connect, send that browser `{ type: 'history', value: [...] }`. (`index.js` passes `getHistory: () => DB.getRecentRounds(FEED_HISTORY_SIZE)` into `peerProxy`, with `FEED_HISTORY_SIZE = 10`. If the query fails, it's logged and the socket stays open with no history.)
- [x] Test (scripted): a new socket receives the newest 10 rounds, newest first. Still correct after a server restart (it comes from the DB, not memory). (13/13 passed: 12 rounds posted → history is the newest 10, newest first, identical to the HTTP responses and to a direct Mongo query. Same after a restart. `explain()` shows `IXSCAN` on the new index with no in-memory sort. DB down → no history, failure logged, the guest socket still opens. Test data deleted.)
  - The step 5 test was updated to count only `roundFinished` messages, since every socket now gets `history` first. It passes again, and the step 3 shutdown test still passes.
- **Note for step 7:** a round finished while the history query runs can arrive twice (as `roundFinished` and inside `history`), so the frontend de-duplicates by name + date. And history includes old rounds (like the September seed players), so the feed must show each round's date, not "just now".

### Step 7: Frontend makes the real connection
- [x] Rewrite `gameNotifier.js`: open `new WebSocket(...)` to `/ws` (`wss:` on HTTPS, `ws:` on HTTP, same host and port as the page). Parse each message, keep the recent-events list, and call handlers. `history` fills the list without announcing each round as new. (Rounds are de-duplicated by name + date, as step 6 noted. Each feed event's `time` is the round's save time, so history and live rounds sort together. Bad JSON and unknown types are ignored. `removeHandler` keeps the fix Simon lacks.)
- [x] Delete `FAKE_PLAYERS`, `makeFakeRound`, and the `setTimeout` chain.
- [x] `game.jsx`: remove `GameNotifier.broadcastEvent(...)`. The server does it now.
- [x] **Leaderboard:** only `roundFinished` events are merged into the table (history rounds are already counted by the server). The feed says "finished a round" (not "just finished") and shows the time for today's rounds or the date + time for older ones (new `formatWhen` in `format.js`, which replaces the now-unused `formatTime`).
- [x] Test (you): two browser windows (one normal, one private, two different accounts). Finish a round in one, and the other window's feed and table update without refreshing. (Automated too: two separate headless Edge sessions driven over the DevTools protocol, signing up through the real Create Account form. 17/17 passed: the feed starts with the history, no fake rounds after 9 s, B's round appears live in A's feed and table, A's own round shows once as "You", a fresh page gets both from history with no duplicates, older rounds show a date, no sideways page scroll at 375 px. Test users deleted.)
- **Found while testing (both existed before this step):**
  - **Phone layout:** at 375 px the Leaderboard's table and feed rows are cut off on the right. This is the same `<main>` width problem the Profile had (DB step 12b). → Fixed in step 13.
  - **Navbar sometimes stays on "Login":** when a page loads with a valid cookie but empty localStorage, `/api/user/me` succeeds and the name is saved, but the navbar occasionally (once in several runs, only right after Vite starts) kept showing Login. It also happens on the last commit, and couldn't be reproduced on demand. Normal login and sign-up are not affected. → Look at it again in step 9, which works on login/logout.

### Step 8: Reconnecting and a status indicator
- [x] When the socket closes, reconnect after 1 s, then 2, 4, … up to 30 s. Reset after a successful connect. (**Extra:** random jitter (50–100% of each wait) so every open tab doesn't reconnect at the same instant after a redeploy, and an immediate retry when the browser comes back `online` or the tab becomes visible again.)
- [x] The notifier reports its status (~~`connecting` / `open` / `closed`~~ **`connecting` / `open` / `reconnecting`**) as a `connection` event to handlers, plus `getStatus()`. The Leaderboard shows "● Live" or "Reconnecting…". (`role="status"` so screen readers announce changes. Grey/green/amber dot, with the word always shown so color isn't the only cue.)
- [x] After a **re**connect, reload the leaderboard table, since rounds may have been missed while it was down. (The server re-sends `history` on every connect, so missed rounds also fill into the feed, de-duplicated. A failed reload keeps the old table and logs a `console.warn`.)
  - **Bug found by the test and fixed:** "reconnect" first meant "a connection had opened before", so a page loaded **while the server was down** never reloaded its table after the server came back (it kept showing the error). Now any open that follows a failure counts.
- [x] Test: stop the backend → "Reconnecting…". Start it again → "● Live" within a few seconds, and a round finished while it was down shows up. (Automated with headless Edge, with the test killing and restarting the backend: 18/18 passed in 4 runs in a row. "Reconnecting…" within 200 ms of the backend dying. The table stays visible during the outage. A round saved before the page reconnected fills into the feed and table. No duplicates. Live rounds work on the new connection. A page opened during an outage shows the error, then loads by itself once the server is back. The step 7 test still passes.)
  - Not covered by the automated test: the `online`/`visibilitychange` early retry (headless Edge can't switch tabs or Wi-Fi).

### Step 9: Reconnect when you log in or out
- [x] The server learns who you are only when the socket connects (step 4). So after login or logout, the notifier closes and reopens the socket, and the server sees the new cookie. (New `GameNotifier.reconnect()`, called from `authService.js` right after `register`, `login`, and `logout`, the three places the server changes the cookie. It forgets the old socket *before* closing it (code `1000`), so the old socket's `close` doesn't also schedule a retry.)
- [x] Test (scripted + you): log in with the Leaderboard open → the server's log shows the socket's name change from guest to you. Log out → back to guest. (Headless Edge through the real forms, 16/16 passed: guest → the new account on sign-up → guest on logout → the account on login, with the old socket closed each time and **exactly one** socket open throughout. A wrong password doesn't reconnect. 5 `reconnect()`s in a row still leave one socket, which ends up "Live". The step 8 test still passes.)
- **Navbar flake from step 7: not reproduced.** I retried the exact flow (cookie set by a raw `fetch`, empty localStorage, Vite freshly started, Vite's dependency cache cleared) 3 times, and listed every module URL the page loaded to look for duplicate copies of a module. The navbar was correct every time, with no duplicates. Leaving it as a known, unexplained dev-only glitch. Normal login/sign-up never goes through that path.
- Not handled: a session that expires on the server while the socket is open (now rare, since tokens are stored in MongoDB). The socket keeps its old name until the next reconnect.

### Step 10: Players online
- [x] Server broadcasts `presence` with the number of ~~open connections~~ **people** whenever one opens or closes. (A logged-in player with several tabs counts once. Each guest connection counts as one, since guests can't be told apart. Changes are grouped for 250 ms, so a burst (everyone reconnecting after a redeploy) sends one update instead of one per connection. Nothing is announced during shutdown.)
- [x] The Leaderboard shows "3 people online" next to the status. ("Live · 3 people online", or "Live · just you here" for 1, since the count includes you. Hidden while disconnected.)
- [x] Test: open and close windows and watch the count change in each. (Server test 10/10: 1 → 2 guests → the same player in 2 tabs makes 3, not 4 → a burst of 10 makes 13 with **1** update → counts back down as sockets close. Browser test 9/9: alone → 2 → 3 (someone on the Play page counts too, since the socket is app-wide) → back to 1 → hidden while the server is down → back when it returns. Steps 3, 5, 7, 8, 9 still pass. The step 8 test was updated for the new status text.)
- **Two bugs found by the browser test and fixed:**
  - **Leaderboard subscribe race (since step 8):** the page read the notifier's status during its first render but subscribed in `useEffect`, which runs *after* rendering. If the socket opened in between, the "open" event went to nobody and the page showed "Connecting…" forever (the same gap could also miss the history). It now re-reads status, count, and feed right after subscribing.
  - **People who left kept counting for ~30 s:** leaving the site (or the tab navigating elsewhere) didn't close the socket, because the browser froze the page in its **back/forward cache** instead of unloading it. The socket was only dropped by the heartbeat. Now `pagehide` closes the socket, and `pageshow` (when restored from that cache) reconnects. Leaving updates everyone's count within a second.
- Shutdown timing check: shutdown took ~240 ms instead of ~20 ms when SIGINT arrived right after two sockets connected. That was `DB.close()` letting their in-flight history queries finish, not the presence timer: with a 1.5 s pause first, it was back to 19–37 ms.

### Step 11: Protect the server from bad messages
- [x] `maxPayload` (1 KB is plenty), `JSON.parse` inside `try/catch`, ignore unknown types, ignore anything from guests, and at most one message per second per socket. (`handleMessage` runs the checks cheapest-first: already-closing → rate limit → guest → binary → JSON → shape → known type. Known types live in a `MESSAGE_HANDLERS` table, empty until step 12, looked up with `Object.hasOwn` so `"__proto__"`/`"toString"` can't reach built-ins. ws's default `maxPayload` is **100 MB**, so this matters.)
- [x] **Extra:** 20 too-fast messages in a row → disconnect with `1008` (policy violation). Two at once now and then is just dropped. Each burst logs one warning, not one per message.
- [x] Test (scripted): garbage, a huge message, unknown types, and a burst of 50 messages don't crash the server or reach other clients. (15/15: 14 malformed/unknown/binary messages, including a fake `roundFinished`, are ignored, the sender stays connected, and nothing reaches others. 2 KB → `1009`, exactly 1024 bytes is OK. Logged-in and guest floods → `1008`. Occasional doubles aren't punished. Steps 5 and 10 tests still pass.)
  - **Bug found by reading the test's server log and fixed:** after cutting off a flooder, messages already on their way kept arriving, and each one logged "disconnecting" and called `close()` again (~30 lines per flooder). Now messages on a closing socket are ignored, and the disconnect happens exactly once.
- **Found while re-running the step 3 test (not caused by this step):** shutdown sometimes hit the 1 s safety timer (exit 1). Timing showed `DB.close()` takes 840 ms+ when it runs within about a second of new database activity (the driver is still opening TLS connections to Atlas), and 4–7 ms otherwise. It only happens if a shutdown lands right after a browser connects, and pm2 force-kills at 1.6 s anyway, so the code is unchanged. The step 3 test now waits 1.5 s before SIGINT to measure the normal case (~37 ms, exit 0).

### Step 12: "Started a round" (browser → server)
- [x] `game.jsx`: when a logged-in player starts a round, `GameNotifier.send('roundStarted')`. (New `send(type, value)` on the notifier. If the socket isn't open, the message is skipped, not queued.)
- [x] Server: on `roundStarted` from a logged-in socket, broadcast `{ type: 'roundStarted', value: { name: socket.userName } }` to everyone else. The name always comes from the server, never from the message. (The handler table moved inside `peerProxy` as `messageHandlers` so it can reach `broadcast`, which gained `{ except: ws }`. "Everyone else" means every socket except the sender, so the player's *other* tabs see "You started a round…".)
- [x] Leaderboard feed: "emma started a round…". (Each feed item gets a `feed-<type>` class for step 13. **Extra:** when that player's result arrives, their "started" line is replaced by the result, so the 10 feed slots don't fill with stale "started" lines. Feed keys now include the event type, and `recentRounds()` only merges *finished* rounds into the table.)
- [x] Test: start a round in one window and see it in the other. A message that includes a different `name` is still labeled with the real one. (Server 9/9: the others get exactly `{ name }` with the server time, the sender is left out but their other tab isn't, `name: "frequencyfox"` plus extra fields → still the real name with extra fields dropped, a guest's message reaches nobody, two at once → one announcement. Browser 8/8: a guest's Start Round shows nothing, B's Start Round reaches A's feed immediately, B's result replaces it, the table updates, and A's own second tab shows "You started a round…". Steps 7 and 11 tests still pass.)
- Known limitation: if a player starts a round and quits, their "started a round…" stays in others' feeds until newer events push it out (it isn't stored, so a refresh clears it).

### Step 13: Feed styling
- [x] Different look for "started" vs "finished" events, a short highlight on rows that just arrived, the status dot, and a "new best!" badge when a round beats that player's previous best. ("Started": dashed gray outline and italic text. Rows that arrive while the page is open fade from pink over 2.5 s; the history and events from before you opened the page don't. The green dot has a pulsing ring. **Server change:** the badge needs the player's previous best, so `POST /api/score` looks it up first (new `DB.getBestScore`) and adds `newBest` to the live `roundFinished` broadcast only. It isn't stored or returned to the Game page, so history rounds never show the badge. A first round has nothing to beat, so it isn't a "new best".)
- [x] Respect `prefers-reduced-motion` for the highlight. (No fade, a pink left edge instead. The dot's pulse is off too.)
- [x] When the feed is empty *and* disconnected, don't say "Waiting for players to finish rounds…" (it isn't listening). Seen in step 8's outage screenshot. (The text depends on the status: "Connecting to the live feed…" / "Waiting for players…" / "Rounds will show up here once the live feed reconnects.")
- [x] Fix the phone layout found in step 7: give the Leaderboard's `<main>` a fixed width the way the Profile's has (`main:has(#round-history)`), so the table scrolls inside its card and feed rows wrap instead of being cut off. (Feed rows also changed from a full pill to a 1.25rem radius, so two-line rows don't look like lozenges, and long names wrap.)
- [x] Test: desktop and phone width, light check in both windows. (17/17: newBest false/true/false for first/better/worse rounds, not in the HTTP response or MongoDB; history not highlighted; "started" is dashed and italic; the best round is highlighted with a badge; a worse round has no badge; nothing is highlighted after reopening the page; reduced motion turns off the fade and pulse; at 375px the page doesn't scroll sideways and every feed row fits. Outage 2/2: a page loaded with the server down shows the reconnect text, and the feed fills once it's back. Steps 7, 11 and 12 still pass; step 12's test was updated because live rows now also have `feed-new`.)

### Extra (after step 13): Hide the sample players
- [x] The 7 seeded sample players (frequencyfox etc.) are hidden from the leaderboard and the feed's history, but **not deleted**. `SHOW_SAMPLE_PLAYERS = false` in `service/database.js`; set it to `true` to bring them back. The filter matches each seed's exact name *and* date, so a real player with one of those names isn't hidden. (Test 4/4: neither the leaderboard nor the WebSocket history includes them; both `earshot-dev` and `earshot` still have all 7 rounds stored.)

### Step 14: Deploy
- [x] Check Caddy passes the upgrade through (its `reverse_proxy` does this by default, so probably nothing to change). (Nothing to change: Caddy v2 forwards upgrades and keeps the original `Host` header, which the Origin check compares against. Checked locally with a production-style run, with Express serving the built app and `/ws` on one port and no Vite (8/8): a handshake with the live site's Host + `https://` Origin is accepted, another Origin gets 403, and "started", finished rounds, the table, the online count and sign-up all work. The deploy script copies `service/*.js` (including `peerProxy.js`) and `package*.json` (with `ws` and `cookie`). Before the deploy, the live `/ws` answered 200 with the app's HTML; after it, it should answer 101.)
- [x] Deploy (you, by hand): `./deployService.sh -k <key> -h earshot.click -s startup`. The script's `npm install` picks up `ws`.
- [x] Test on the live site (https://startup.earshot.click): your laptop and your phone on two accounts. Rounds and "started a round" show up on the other device live. `pm2 restart startup` → both show "Reconnecting…" then "● Live". (You tested it on two devices: "looking good". From here, as a guest: `wss://startup.earshot.click/ws` answers 101, `history` arrives with 4 real rounds and no sample players, `presence` arrives, and a connection from another Origin gets 403.)

### Step 15: Write-up
- [x] Final explanations update (wrap-up with the rubric mapping and a summary of plan changes). (A "Wrap-up" section at the end of `explanations/websocket-explanations.md`: how the pieces fit, each rubric item with where it lives in the code, how the plan changed, the bugs found by testing, known limitations, and the commit list: 18 commits counting this one, above the 12 required.)
- [x] README WebSocket section (only when you tell me to). (Each rubric item filled in and checked. The prerequisites box is left for you to check.)

---

## Decisions (to confirm)

1. **Fake players are removed.** The feed shows only real rounds. Since step 6 sends recent rounds on connect, the feed isn't empty even on a quiet day. (Other option: keep bots running on the server so everyone sees the same fake activity, but then the feed shows rounds that aren't on the leaderboard.)
2. **The feed's history comes from MongoDB**, not server memory, so it survives a restart or redeploy.
3. **One socket for the whole app**, opened when the app loads, so the online count includes people on any page, and the Game page can send "started a round".
4. **Guests can connect and watch**, but only logged-in players can send messages.
5. **Explanations** go in `explanations/websocket-explanations.md` (gitignored, like the other stages).
