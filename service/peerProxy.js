const { WebSocketServer } = require('ws');

// The only path that accepts WebSocket connections. Like /api, it keeps the
// socket's URL from ever clashing with a frontend route.
const WS_PATH = '/ws';

// Attaches a WebSocket server to the existing HTTP server, so both share the
// same port (4000). A WebSocket starts life as an ordinary HTTP request with
// "Upgrade: websocket" headers; Node emits those as 'upgrade' events instead
// of passing them to Express.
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

    ws.on('close', () => {
      console.log(`WebSocket disconnected (${socketServer.clients.size} open)`);
    });

    // Without an error listener, a socket error would crash the process.
    ws.on('error', (err) => {
      console.error(`WebSocket error: ${err.message}`);
    });
  });

  return socketServer;
}

module.exports = { peerProxy };
