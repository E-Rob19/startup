import React from 'react';
import { getLeaderboard } from '../services/scoreService';
import { ConnectionStatus, GameEvent, GameNotifier, eventKey } from '../services/gameNotifier';
import { formatPercent, formatSeconds, formatWhen } from '../format';

const LEADERBOARD_SIZE = 10;

// Adds live rounds into leaderboard rows: keeps each player's best round,
// highest first, top LEADERBOARD_SIZE. Merging the same round twice is harmless.
function mergeRounds(rows, rounds) {
  const bestByPlayer = new Map(rows.map((row) => [row.name, row]));
  for (const round of rounds) {
    const best = bestByPlayer.get(round.name);
    if (!best || round.score > best.score) {
      bestByPlayer.set(round.name, round);
    }
  }
  return [...bestByPlayer.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, LEADERBOARD_SIZE);
}

// The finished rounds in the feed (not "started a round" events, which have no score).
function recentRounds() {
  return GameNotifier.getRecentEvents()
    .filter((event) => event.type === GameEvent.RoundFinished)
    .map((event) => event.value);
}

// What the status indicator says. Reconnecting also covers "the server was
// down when the page loaded"; either way the notifier keeps retrying.
const STATUS_LABELS = {
  [ConnectionStatus.Connecting]: 'Connecting…',
  [ConnectionStatus.Open]: 'Live',
  [ConnectionStatus.Reconnecting]: 'Reconnecting…',
};

// The count includes you, so 1 means nobody else is here right now.
function formatOnline(count) {
  if (count <= 1) return 'just you here';
  return `${count} people online`;
}

// What an empty feed says. "Waiting for players" is only true while connected;
// otherwise nothing is listening, and the status line above says why.
const EMPTY_FEED_TEXT = {
  [ConnectionStatus.Connecting]: 'Connecting to the live feed…',
  [ConnectionStatus.Open]: 'Waiting for players to finish rounds…',
  [ConnectionStatus.Reconnecting]: 'Rounds will show up here once the live feed reconnects.',
};

export function Leaderboard({ userName }) {
  const [scores, setScores] = React.useState(null); // null while loading
  const [loadError, setLoadError] = React.useState('');
  const [feed, setFeed] = React.useState(() => GameNotifier.getRecentEvents());
  const [status, setStatus] = React.useState(() => GameNotifier.getStatus());
  const [online, setOnline] = React.useState(() => GameNotifier.getOnline());
  // Keys of feed events that arrived live while this page was open. Only those
  // get the "just arrived" highlight: not the history, and not events from
  // before you opened the page. A ref, because changing it shouldn't re-render
  // by itself (setFeed does that).
  const arrivedLive = React.useRef(new Set());

  // Load the leaderboard from the server, then listen for live events.
  // Each live round is merged into the table locally (it's already saved on
  // the server), instead of fetching the whole leaderboard again.
  React.useEffect(() => {
    let ignore = false;

    // Recent rounds the WebSocket already delivered are merged in too. A round
    // saved while this request was on its way could otherwise be missing from
    // both the response and the live updates below. Merging a round the
    // server already counted changes nothing.
    function loadScores({ isReload }) {
      getLeaderboard()
        .then((leaderboard) => {
          if (ignore) return;
          setScores(mergeRounds(leaderboard, recentRounds()));
          setLoadError('');
        })
        .catch((err) => {
          if (ignore) return;
          // A failed reload keeps the table we already have; only a failed
          // first load shows the error. The live feed keeps working either way.
          if (isReload) {
            console.warn(`Leaderboard reload failed: ${err.message}`);
          } else {
            setLoadError(err.message);
          }
        });
    }

    loadScores({ isReload: false });

    function handleGameEvent(event) {
      if (event.type === GameEvent.Presence) {
        setOnline(event.value.online);
        return;
      }
      if (event.type === GameEvent.Connection) {
        setStatus(event.value.status);
        setOnline(GameNotifier.getOnline()); // cleared while disconnected
        // While the socket was down, rounds may have been saved that we never
        // heard about, and they could change the table. Fetch it fresh.
        if (event.value.reconnected) loadScores({ isReload: true });
        return;
      }

      if (event.type === GameEvent.RoundFinished || event.type === GameEvent.RoundStarted) {
        arrivedLive.current.add(eventKey(event));
      }
      setFeed(GameNotifier.getRecentEvents());
      // History rounds are already saved and counted in the server's
      // leaderboard; only new rounds need merging into the table.
      // Before the first load finishes there's nothing to merge into yet;
      // the load above will include this round from recentRounds().
      if (event.type === GameEvent.RoundFinished) {
        setScores((current) => (current ? mergeRounds(current, [event.value]) : current));
      }
    }

    GameNotifier.addHandler(handleGameEvent);
    // The initial state above was read during the first render, but effects
    // run after rendering. Anything that happened in between (the socket
    // opening, the history or an online count arriving) was announced before
    // this handler existed, so catch up on the notifier's current state now.
    setStatus(GameNotifier.getStatus());
    setOnline(GameNotifier.getOnline());
    setFeed(GameNotifier.getRecentEvents());

    return () => {
      ignore = true;
      GameNotifier.removeHandler(handleGameEvent);
    };
  }, []);

  return (
    <main>
      <section id="leaderboard">
        <h2>Global Leaderboard</h2>
        <p><small>Each player's best round.</small></p>
        {loadError ? (
          <p className="text-danger" role="alert">{loadError}</p>
        ) : scores === null ? (
          <p>Loading scores…</p>
        ) : scores.length === 0 ? (
          <p>No scores yet. Be the first!</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-striped table-hover">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Player</th>
                  <th>Score</th>
                  <th>Accuracy</th>
                  <th>Avg Time</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((entry, i) => (
                  <tr key={entry.name} className={entry.name === userName ? 'current-player' : ''}>
                    <td>{i + 1}</td>
                    <td>
                      {entry.name}
                      {entry.name === userName && ' (you)'}
                    </td>
                    <td>{entry.score}</td>
                    <td>{formatPercent(entry.accuracy)}</td>
                    <td>{formatSeconds(entry.avgTimeMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section id="live-updates">
        <h2>Live Standings</h2>
        {/* role="status": screen readers announce it when it changes, without interrupting. */}
        <p id="connection-status" className={`status-${status}`} role="status">
          <span className="status-dot" aria-hidden="true"></span> {STATUS_LABELS[status]}
          {online !== null && <span id="online-count"> · {formatOnline(online)}</span>}
        </p>
        {feed.length === 0 ? (
          <p id="feed-empty">{EMPTY_FEED_TEXT[status]}</p>
        ) : (
          <ul id="live-feed">
            {feed.map((event) => {
              const key = eventKey(event);
              const who = event.value.name === userName ? 'You' : event.value.name;
              const isNew = arrivedLive.current.has(key);
              return (
                <li key={key} className={`feed-${event.type}${isNew ? ' feed-new' : ''}`}>
                  <strong>{who}</strong>{' '}
                  {event.type === GameEvent.RoundStarted ? (
                    'started a round…'
                  ) : (
                    <>
                      finished a round with a score of <strong>{event.value.score}</strong>.
                      {event.value.newBest && <span className="badge-best">new best!</span>}
                    </>
                  )}{' '}
                  <small className="feed-when">{formatWhen(event.time)}</small>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
