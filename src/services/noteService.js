// Note <-> frequency lookups. This is just math (equal temperament, A4 = 440 Hz),
// so it's computed right here instead of calling an API. The third-party API
// is Wikipedia, on the Home page (see wikipediaService.js).

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTALS = { '': 0, '#': 1, b: -1 };

// "A4" → 69, "C#3" → 49, "Bb2" → 46. Returns null if it isn't a note name.
function parseMidiNumber(note) {
  const match = /^([A-G])(#|b)?(-?\d)$/.exec(note);
  if (!match) return null;
  const [, letter, accidental = '', octave] = match;
  return (Number(octave) + 1) * 12 + SEMITONES[letter] + ACCIDENTALS[accidental];
}

// Returns { note: 'A4', frequency: 440, midi: 69 }, or throws for input that
// isn't a note name.
export function lookupNote(input) {
  const trimmed = input.trim();
  const note = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  const midi = parseMidiNumber(note);
  if (midi === null || midi < 0 || midi > 127) {
    throw new Error(`"${trimmed}" isn't a note we recognize. Try something like A4, C#3, or Bb2.`);
  }

  const frequency = midiToFrequency(midi);
  return { note, frequency, midi };
}

export const MIN_LOOKUP_FREQ = 20;
export const MAX_LOOKUP_FREQ = 20000;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// The exact frequency of a MIDI note number (69 = A4 = 440 Hz), to 2 decimals.
function midiToFrequency(midi) {
  return Math.round(440 * Math.pow(2, (midi - 69) / 12) * 100) / 100;
}

// 69 → "A4", 61 → "C#4". Octaves change at C, and MIDI 12 is C0.
function midiToNoteName(midi) {
  return `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

// The reverse of lookupNote: the nearest note to a frequency.
// Returns { note: 'B5', noteFrequency: 987.77, cents: 21 }, or throws for
// input that isn't a number in range. cents is how far the frequency is from
// that note: a cent is 1/100 of a semitone, positive = sharp (above the
// note), negative = flat (below it). It's always between -50 and +50, since
// anything further would be closer to the next note over.
export function lookupFrequency(input) {
  const freq = Number(input);
  if (!Number.isFinite(freq) || freq < MIN_LOOKUP_FREQ || freq > MAX_LOOKUP_FREQ) {
    throw new Error(`Enter a frequency from ${MIN_LOOKUP_FREQ} to ${MAX_LOOKUP_FREQ} Hz.`);
  }

  // How many semitones above or below A4 this frequency is, as a decimal.
  const exactMidi = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(exactMidi);
  return {
    note: midiToNoteName(midi),
    noteFrequency: midiToFrequency(midi),
    cents: Math.round((exactMidi - midi) * 100),
  };
}
