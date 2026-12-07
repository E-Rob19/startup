# EarShot

[My Notes](notes.md) | [My website](https://startup.earshot.click) | [My Simon](https://simon.earshot.click)

I want to make a webapp for ear training. I want to make a practice section, where you can train on recognizing tones, and a game section, where you can compete with others on the app. I want the game section to be graded on accuracy and time, and to have authentication of people using their own accounts. I want there to be a global leaderboard. I'm coming at this from an angle of live sound mixing, so I want the game to be focused on quickly and accurately identifying frequencies on their own as well as mixed with other noise (like in ringing out spaces when setting up a live sound system).

> [!NOTE]
> This is a template for your startup application. You must modify this `README.md` file for each phase of your development. You only need to fill in the section for each deliverable when that deliverable is submitted in Canvas. Without completing the section for a deliverable, the TA will not know what to look for when grading your submission. Feel free to add additional information to each deliverable description, but make sure you at least have the list of rubric items and a description of what you did for each item.

> [!NOTE]
> If you are not familiar with Markdown then you should review the [documentation](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax) before continuing.

### Elevator pitch

Every live sound engineer knows the moment: you're ringing out a room before doors open, and a frequency is feeding back somewhere in the mix, but which one is it? EarShot trains your ear to answer that question instantly. Each round serves up a string of tones, isolated or buried in noise just like a real room, and challenges you to identify them as quickly and accurately as you can. Your round is scored right when you finish, with accuracy weighted above speed, and posted straight to the global leaderboard where you can see how your ears stack up against everyone else who's played.

### Design

![Design image](EarShotDesigns.jpg)


```mermaid
sequenceDiagram
    actor Player
    Player->>Server: Start new round
    Server-->>Player: Serve tone 1 of 10
    Player->>Server: Submit guess + response time
    Server-->>Player: Serve tone 2 of 10
    Player->>Server: Submit guess + response time
    Note over Player,Server: ...repeats for all 10 tones
    Player->>Server: Submit final tone guess
    Server->>Server: Average accuracy + time (accuracy weighted higher)
    Server-->>Player: Final round score
    Server->>Server: Update leaderboard
    Server-->>Player: Updated leaderboard standings
```

### Key features

- Secure login over HTTPS with persistent user accounts
- Competitive game mode: each round serves 10 tones, isolated or mixed with noise
- Scoring per round averages accuracy and response time across all 10 tones, with accuracy weighted more heavily
- Global leaderboard ranking each players highscores, updated as soon as a player finishes
- Per-user history to track scores and improvement across past rounds
- *(Stretch goal, time permitting)* Practice mode for untimed, ungraded tone recognition

### Technologies

I am going to use the required technologies in the following ways.

- **HTML** - Three pages: login page, game round page, and the leaderboard page
- **CSS** - Clean, focused layout that keeps attention on the audio controls and round progress, responsive across desktop and mobile
- **React** - Components for tone playback, guess submission, round progress, round results, and the leaderboard; routing between the game and leaderboard views; hooks to manage round state, current tone index, and timing per guess.
- **Service** - Backend endpoints for starting a round, serving each of the 10 tones, submitting guesses, computing the weighted accuracy/time score, and retrieving leaderboard standings. Tone/noise generation handled server-side or via a Web Audio API layer.
- **DB/Login** - User accounts and credentials stored securely, store round scores and per-tone results, so leaderboard standings and personal history persist across sessions.
- **WebSocket** - Realtime broadcast of leaderboard updates as players finish rounds, so standings refresh live for anyone viewing the leaderboard.

## 🚀 Specification Deliverable

> [!NOTE]
> Fill in this sections as the submission artifact for this deliverable. You can refer to this [example](https://github.com/webprogramming260/startup-example/blob/main/README.md) for inspiration.

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Git commit requirement)
- [x] Proper use of Markdown
- [x] A concise and compelling elevator pitch
- [x] Description of key features
- [x] Description of how you will use each technology including your 3rd party API and use of WebSocket
- [x] One or more rough sketches of your application. Images must be embedded in this file using Markdown image references.

## 🚀 AWS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **Rented EC2 server** - I rented an AWS EC2 instance using t3.nano to host my application server.
- [x] **Leased domain name** - I leased the domain `earshot.click` and pointed its DNS to my EC2 instance.
- [x] **Server accessible** from my domain: [https://earshot.click](https://earshot.click) - My placeholder web application is deployed and accessible over HTTPS, using Caddy as a reverse proxy to automatically provision and manage the TLS certificate.
- **Note:** My startup and Simon are hosted on separate subdomains of the same EC2 instance: the startup app lives at [startup.earshot.click](https://startup.earshot.click) and Simon lives at [simon.earshot.click](https://simon.earshot.click).

## 🚀 HTML deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **HTML pages** - Built six pages: `index.html` (home, with a welcome blurb, "How to Play" steps, and Login/Create Account buttons), `login.html`, `create-account.html`, `game.html` (the round page), `leaderboard.html`, and `profile.html` (personal round history).
- [x] **Proper HTML element usage** - Used semantic elements throughout: `header`, `nav`, `main`, `section`, `footer`, `form`, `table`, `progress`, and `svg` for the tone visualizer.
- [x] **Links** - Every page shares a nav linking Home/Play/Leaderboard/Profile; the login and create-account pages cross-link to each other; the home page links out to the GitHub repo and to MDN's Web Audio API docs.
- [x] **Text** - Headings and paragraphs describe the elevator pitch, how to play steps, security notes, and placeholder explanations on each page.
- [x] **3rd party API placeholder** - The "Frequency Reference" section on the home page marks where a note/frequency lookup API will be integrated later. *(Since moved to the Practice page; see [Updates after the deliverables](#-updates-after-the-deliverables).)*
- [x] **Images** - `placeholder.png` is used as the site logo in the header on every page.
- [x] **Login placeholder** - `login.html` has a login form, and `create-account.html` has a matching signup form.
- [x] **DB data placeholder** - The leaderboard table on `leaderboard.html` and the round history table on `profile.html` both stand in for data that will be read from the database.
- [x] **WebSocket placeholder** - The "Live Standings" feed on `leaderboard.html` is a placeholder for the real-time score updates that will be pushed to players over a WebSocket connection once the backend is built.

## 🚀 CSS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Visually appealing colors and layout. No overflowing elements.** - Built a shared `styles.css` applied across all six pages, using a consistent pink/black brand palette (`#f7446a`) and the Quicksand font. Closed off overflow risks with a `clamp()`-based hero title, `max-width` rules on images/SVGs, Bootstrap `table-responsive` wrappers on the leaderboard and profile tables, and a media query that thins out the frequency slider's tick labels on narrow screens.
- [x] **Use of a CSS framework** - Integrated Bootstrap 5.3.3 via CDN on every page: a responsive navbar component that collapses into a hamburger menu on small screens, Bootstrap buttons, striped/hover tables, a styled progress bar, and `form-control`/`form-label` classes on all inputs.
- [x] **All visual elements styled using CSS** - Every element is styled, layering custom CSS on top of Bootstrap defaults: the navbar, buttons, forms, tables, the round progress bar, and a custom logarithmic-scale frequency slider (styled as a mixer-board fader with tick marks and labels) on the gameplay page.
- [x] **Responsive to window resizing using flexbox and/or grid display** - Used flexbox for the responsive navbar (collapses below 768px), the login/create-account forms, the live-standings list, and the frequency slider's tick labels, with a media query to adjust tick label sizing on small screens.
- [x] **Use of a imported font** - Imported Quicksand from Google Fonts and set it as the site-wide `font-family`.
- [x] **Use of different types of selectors including element, class, ID, and pseudo selectors** - `styles.css` uses element selectors (`body`, `table`, `h2`), class selectors (`.btn-brand`, `.tick`, `.table-card`), ID selectors (`#login`, `#leaderboard`, `#frequency-guess`), and pseudo-selectors (`:hover`, `:focus`, `:first-child`, `:last-child`, plus vendor pseudo-elements for the range slider's thumb).

## 🚀 React part 1: Routing deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Bundled using Vite** - The app is built and served with Vite: `index.html` is the Vite entry point, loading `index.jsx`, which mounts the root `App` component from `src/app.jsx`. `package.json` has `dev`, `build`, and `preview` scripts that run Vite.
- [x] **Components** - Broke the app into one component per page, each in its own directory under `src/`: `Home`, `Game`, `Login`, `CreateAccount`, `Leaderboard`, and `Profile`. `App` itself is a shell component that renders the shared navbar/footer and swaps in the current page's component.
- [x] **Router** - Used `react-router-dom`'s `BrowserRouter`, `Routes`, and `Route` in `app.jsx` to map each page component to a path (`/`, `/game`, `/leaderboard`, `/profile`, `/login`, `/createAccount`), plus a catch-all `*` route rendering a `NotFound` component. The navbar's links use `NavLink` so navigating between pages doesn't trigger a full page reload.

## 🚀 React part 2: Reactivity deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **All functionality implemented or mocked out** - The full app works in the browser. Anything that will later need the backend is mocked in its own service file under `src/services/`, so the pages won't need to change when the real endpoints exist.
  - **Login (mocked with localStorage)** - `authService.js` handles create account, login, and logout, with validation and error messages (taken username, mismatched passwords, wrong password). The navbar switches between Login and Logout/Profile, `/profile` redirects to Login when logged out, and you stay logged in across refreshes. Guests can still play, but their scores aren't saved.
  - **Game (fully implemented)** - Each round has 10 tones (5 clear, 5 mixed with pink noise), generated live with the Web Audio API, with low tones boosted to make up for how the ear hears bass. You get unlimited replays (with a cooldown so tones never overlap), a 10-second countdown per tone that auto-submits when time runs out, and a short pause between tones.
  - **Scoring (fully implemented)** - Accuracy is measured in octaves (`|log2(guess / target)|`) so it's fair across the frequency range. Score out of 1000 = 70% accuracy + 30% speed, where speed only counts as much as each guess was accurate. The results screen shows a per-tone breakdown.
  - **Database (mocked with localStorage)** - `scoreService.js` saves logged-in players' rounds. The Leaderboard shows each player's best score (your row is highlighted), and the Profile shows your full round history with a summary. Seven fake players are seeded so the leaderboard isn't empty in a new browser.
  - **WebSocket (mocked with setTimeout)** - `gameNotifier.js` acts like a WebSocket connection: while the Leaderboard is open, fake players "finish rounds" every 5–8 seconds, and their results appear in the Live Standings feed and update the table live. Your own finished rounds are sent through the same channel.
  - **3rd party API (mocked with a hard-coded response)** - `noteService.js` stands in for a note-to-frequency API. The Frequency Reference panel on Home looks up any note (e.g. `A4`, `C#3`, `Bb2`) and returns `{ note, frequency, midi }` after a short simulated delay, with a Play button to hear it. *(Since moved to the Practice page; see [Updates after the deliverables](#-updates-after-the-deliverables).)*
- [x] **Hooks** - Used `useState`, `useEffect`, and `useRef` throughout.
  - **`useState`** - Login state in `App` (passed down as props), controlled form inputs, the game's round phase/tone/guesses/fader/timer, and the loaded leaderboard, history, and live feed.
  - **`useEffect`** - The per-tone countdown (`setInterval`, cleared in the cleanup), auto-submit when time hits 0, the pause between tones (`setTimeout`), loading leaderboard and profile data, subscribing and unsubscribing from the live feed, and stopping audio when leaving a page.
  - **`useRef`** - The tone start time for response timing, and a play counter that keeps a cut-off tone from re-enabling the Play button early.
  - **React Router hooks** - `useNavigate` to redirect after login, and `<Navigate>` to protect the Profile route.

## 🚀 Service deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Node.js/Express HTTP service** - The backend lives in `service/` with its own `package.json`. `service/index.js` is an Express 5 app listening on port 4000 (run by pm2 on the server, behind Caddy). All endpoints are grouped under an `/api` router so they can't collide with frontend routes, and `vite.config.mjs` proxies `/api` to the service during development.
- [x] **Static middleware for frontend** - `express.static` serves the Vite build from `service/public`. A fallback after the API router sends `index.html` for any other path, so refreshing on a React Router page like `/leaderboard` still works.
- [x] **Calls to third party endpoints** - The Home page has a **Sound Engineering Glossary** card that calls Wikipedia's REST API (`en.wikipedia.org/api/rest_v1/page/summary/{title}`) straight from the browser. It shows a random live-sound term (audio feedback, pink noise, room modes, comb filtering, ...) with its summary, thumbnail, and a link back to Wikipedia, plus a **Next Term** button. Network errors and rate limiting (429) show a friendly message without breaking the rest of the page.
- [x] **Backend service endpoints** -
  - `POST /api/auth/create`, `PUT /api/auth/login`, `DELETE /api/auth/logout`: accounts and sessions
  - `GET /api/user/me` (restricted): who is logged in
  - `GET /api/scores`: the public leaderboard (each player's best round, top 10)
  - `GET /api/scores/mine` (restricted): the logged-in player's round history
  - `POST /api/score` (restricted): saves a round. The client sends each tone's target, guess, and response time, and **the server validates the round and computes the score itself** (`service/scoring.js`), so a made-up score can't be posted. The player's name and the date also come from the server, not the request.
  - Unknown `/api` paths return a JSON 404, and an error handler returns JSON errors instead of HTML.
- [x] **Frontend calls service endpoints** - `src/services/authService.js` and `scoreService.js` replaced the localStorage mocks with `fetch` calls, so Login, Create Account, Game, Leaderboard, and Profile all use the backend. On startup the app checks `/api/user/me` to confirm the session is still valid. A 401 logs the user out cleanly, and a "Can't reach the server" message shows if the backend is down.
- [x] **Supports registration, login, logout, and restricted endpoint** - Registering or logging in creates a random token, stored in an `httpOnly`, `secure`, `sameSite: strict` cookie. Logging out deletes the token on the server and clears the cookie. A `verifyAuth` middleware only lets requests with a valid token through to `/api/user/me`, `/api/scores/mine`, and `/api/score` (anything else gets a 401).
- [x] **Uses BCrypt to hash passwords** - Passwords are hashed with `bcryptjs` (`bcrypt.hash(password, 10)`) when an account is created and checked with `bcrypt.compare` on login. Only the hash is stored, never the password. Login returns the same "Incorrect username or password" message whether the username or the password was wrong.
- **Note:** For this deliverable, accounts and scores are kept **in memory** on the server (plain arrays in `service/index.js`), so restarting or redeploying the service clears them and resets the leaderboard to its seed players. Moving this data to MongoDB is the next (DB) deliverable. The Live Standings feed on the Leaderboard is also still simulated until the WebSocket deliverable.

## 🚀 DB deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Stores data in MongoDB** - Every saved round is stored in MongoDB Atlas, so accounts, scores, and the leaderboard now survive restarts and redeploys. All database code lives in `service/database.js`. The endpoints in `service/index.js` call it instead of using in-memory arrays.
  - **Connection** - Uses the official `mongodb` driver. The Atlas hostname, user, and password are read from `service/dbConfig.json`, which is gitignored and copied to the server by the deploy script. The server pings the database before it starts listening, and exits with a readable error if it can't connect.
  - **Separate live and dev data** - The live site uses the `earshot` database. `npm run dev` (`node index.js 4000 --dev`) uses `earshot-dev`, so test accounts never show up on the live leaderboard.
  - **Rounds** - Each round is a document in the `score` collection with the player's name, the score, accuracy, and average time (all computed by the server), and a real `Date`. To keep the database from growing forever, only each player's **5 most recent rounds** keep their per-tone details (target, guess, time, and whether the tone had pink noise or ran out of time). Older rounds keep their score but have the details removed.
  - **Leaderboard** - `GET /api/scores` uses an aggregation pipeline to find each player's best round and return the top 10. Seven sample players are added the first time the server starts with an empty score collection, so a new database isn't blank.
  - **Profile** - `GET /api/scores/mine` returns your rounds newest first. Each of your 5 most recent rounds has a ▸ button that opens its tone-by-tone breakdown, with little badges marking the noisy tones and the ones where time ran out.
  - **Indexes** - Compound indexes on `{ name, date }` (history) and `{ score, date }` (leaderboard) mean these queries don't scan the whole collection.
  - **Errors** - If the database becomes unreachable while the server is running, requests get a 503 with a friendly message instead of hanging or crashing. The server also closes its database connection cleanly when it shuts down.
- [x] **Stores credentials in MongoDB** - Accounts are documents in the `user` collection: `{ userName, passwordHash, token }`.
  - **Only the bcrypt hash is stored**, never the password.
  - **The session token is stored in the user's document**, so logins survive a server restart (before this deliverable, a restart logged everyone out). Logging out removes the token from the database.
  - **A unique index on `userName`** makes the database reject duplicate accounts (it's returned as a 409), even if two people sign up with the same name at the same moment.
  - **Lookups only accept plain strings**, so a crafted cookie or request can't sneak in a MongoDB query operator like `{ "$ne": null }`.

## 🚀 WebSocket deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [ ] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Backend listens for WebSocket connection** - `service/peerProxy.js` runs a `ws` WebSocket server on the same port as the HTTP service, at the `/ws` path (Caddy passes the connection through as `wss://`).
  - **Knows who is connected** - During the handshake it reads the login cookie and looks up the user, so each connection is either a named player or a guest. Guests can watch the live feed but can't send anything.
  - **Checks the Origin** - A connection must come from EarShot's own site (otherwise 403), so another website can't open a socket using your login.
  - **Heartbeat** - The server pings every connection every 10 seconds and drops ones that stop answering (like a laptop that went to sleep). On shutdown it closes every socket cleanly.
  - **Protected from bad messages** - Messages over 1 KB are rejected, anything that isn't valid JSON or isn't a known type is ignored, and each connection can send at most one message per second (a connection that floods is disconnected).
- [x] **Frontend makes WebSocket connection** - `src/services/gameNotifier.js` opens one WebSocket for the whole app when it loads (`wss:` on the live site, `ws:` in dev, where Vite proxies `/ws` to the backend).
  - **Reconnects by itself** - If the connection drops (redeploy, Wi-Fi blip), it retries after 1 s, then 2, 4, ... up to 30 s, and right away when the Wi-Fi comes back or you return to the tab. After reconnecting, it reloads the leaderboard so nothing missed while offline is lost.
  - **Reconnects on login and logout** - so the server always knows who you are.
  - **Closes when you leave the site** - so you stop counting as online right away.
- [x] **Data sent over WebSocket connection** - Every message is JSON, `{ type, value, time }`.
  - **`history`** - When you connect, the server sends the 10 most recent rounds from MongoDB, so the feed is never empty after a refresh or redeploy.
  - **`roundFinished`** - Sent to everyone after the server saves a round. The **server announces results itself**, using the score it computed, so nobody can broadcast a fake score from the browser console. It also says whether the round was that player's **new best**.
  - **`roundStarted`** (browser → server → everyone else) - When a logged-in player clicks Start Round, their browser tells the server, and the server announces it to everyone else. The player's name is attached by the server, never taken from the message, so nobody can pose as someone else.
  - **`presence`** - How many people are online. A player with several tabs open counts once.
- [x] **WebSocket data displayed** - The Leaderboard's **Live Standings** section shows it all as it happens:
  - **Connection status** - "● Live · 3 people online", or "Reconnecting…" if the connection is down.
  - **Live feed** - "frequencyfox started a round…" (dashed and italic), which is replaced by "finished a round with a score of 905" when the round ends. Your own events say "You", rows that just arrived briefly flash pink (no animation if your device asks for reduced motion), and a **new best!** badge marks a personal record.
  - **Leaderboard table** - Each new round is merged into the table right away, without reloading it.
  - Works on phone screens: the table scrolls inside its box and feed rows wrap.
- [x] **Application is fully functional** - Everything from earlier deliverables still works, and the fake Live Standings players from the Reactivity deliverable are gone: the feed and leaderboard show only real players' rounds. (The seven sample players are still in the database but hidden, and can be turned back on with one setting in `service/database.js`.) Tested on the live site with two devices and two accounts at the same time.

## ✨ Updates after the deliverables

Changes made after all the class deliverables were finished.

- **Practice page** - A new `/practice` page for logged-in players (linked from the navbar and from a Practice Mode section on Home). It has a **Tone Explorer** for playing any frequency on the fader, and an untimed **Single Tone Challenge** that grades one guess at a time, marks the real tone on the fader, and lets you replay the tone and your guess back to back. Practice results aren't saved.
- **Frequency Reference moved from Home to Practice** - The Frequency Reference section (the 3rd party API placeholder in the HTML deliverable and the mocked API in React part 2) now lives at the bottom of the Practice page instead of on Home. The real third-party API, the Wikipedia **Sound Engineering Glossary**, is still on Home, so no requirement depends on the move. Along with the move, it gained:
  - a **frequency to note** lookup (20–20,000 Hz) that finds the nearest note and how many cents sharp or flat the frequency is, with buttons to play both
  - a **Notes by Octave** chart of each octave's C and A, with what you hear in that range; click a frequency to play it
- **Headphones tip** - The Game and Practice pages recommend headphones or earbuds for the best listening experience.
