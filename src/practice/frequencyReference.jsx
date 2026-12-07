import React from 'react';
import { playTone } from '../game/audio';
import { lookupFrequency, lookupNote, MAX_LOOKUP_FREQ, MIN_LOOKUP_FREQ } from '../services/noteService';

// One row per octave. The frequencies come from lookupNote, so the chart and
// the lookup boxes can never disagree.
const CHART_OCTAVES = [
  [1, 'Sub-bass: kick drum thump, the lowest bass notes'],
  [2, 'Bass: bass guitar, the body of the kick'],
  [3, 'Low mids: low vocals, guitar body, "mud"'],
  [4, 'Mids: middle C (C4), most vocal fundamentals'],
  [5, 'Upper mids: higher vocals, snare crack'],
  [6, 'Presence: vocal clarity and definition'],
  [7, 'Brilliance: cymbals, "s" sounds (sibilance)'],
  [8, 'Air: shimmer at the very top of the mix'],
].map(([octave, description]) => ({
  octave,
  description,
  c: lookupNote(`C${octave}`).frequency,
  a: lookupNote(`A${octave}`).frequency,
}));

// 22 → "22 cents sharp", -8 → "8 cents flat", 0 → "right on the note"
function describeCents(cents) {
  if (cents === 0) return 'right on the note';
  return `${Math.abs(cents)} ${Math.abs(cents) === 1 ? 'cent' : 'cents'} ${cents > 0 ? 'sharp' : 'flat'}`;
}

// A frequency in the chart that plays when clicked.
function ChartTone({ note, freq }) {
  return (
    <button type="button" className="chart-tone" onClick={() => playTone(freq)} aria-label={`Play ${note}, ${freq} Hz`}>
      {freq} Hz
    </button>
  );
}

export function FrequencyReference() {
  // Note → frequency
  const [noteInput, setNoteInput] = React.useState('');
  const [noteResult, setNoteResult] = React.useState(null);
  const [noteError, setNoteError] = React.useState('');

  // Frequency → note
  const [freqInput, setFreqInput] = React.useState('');
  const [freqResult, setFreqResult] = React.useState(null);
  const [freqError, setFreqError] = React.useState('');

  function handleNoteLookup(e) {
    e.preventDefault();
    try {
      setNoteResult(lookupNote(noteInput));
      setNoteError('');
    } catch (err) {
      setNoteResult(null);
      setNoteError(err.message);
    }
  }

  function handleFreqLookup(e) {
    e.preventDefault();
    try {
      // Keep the frequency that was looked up with its result, so editing the
      // box afterwards doesn't change what the result says.
      setFreqResult({ freq: Number(freqInput), ...lookupFrequency(freqInput) });
      setFreqError('');
    } catch (err) {
      setFreqResult(null);
      setFreqError(err.message);
    }
  }

  return (
    <section id="frequency-reference">
      <h2>Frequency Reference</h2>
      <p>
        Convert between musical notes and frequencies to cross-check standard pitches while you
        train. Tones are generated right in your browser with the{' '}
        <a href="https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API" target="_blank" rel="noopener">Web Audio API</a>.
      </p>

      <div className="row g-4">
        <div className="col-md-6">
          <form onSubmit={handleNoteLookup}>
            <label htmlFor="note-lookup" className="form-label">Note to frequency (e.g. A4, C#3, Bb2)</label>
            <input
              type="text"
              id="note-lookup"
              placeholder="e.g. A4"
              className="form-control"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
            />
            <button type="submit" className="btn btn-brand mt-2" disabled={!noteInput.trim()}>
              Look Up Frequency
            </button>
          </form>
          {noteError && <p className="text-danger mt-2" role="alert">{noteError}</p>}
          {noteResult && (
            <p className="lookup-result mt-2" role="status">
              <strong>{noteResult.note}</strong> = <strong>{noteResult.frequency} Hz</strong>{' '}
              <small>(MIDI note {noteResult.midi})</small>{' '}
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => playTone(noteResult.frequency)}
              >
                Play
              </button>
            </p>
          )}
        </div>

        <div className="col-md-6">
          <form onSubmit={handleFreqLookup}>
            <label htmlFor="freq-lookup" className="form-label">
              Frequency to note ({MIN_LOOKUP_FREQ}–{MAX_LOOKUP_FREQ.toLocaleString()} Hz)
            </label>
            <input
              type="number"
              id="freq-lookup"
              placeholder="e.g. 1000"
              className="form-control"
              min={MIN_LOOKUP_FREQ}
              max={MAX_LOOKUP_FREQ}
              step="any"
              value={freqInput}
              onChange={(e) => setFreqInput(e.target.value)}
            />
            <button type="submit" className="btn btn-brand mt-2" disabled={!freqInput.trim()}>
              Find Nearest Note
            </button>
          </form>
          {freqError && <p className="text-danger mt-2" role="alert">{freqError}</p>}
          {freqResult && (
            <div className="lookup-result mt-2" role="status">
              <p className="mb-1">
                {freqResult.freq} Hz is closest to <strong>{freqResult.note}</strong> ({freqResult.noteFrequency} Hz),{' '}
                {describeCents(freqResult.cents)}.
              </p>
              <p className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => playTone(freqResult.freq)}
                >
                  Play {freqResult.freq} Hz
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => playTone(freqResult.noteFrequency)}
                >
                  Play {freqResult.note}
                </button>
              </p>
            </div>
          )}
        </div>
      </div>

      <h3 className="h5 mt-4">Notes by Octave</h3>
      <p className="text-secondary small">
        Each octave doubles the frequency: A3 is 220 Hz, A4 is 440 Hz, A5 is 880 Hz. Click a
        frequency to hear it.
      </p>
      <div className="table-responsive">
        <table className="table table-striped table-sm note-chart">
          <thead>
            <tr>
              <th>Octave</th>
              <th>C</th>
              <th>A</th>
              <th>What you'll hear there</th>
            </tr>
          </thead>
          <tbody>
            {CHART_OCTAVES.map(({ octave, description, c, a }) => (
              <tr key={octave}>
                <td>{octave}</td>
                <td><span className="note-name">C{octave}</span> <ChartTone note={`C${octave}`} freq={c} /></td>
                <td><span className="note-name">A{octave}</span> <ChartTone note={`A${octave}`} freq={a} /></td>
                <td>{description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
