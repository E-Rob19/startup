import React from 'react';
import { getLeaderboard } from '../services/scoreService';
import { GameEvent, GameNotifier } from '../services/gameNotifier';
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

function recentRounds() {
  return GameNotifier.getRecentEvents().map((event) => event.value);
}

export function Leaderboard({ userName }) {
  const [scores, setScores] = React.useState(null); // null while loading
  const [loadError, setLoadError] = React.useState('');
  const [feed, setFeed] = React.useState(() => GameNotifier.getRecentEvents());

  // Load the leaderboard from the server, then listen for live events.
  // Each live round is merged into the table locally (it's already saved on
  // the server), instead of fetching the whole leaderboard again.
  React.useEffect(() => {
    let ignore = false;

    // Recent rounds the WebSocket already delivered are merged in too. A round
    // saved while this request was on its way could otherwise be missing from
    // both the response and the live updates below. Merging a round the
    // server already counted changes nothing.
    getLeaderboard()
      .then((leaderboard) => {
        if (!ignore) setScores(mergeRounds(leaderboard, recentRounds()));
      })
      .catch((err) => {
        // The live feed below keeps working; only the table is missing.
        if (!ignore) setLoadError(err.message);
      });

    function handleGameEvent(event) {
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
        {feed.length === 0 ? (
          <p>Waiting for players to finish rounds…</p>
        ) : (
          <ul id="live-feed">
            {feed.map((event) => (
              <li key={`${event.time}-${event.value.name}`}>
                <strong>{event.value.name === userName ? 'You' : event.value.name}</strong> finished a round
                with a score of {event.value.score}. <small>{formatWhen(event.time)}</small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
