import React from 'react';
import { playTone, randomFrequency, stopTone } from '../game/audio';
import { toneAccuracy } from '../game/scoring';
import { DEFAULT_SLIDER_POS, FrequencyFader, sliderToFreq } from '../game/frequencyFader';
import { formatPercent } from '../format';
import { HeadphonesTip } from '../game/headphonesTip';
import { FrequencyReference } from './frequencyReference';

const TONE_MS = 1500; // same length as in the game
const EXPLORE_TONE_MS = 2000; // a little longer, for listening closely

// A semitone is 1/12 of an octave: the gap between neighboring piano keys.
const SEMITONE = 1 / 12;

// Which way, and how far, a guess missed. log2 is positive when the guess is
// above the target and negative below it (scoring's octavesOff drops the sign).
function describeMiss(guess, target) {
  const octaves = Math.log2(guess / target);
  const distance = Math.abs(octaves);
  if (distance < SEMITONE) return 'Within a semitone. Great ear!';
  const unit = distance.toFixed(2) === '1.00' ? 'octave' : 'octaves';
  return `${distance.toFixed(2)} ${unit} too ${octaves > 0 ? 'high' : 'low'}.`;
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// Practice for logged-in players: nothing here is timed or saved.
export function Practice() {
  // Which button's tone is playing ('explore' | 'target' | 'guess'), or null.
  // Only one sound plays at a time (playTone stops the last one), so one value covers it.
  const [playingKey, setPlayingKey] = React.useState(null);
  const playIdRef = React.useRef(0);

  // Tone Explorer
  const [exploreSlider, setExploreSlider] = React.useState(DEFAULT_SLIDER_POS);
  const [exploreNoise, setExploreNoise] = React.useState(false);
  const exploreFreq = sliderToFreq(exploreSlider);

  // Single Tone Challenge
  const [target, setTarget] = React.useState(null); // null | { freq, withNoise }
  const [guessSlider, setGuessSlider] = React.useState(DEFAULT_SLIDER_POS);
  const [result, setResult] = React.useState(null); // null | { guess, accuracy }
  const [nextWithNoise, setNextWithNoise] = React.useState(false);
  const [sessionAccuracies, setSessionAccuracies] = React.useState([]);
  const guessFreq = sliderToFreq(guessSlider);

  // Stop any sound if the player leaves the page mid-tone.
  React.useEffect(() => {
    return () => stopTone();
  }, []);

  // Plays a tone and marks its button as playing until it ends. playId makes
  // sure a tone that got cut off by a newer one can't clear the newer one's
  // "playing" state when it finishes.
  async function play(key, freq, withNoise, durationMs = TONE_MS) {
    const playId = ++playIdRef.current;
    setPlayingKey(key);
    await playTone(freq, durationMs, { withNoise });
    if (playIdRef.current === playId) {
      setPlayingKey(null);
    }
  }

  function stop() {
    playIdRef.current++;
    stopTone();
    setPlayingKey(null);
  }

  // Each play button works as a toggle: click again while it's playing to stop.
  function toggle(key, freq, withNoise, durationMs) {
    if (playingKey === key) stop();
    else play(key, freq, withNoise, durationMs);
  }

  function playButtonLabel(key, label) {
    return playingKey === key ? 'Stop' : label;
  }

  function newTone() {
    const next = { freq: randomFrequency(), withNoise: nextWithNoise };
    setTarget(next);
    setResult(null);
    setGuessSlider(DEFAULT_SLIDER_POS);
    play('target', next.freq, next.withNoise);
  }

  function submitGuess(e) {
    e.preventDefault();
    if (!target || result) return;
    stop();
    const accuracy = toneAccuracy(guessFreq, target.freq);
    setResult({ guess: guessFreq, accuracy });
    setSessionAccuracies([...sessionAccuracies, accuracy]);
  }

  return (
    <main>
      <HeadphonesTip />

      <section id="tone-explorer">
        <h2>Tone Explorer</h2>
        <p>
          Pick any spot on the fader and play it to learn what each part of the spectrum sounds
          like. Try comparing neighbors: 100 Hz vs. 200 Hz, or 2 kHz vs. 4 kHz.
        </p>
        <label htmlFor="explore-fader" className="form-label">Frequency (Hz)</label>
        <FrequencyFader id="explore-fader" value={exploreSlider} onChange={setExploreSlider} />
        <p className="frequency-value">{exploreFreq} Hz</p>
        <div className="practice-controls">
          <button
            type="button"
            className="btn btn-brand"
            onClick={() => toggle('explore', exploreFreq, exploreNoise, EXPLORE_TONE_MS)}
          >
            {playButtonLabel('explore', 'Play Tone')}
          </button>
          <div className="form-check">
            <input
              type="checkbox"
              id="explore-noise"
              className="form-check-input"
              checked={exploreNoise}
              onChange={(e) => setExploreNoise(e.target.checked)}
            />
            <label htmlFor="explore-noise" className="form-check-label">Add pink noise</label>
          </div>
        </div>
      </section>

      <section id="tone-challenge">
        <h2>Single Tone Challenge</h2>
        <p>
          Like one tone from a real round, but with no clock. Listen as many times as you like,
          then make your guess. Practice results aren't saved.
        </p>

        {target && (
          <form onSubmit={submitGuess}>
            <p>
              Tone type: <strong>{target.withNoise ? 'With noise' : 'Clear'}</strong>
            </p>
            <label htmlFor="challenge-fader" className="form-label">Your guess (Hz)</label>
            <FrequencyFader
              id="challenge-fader"
              value={guessSlider}
              onChange={setGuessSlider}
              disabled={!!result}
              markerFreq={result ? target.freq : null}
            />
            <p className="frequency-value">Guess: {guessFreq} Hz</p>
            {!result && (
              <div className="practice-controls">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => toggle('target', target.freq, target.withNoise)}
                >
                  {playButtonLabel('target', 'Replay Tone')}
                </button>
                <button type="submit" className="btn btn-brand">Submit Guess</button>
              </div>
            )}
          </form>
        )}

        {result && (
          <div className="practice-result" role="status">
            <p className="practice-accuracy">{formatPercent(result.accuracy)} accurate</p>
            <p>
              The tone was <strong>{target.freq} Hz</strong> (the pink line on the fader) and you
              guessed <strong>{result.guess} Hz</strong>. {describeMiss(result.guess, target.freq)}
            </p>
            <p className="practice-controls">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={() => toggle('target', target.freq, target.withNoise)}
              >
                {playButtonLabel('target', 'Hear the Tone')}
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={() => toggle('guess', result.guess, target.withNoise)}
              >
                {playButtonLabel('guess', 'Hear Your Guess')}
              </button>
            </p>
          </div>
        )}

        {(!target || result) && (
          <div className="practice-controls">
            <button type="button" className="btn btn-brand" onClick={newTone}>
              {target ? 'Next Tone' : 'Get a Tone'}
            </button>
            <div className="form-check">
              <input
                type="checkbox"
                id="challenge-noise"
                className="form-check-input"
                checked={nextWithNoise}
                onChange={(e) => setNextWithNoise(e.target.checked)}
              />
              <label htmlFor="challenge-noise" className="form-check-label">With pink noise</label>
            </div>
          </div>
        )}

        {sessionAccuracies.length > 0 && (
          <p className="mt-3 text-secondary">
            This session: {sessionAccuracies.length} {sessionAccuracies.length === 1 ? 'tone' : 'tones'} ·
            average {formatPercent(average(sessionAccuracies))} · best{' '}
            {formatPercent(Math.max(...sessionAccuracies))}
          </p>
        )}
      </section>

      <FrequencyReference />
    </main>
  );
}
