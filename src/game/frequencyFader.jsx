import React from 'react';

// The log-scale frequency slider, shared by the Game and Practice pages.

export const DEFAULT_SLIDER_POS = 447; // about 440 Hz

// Fader tick labels and where they sit along the slider (0 = left, 1 = right).
const FADER_TICKS = [
  ['20 Hz', 0],
  ['50', 0.1326],
  ['100', 0.233],
  ['500', 0.466],
  ['1k', 0.5663],
  ['5k', 0.7993],
  ['10k', 0.8997],
  ['20k', 1],
];

// The slider runs 0–1000; this maps it onto 20 Hz–20 kHz on a log scale.
export function sliderToFreq(pos) {
  return Math.round(20 * Math.pow(1000, pos / 1000));
}

// The reverse: where a frequency sits on the 0–1000 slider.
export function freqToSlider(freq) {
  return (1000 * Math.log(freq / 20)) / Math.log(1000);
}

// CSS left offset for a point along the track. The 13px insets are half the
// thumb's width: the thumb's center can't reach the very ends of the input.
function trackPosition(fraction) {
  return `calc(13px + (100% - 26px) * ${fraction})`;
}

// id goes on the <input> so a <label htmlFor> can point at it. Each fader on
// a page needs its own id, which is why the styling uses classes instead.
// markerFreq (optional) draws a marker on the track, e.g. the real tone after a guess.
export function FrequencyFader({ id, value, onChange, disabled, markerFreq }) {
  return (
    <div className="fader">
      <div className="tick-row" aria-hidden="true">
        {FADER_TICKS.map(([label, pos]) => (
          <span key={label} className="tick major" style={{ left: trackPosition(pos) }}>
            <span className="tick-label">{label}</span>
            <span className="tick-mark"></span>
          </span>
        ))}
      </div>
      <div className="fader-track">
        <input
          type="range"
          id={id}
          className="frequency-fader"
          min="0"
          max="1000"
          step="1"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          disabled={disabled}
        />
        {markerFreq && (
          <span
            className="fader-marker"
            style={{ left: trackPosition(freqToSlider(markerFreq) / 1000) }}
            aria-hidden="true"
          ></span>
        )}
      </div>
    </div>
  );
}
