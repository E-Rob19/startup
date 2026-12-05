// The app's WebSocket connection to the server, which pushes live game events.
// One connection for the whole app, opened when this module first loads.
//
// Every message from the server is JSON: { type, value, time }.
//   history        value: the most recent rounds, newest first (sent once, on connect)
//   roundFinished  value: { name, score, accuracy, avgTimeMs, date }, a round
//                  the server just scored and saved
//
// The browser doesn't announce its own rounds: the server does, after saving
// them, so nobody can post a made-up result to everyone's feed.

export const GameEvent = {
  History: 'history',
  RoundFinished: 'roundFinished',
};

const MAX_RECENT_EVENTS = 10;

// Same host and port as the page, so it works in every setup:
//   dev:        ws://localhost:5173/ws  (Vite forwards it to the backend on 4000)
//   production: wss://startup.earshot.click/ws  (wss because the page is https)
function socketUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${window.location.host}/ws`;
}

// A round has no id on the wire; its player plus the exact save time is unique enough.
function roundKey(round) {
  return `${round.name}|${round.date}`;
}

// A round as a feed event. Its time is when the round was saved (not when the
// message arrived), so rounds from the history and live rounds sort together.
function roundEvent(round) {
  return { type: GameEvent.RoundFinished, value: round, time: round.date };
}

class GameEventNotifier {
  events = []; // roundFinished events, newest first
  handlers = [];

  constructor() {
    this.socket = new WebSocket(socketUrl());
    this.socket.onmessage = (msg) => this.receive(msg.data);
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
    }
    // Unknown types are ignored, so an older page keeps working if the server
    // starts sending new kinds of messages.
  }

  // Adds rounds to the recent list, skipping ones already there.
  // Returns true if anything new was added.
  addRounds(rounds) {
    const known = new Set(this.events.map((event) => roundKey(event.value)));
    const fresh = rounds.filter((round) => !known.has(roundKey(round)));
    if (fresh.length === 0) return false;

    this.events = [...this.events, ...fresh.map(roundEvent)]
      // ISO date strings sort correctly as plain text; newest first.
      .sort((a, b) => b.time.localeCompare(a.time))
      .slice(0, MAX_RECENT_EVENTS);
    return true;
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
