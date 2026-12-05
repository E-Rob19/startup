// The app's WebSocket connection to the server, which pushes live game events.
// One connection for the whole app, opened when this module first loads.
//
// Every message from the server is JSON: { type, value, time }.
//   history        value: the most recent rounds, newest first (sent once, on connect)
//   roundFinished  value: { name, score, accuracy, avgTimeMs, date, newBest }, a round
//                  the server just scored and saved (newBest: it beat that
//                  player's previous best; history rounds don't have it)
//   presence       value: { online: 3 }, how many people are connected (sent
//                  shortly after anyone connects or disconnects)
//   roundStarted   value: { name }, another player just started a round
//
// The only thing the browser sends is { type: 'roundStarted' } when a
// logged-in player starts a round (see send). It doesn't announce its own
// results: the server does, after saving them, so nobody can post a made-up
// result to everyone's feed. Even for roundStarted, the server attaches the
// name itself.
//
// If the connection drops (redeploy, Wi-Fi blip, laptop asleep), it reconnects
// by itself. Handlers also get a `connection` event whenever the status
// changes, so pages can show it.

export const GameEvent = {
  History: 'history',
  RoundFinished: 'roundFinished',
  RoundStarted: 'roundStarted',
  Presence: 'presence',
  Connection: 'connection', // made here, not sent by the server
};

export const ConnectionStatus = {
  Connecting: 'connecting', // the first attempt, before it has ever opened
  Open: 'open',
  Reconnecting: 'reconnecting', // it was lost (or never opened); retrying
};

const MAX_RECENT_EVENTS = 10;

// Wait 1 s before the first retry, then 2, 4, 8, ... but never more than 30 s.
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 30000;

// Same host and port as the page, so it works in every setup:
//   dev:        ws://localhost:5173/ws  (Vite forwards it to the backend on 4000)
//   production: wss://startup.earshot.click/ws  (wss because the page is https)
function socketUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${window.location.host}/ws`;
}

// Feed events have no id on the wire; kind + player + exact time is unique
// enough. (A finished round's time is its save date, see roundEvent.)
export function eventKey(event) {
  return `${event.type}|${event.value.name}|${event.time}`;
}

// Newest first, at most MAX_RECENT_EVENTS. ISO date strings sort correctly as
// plain text.
function newestFirst(events) {
  return events.sort((a, b) => b.time.localeCompare(a.time)).slice(0, MAX_RECENT_EVENTS);
}

// A round as a feed event. Its time is when the round was saved (not when the
// message arrived), so rounds from the history and live rounds sort together.
function roundEvent(round) {
  return { type: GameEvent.RoundFinished, value: round, time: round.date };
}

class GameEventNotifier {
  events = []; // roundFinished and roundStarted events, newest first
  handlers = [];
  status = ConnectionStatus.Connecting;
  online = null; // people online, from the server's last presence message
  socket = null;
  retryMs = FIRST_RETRY_MS;
  retryTimer = null;

  constructor() {
    this.connect();

    // Don't make someone wait out a 30 s backoff after their Wi-Fi comes back
    // or they come back to the tab: try again right away.
    window.addEventListener('online', () => this.retryNow());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.retryNow();
    });

    // Leaving the site. Browsers may keep the page frozen in memory (the
    // back/forward cache, so Back is instant) instead of unloading it. A frozen
    // page neither closes its socket nor answers the server's pings, so it would
    // keep counting as online until the heartbeat gave up on it (~20-30 s).
    // Close it ourselves, and reconnect if the page is brought back.
    window.addEventListener('pagehide', () => this.disconnect());
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) this.reconnect(); // restored from that cache
    });
  }

  // Close on purpose: no retry. (reconnect() is how to come back.)
  disconnect() {
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const old = this.socket;
    this.socket = null; // so its close event doesn't schedule a retry
    old?.close(1000, 'Page closed');
  }

  connect() {
    const socket = new WebSocket(socketUrl());
    this.socket = socket;

    socket.onopen = () => {
      this.retryMs = FIRST_RETRY_MS; // healthy again, so the next drop starts over at 1 s
      // Any open after a failure counts, including a page whose very first
      // attempt failed because the server was down when it loaded: its data
      // needs (re)loading too, not just pages that had been connected before.
      const reconnected = this.status === ConnectionStatus.Reconnecting;
      // The server sends its history again on every connect, and addRounds
      // skips what we already have, so rounds missed while offline fill in.
      this.setStatus(ConnectionStatus.Open, reconnected);
    };

    socket.onmessage = (msg) => this.receive(msg.data);

    // Fires after a connection closes, and also when an attempt fails (server
    // down, or the handshake was refused). 'error' always comes with a
    // 'close', so retrying is handled here only.
    socket.onclose = () => {
      if (this.socket !== socket) return; // an old socket we already replaced
      this.socket = null;
      this.setStatus(ConnectionStatus.Reconnecting);
      this.scheduleRetry();
    };
  }

  scheduleRetry() {
    // Random "jitter" (50-100% of the delay), so after a redeploy every open
    // tab doesn't reconnect at the exact same moment.
    const delay = this.retryMs * (0.5 + Math.random() / 2);
    this.retryMs = Math.min(this.retryMs * 2, MAX_RETRY_MS);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  // Start over with a fresh connection right now. The server works out who is
  // on a socket only once, from the cookie sent with the handshake (it can't
  // read cookies after that), so after logging in or out the old socket still
  // carries the old identity. authService calls this once the server has
  // changed the cookie.
  reconnect() {
    // disconnect() forgets the old socket before closing it, so its close
    // event (the stale-socket check in onclose) doesn't schedule a retry.
    this.disconnect();
    this.retryMs = FIRST_RETRY_MS;
    this.setStatus(ConnectionStatus.Connecting);
    this.connect();
  }

  // Skip the rest of the wait, if we're waiting to retry.
  retryNow() {
    if (this.retryTimer === null) return; // connected, or already trying
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.connect();
  }

  setStatus(status, reconnected = false) {
    this.status = status;
    // Without a connection we don't know who's online; the server sends a
    // fresh count soon after the next connection opens.
    if (status !== ConnectionStatus.Open) this.online = null;
    this.notify({ type: GameEvent.Connection, value: { status, reconnected } });
  }

  getStatus() {
    return this.status;
  }

  // How many people are online (including you), or null if not known right now.
  getOnline() {
    return this.online;
  }

  receive(data) {
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return; // not JSON: ignore it rather than break the page
    }

    if (message.type === GameEvent.History && Array.isArray(message.value)) {
      this.addRounds(message.value);
      this.notify(message);
    } else if (message.type === GameEvent.RoundFinished && message.value) {
      // A round finished while the history was loading can arrive in both.
      if (this.addRounds([message.value])) {
        this.notify(roundEvent(message.value));
      }
    } else if (message.type === GameEvent.Presence && Number.isInteger(message.value?.online)) {
      this.online = message.value.online;
      this.notify(message);
    } else if (message.type === GameEvent.RoundStarted && typeof message.value?.name === 'string') {
      const event = { type: GameEvent.RoundStarted, value: { name: message.value.name }, time: message.time };
      this.events = newestFirst([event, ...this.events]);
      this.notify(event);
    }
    // Unknown types are ignored, so an older page keeps working if the server
    // starts sending new kinds of messages.
  }

  // Adds finished rounds to the recent list, skipping ones already there.
  // Returns true if anything new was added.
  addRounds(rounds) {
    const known = new Set(this.events.map(eventKey));
    const fresh = rounds.map(roundEvent).filter((event) => !known.has(eventKey(event)));
    if (fresh.length === 0) return false;

    // A player's "started a round…" is replaced by their result once it
    // arrives, so the 10 feed slots aren't spent on stale "started" lines.
    const finishedAfterStart = (started) =>
      fresh.some((done) => done.value.name === started.value.name && done.time >= started.time);
    const kept = this.events.filter(
      (event) => event.type !== GameEvent.RoundStarted || !finishedAfterStart(event),
    );

    this.events = newestFirst([...kept, ...fresh]);
    return true;
  }

  // Sends a message to the server, if connected. Only used for
  // { type: 'roundStarted' } right now; it's a "nice to have" announcement,
  // so if the socket is down it's simply skipped rather than queued.
  send(type, value) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type, value }));
    }
  }

  notify(event) {
    this.handlers.forEach((handler) => handler(event));
  }

  getRecentEvents() {
    return this.events;
  }

  addHandler(handler) {
    this.handlers.push(handler);
  }

  removeHandler(handler) {
    this.handlers = this.handlers.filter((h) => h !== handler);
  }
}

export const GameNotifier = new GameEventNotifier();
