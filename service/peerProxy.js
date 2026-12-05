const { WebSocketServer, WebSocket } = require('ws');
const cookie = require('cookie');

// The only path that accepts WebSocket connections. Like /api, it keeps the
// socket's URL from ever clashing with a frontend route.
const WS_PATH = '/ws';

// How often to check that each connection is still alive.
const HEARTBEAT_MS = 10000;

// Standard WebSocket close code for "the server is going away" (shutting down
// or restarting), as opposed to an error.
const CLOSE_GOING_AWAY = 1001;

// After a connect or disconnect, wait this long before announcing the online
// count, so a burst of changes (every tab reconnecting after a redeploy, or a
// login swapping a guest socket for a logged-in one) sends one update, not dozens.
const PRESENCE_DELAY_MS = 250;

// Limits on messages a browser sends us. Real ones are tiny and rare (step
// 12's "started a round" is ~60 bytes, once per round), so these are generous
// for players and tight for anyone trying to abuse the connection.
const MAX_MESSAGE_BYTES = 1024; // ws closes the socket (code 1009) if exceeded
const MIN_MESSAGE_GAP_MS = 1000; // at most one accepted message per second
const MAX_DROPPED_IN_A_ROW = 20; // that many too-fast messages → disconnect
const CLOSE_POLICY_VIOLATION = 1008;


// Attaches a WebSocket server to the existing HTTP server, so both share the
// same port (4000). A WebSocket starts life as an ordinary HTTP request with
// "Upgrade: websocket" headers; Node emits those as 'upgrade' events instead
// of passing them to Express.
//
// Options:
//   cookieName       the auth cookie's name ('token')
//   findUserByToken  async (token) => user or null. index.js passes its
//                    findUser, so the "plain strings only" rule lives in one place.
//   getHistory       async () => the most recent rounds, newest first. Sent to
//                    each browser when it connects, so its feed isn't empty.
//
// Returns { broadcast, close }: broadcast is how index.js announces events,
// and close is used by its shutdown code.
function peerProxy(httpServer, { cookieName, findUserByToken, getHistory }) {
  // noServer: we decide which upgrade requests to accept, instead of ws
  // grabbing every one.
  // maxPayload: ws's default is 100 MB per message, which would let anyone
  // make the server buffer huge messages in memory.
  const socketServer = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });

  httpServer.on('upgrade', async (req, socket, head) => {
    // Until ws takes over the socket, an error on it (say, the browser hangs
    // up mid-handshake) has no listener and would crash the server.
    const onSocketError = (err) => console.error(`WebSocket handshake error: ${err.message}`);
    socket.on('error', onSocketError);

    // req.url includes any query string; only the path matters here.
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname !== WS_PATH) {
      // Not ours: refuse by closing the raw TCP connection.
      socket.destroy();
      return;
    }

    if (!isSameOrigin(req)) {
      return refuse(socket, 403, 'Forbidden');
    }

    // Who is this? The browser sends its cookies with the handshake, just like
    // any request. cookie-parser only runs for Express requests, and an upgrade
    // never reaches Express, so the header is parsed here.
    let userName = null; // null = guest
    try {
      const token = cookie.parse(req.headers.cookie ?? '')[cookieName];
      const user = await findUserByToken(token);
      userName = user?.userName ?? null;
    } catch (err) {
      // Can't check the cookie (Atlas unreachable). Refuse rather than quietly
      // treating a logged-in player as a guest; the browser can try again.
      console.error(`WebSocket login check failed: ${err.name}: ${err.message}`);
      return refuse(socket, 503, 'Service Unavailable');
    }

    // Finish the handshake (send "101 Switching Protocols"), then treat it as
    // a new connection. ws adds its own error listener from here on.
    socketServer.handleUpgrade(req, socket, head, (ws) => {
      socket.removeListener('error', onSocketError);
      ws.userName = userName;
      socketServer.emit('connection', ws, req);
    });
  });

  socketServer.on('connection', (ws) => {
    console.log(`WebSocket connected: ${describe(ws)} (${socketServer.clients.size} open)`);

    sendHistory(ws);
    schedulePresence();

    // Every connection starts out alive; each pong (the browser's automatic
    // reply to our ping) marks it alive again.
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('close', () => {
      console.log(`WebSocket disconnected: ${describe(ws)} (${socketServer.clients.size} open)`);
      // ws has already removed it from `clients` by now.
      schedulePresence();
    });

    // Without an error listener, a socket error would crash the process.
    // (A message over maxPayload shows up here too, and ws closes the socket.)
    ws.on('error', (err) => {
      console.error(`WebSocket error (${describe(ws)}): ${err.message}`);
    });

    ws.lastAcceptedAt = 0;
    ws.droppedInARow = 0;
    ws.on('message', (data, isBinary) => handleMessage(ws, data, isBinary));
  });

  // Everything a browser sends goes through these checks, cheapest first.
  // Nothing here throws, so a bad message can never crash the server, and
  // nothing a browser sends is passed on to anyone as-is.
  function handleMessage(ws, data, isBinary) {
    // 0. Already closing (e.g. we just cut off a flooder): messages that were
    //    on their way still arrive. Ignore them, or each one would count,
    //    log, and close again.
    if (ws.readyState !== WebSocket.OPEN) return;

    // 1. Rate limit (before even parsing, so a flood costs us almost nothing).
    const now = Date.now();
    if (now - ws.lastAcceptedAt < MIN_MESSAGE_GAP_MS) {
      ws.droppedInARow++;
      if (ws.droppedInARow === 1) {
        console.warn(`WebSocket: ignoring messages from ${describe(ws)} (too fast)`);
      }
      if (ws.droppedInARow === MAX_DROPPED_IN_A_ROW) {
        console.warn(`WebSocket: disconnecting ${describe(ws)} (flooding)`);
        ws.close(CLOSE_POLICY_VIOLATION, 'Too many messages');
      }
      return;
    }
    ws.lastAcceptedAt = now;
    ws.droppedInARow = 0;

    // 2. Only logged-in players may send anything. Guests can watch.
    if (!ws.userName) return;

    // 3. Text JSON only, shaped { type, value }.
    if (isBinary) return;
    let message;
    try {
      message = JSON.parse(data.toString());
    } catch {
      return;
    }
    if (message === null || typeof message !== 'object' || typeof message.type !== 'string') return;

    // 4. Only known types. Object.hasOwn so names like "toString" or
    //    "__proto__" can't reach built-in object properties.
    if (!Object.hasOwn(messageHandlers, message.type)) return;
    messageHandlers[message.type](ws, message.value);
  }

  // What browsers may send, by message type: (ws, value) => void. Anything
  // else is ignored. Every handler builds its own outgoing message from what
  // the server knows; nothing from the browser's message is passed along.
  const messageHandlers = {
    // A logged-in player started a round. Tell everyone else. The name is the
    // one the server attached to this socket at the handshake (step 4), never
    // anything from the message, so nobody can announce as someone else.
    // `value` isn't used at all.
    roundStarted(ws) {
      broadcast('roundStarted', { name: ws.userName }, { except: ws });
    },
  };

  // Heartbeat. A laptop that goes to sleep or loses Wi-Fi never sends a
  // goodbye, so its socket would sit in `clients` forever. Every HEARTBEAT_MS,
  // drop any connection that didn't answer the previous ping, then ping the rest.
  // Browsers answer pings automatically; no frontend code is needed.
  const heartbeat = setInterval(() => {
    socketServer.clients.forEach((ws) => {
      if (!ws.isAlive) {
        ws.terminate();
        return;
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, HEARTBEAT_MS);

  // For shutdown: stop the heartbeat and close every connection. Open sockets
  // would otherwise keep httpServer.close() from ever finishing.
  // Online count. Everyone gets { type: 'presence', value: { online: 3 } }.
  let presenceTimer = null;
  let closing = false;

  function schedulePresence() {
    if (closing || presenceTimer) return; // one is already on its way
    presenceTimer = setTimeout(() => {
      presenceTimer = null;
      broadcast('presence', { online: countOnline() });
    }, PRESENCE_DELAY_MS);
  }

  // People, not connections: someone logged in with three tabs open counts
  // once. Guests can't be told apart, so each guest connection counts as one.
  function countOnline() {
    const names = new Set();
    let guests = 0;
    socketServer.clients.forEach((ws) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (ws.userName) names.add(ws.userName);
      else guests++;
    });
    return names.size + guests;
  }

  function close() {
    closing = true; // the closes below shouldn't announce anything
    clearTimeout(presenceTimer);
    clearInterval(heartbeat);
    socketServer.clients.forEach((ws) => {
      // A proper close frame first, so the browser knows the server is going
      // away (and step 8 can reconnect) instead of seeing a dropped connection...
      ws.close(CLOSE_GOING_AWAY, 'Server shutting down');
      // ...then end the connection without waiting for the browser's reply,
      // which could take up to 30 s.
      ws.terminate();
    });
    socketServer.close();
  }

  // Sends just this browser the recent rounds: { type: 'history', value: [...] }.
  // It's in `clients` already, so a round finished while the query runs is
  // broadcast to it too, and may also be in the history. The frontend
  // de-duplicates (step 7).
  async function sendHistory(ws) {
    let rounds;
    try {
      rounds = await getHistory();
    } catch (err) {
      // Not worth dropping the connection over: live events still work,
      // the feed just starts empty.
      console.error(`Couldn't load feed history: ${err.name}: ${err.message}`);
      return;
    }
    // The browser may have left while the query ran.
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(makeMessage('history', rounds));
    }
  }

  // Sends one event to every connected browser, as JSON:
  //   { type: 'roundFinished', value: { ... }, time: '2026-12-05T...' }
  // Only the server calls this, with data it produced itself (e.g. a round it
  // just scored and saved), so browsers can't announce made-up results.
  // `except`: one socket to leave out (the one the event came from).
  function broadcast(type, value, { except } = {}) {
    const message = makeMessage(type, value);
    socketServer.clients.forEach((ws) => {
      // A socket that's mid-close is still in `clients` for a moment;
      // sending to it would just fail.
      if (ws !== except && ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
  }

  return { broadcast, close };
}

// Cross-site WebSocket hijacking guard. A page on another site can open a
// WebSocket to us, and the browser would send our cookie along with it.
// (sameSite: 'strict' doesn't fully cover this: simon.earshot.click counts
// as the "same site" as startup.earshot.click.) Browsers always send an
// Origin header on a WebSocket handshake that a page can't fake, so only
// accept pages whose origin is the host they're connecting to.
//
// No Origin at all means a non-browser client (like a test script). Those
// can't borrow anyone's cookies, so they're let through.
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false; // unparseable Origin, e.g. "null" from a sandboxed page
  }
}

// Refuse a handshake with a plain HTTP error, then hang up.
function refuse(socket, status, message) {
  socket.end(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\n\r\n`);
}

// Every message, in both directions, has this shape.
function makeMessage(type, value) {
  return JSON.stringify({ type, value, time: new Date().toISOString() });
}

function describe(ws) {
  return ws.userName ?? 'guest';
}

module.exports = { peerProxy };
