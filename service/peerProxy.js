const { WebSocketServer } = require('ws');

// The only path that accepts WebSocket connections. Like /api, it keeps the
// socket's URL from ever clashing with a frontend route.
const WS_PATH = '/ws';

// How often to check that each connection is still alive.
const HEARTBEAT_MS = 10000;

// Standard WebSocket close code for "the server is going away" (shutting down
// or restarting), as opposed to an error.
const CLOSE_GOING_AWAY = 1001;

// Attaches a WebSocket server to the existing HTTP server, so both share the
// same port (4000). A WebSocket starts life as an ordinary HTTP request with
// "Upgrade: websocket" headers; Node emits those as 'upgrade' events instead
// of passing them to Express.
//
// Returns { close }, used by the shutdown code in index.js.
function peerProxy(httpServer) {
  // noServer: we decide which upgrade requests to accept, instead of ws
  // grabbing every one.
  const socketServer = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    // req.url includes any query string; only the path matters here.
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname !== WS_PATH) {
      // Not ours: refuse by closing the raw TCP connection.
      socket.destroy();
      return;
    }

    // Finish the handshake (send "101 Switching Protocols"), then treat it as
    // a new connection.
    socketServer.handleUpgrade(req, socket, head, (ws) => {
      socketServer.emit('connection', ws, req);
    });
  });

  socketServer.on('connection', (ws) => {
    console.log(`WebSocket connected (${socketServer.clients.size} open)`);

    // Every connection starts out alive; each pong (the browser's automatic
    // reply to our ping) marks it alive again.
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('close', () => {
      console.log(`WebSocket disconnected (${socketServer.clients.size} open)`);
    });

    // Without an error listener, a socket error would crash the process.
    ws.on('error', (err) => {
      console.error(`WebSocket error: ${err.message}`);
    });
  });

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
  function close() {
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

  return { close };
}

module.exports = { peerProxy };
