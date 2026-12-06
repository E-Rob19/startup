import React from 'react';

// Shown on the Game and Practice pages. Laptop and phone speakers can't
// reproduce low frequencies well, so headphones make the tones much clearer.
export function HeadphonesTip() {
  return (
    <p className="headphones-tip">
      <span aria-hidden="true">🎧</span> Headphones or earbuds are recommended for the best listening experience.
    </p>
  );
}
