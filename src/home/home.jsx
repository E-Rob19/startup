import React from 'react';
import { NavLink } from 'react-router-dom';
import { AuthState } from '../login/authState';
import { SoundGlossary } from './soundGlossary';

export function Home({ userName, authState }) {
  return (
    <>
      {/* TEMPORARY: remove this repo link once it's no longer needed for grading */}
      <p id="repo-link" style={{ fontSize: '1.3em' }}>
        <strong>
          <a href="https://github.com/E-Rob19/startup" target="_blank" rel="noopener">
            View this project on GitHub
          </a>
        </strong>
      </p>
      {/* TEMPORARY: remove this line once it's no longer needed for grading */}
      <p id="author-name">CS260 Startup: Emma Robinson</p>

      <main>
        <section id="hero">
          <h1 id="site-title">EarShot</h1>
          <svg id="tone-graphic" width="200" height="80" viewBox="0 0 200 80" role="img" aria-label="Waveform of the current tone">
            <polyline points="0,40 20,10 40,70 60,10 80,70 100,10 120,70 140,10 160,70 180,40 200,40" fill="none" stroke="currentColor" strokeWidth="3" />
          </svg>
        </section>

        <section id="welcome">
          <h2>Welcome to EarShot</h2>
          <p>
            Every live sound engineer knows the moment: you're ringing out a room before doors open,
            and a frequency is feeding back somewhere in the mix, but which one is it? EarShot trains
            your ear to answer that question instantly.
          </p>
          {authState === AuthState.Authenticated ? (
            <>
              <p>Welcome back, <strong>{userName}</strong>! Ready for another round?</p>
              <p id="auth-actions" className="d-flex flex-wrap gap-2">
                <NavLink to="/game" className="btn btn-brand">Start Playing</NavLink>
                <NavLink to="/practice" className="btn btn-outline-secondary">Practice</NavLink>
              </p>
            </>
          ) : (
            <>
              <p>
                Log in or create an account below to start training and see how your ears stack up
                on the global leaderboard, or jump straight in as a guest.
              </p>
              <p id="auth-actions" className="d-flex flex-wrap gap-2">
                <NavLink to="/login" className="btn btn-brand">Login</NavLink>
                <NavLink to="/createAccount" className="btn btn-brand">Create Account</NavLink>
                <NavLink to="/game" className="btn btn-outline-secondary">Play as Guest</NavLink>
              </p>
            </>
          )}
        </section>

        <section id="how-to-play">
          <h2>How to Play</h2>
          <ol>
            <li>Log in with your account so your scores are saved to your history and the leaderboard.</li>
            <li>Start a round. Each round serves 10 tones, either isolated or mixed with noise.</li>
            <li>Listen to each tone and submit your best guess for its frequency.</li>
            <li>After all 10 tones, your round is scored on accuracy and response time, with accuracy weighted more heavily.</li>
            <li>Your score posts straight to the global leaderboard as soon as the round ends.</li>
          </ol>
        </section>

        <section id="practice-mode">
          <h2>Practice Mode</h2>
          <p>
            Want to warm up first? The Practice page has a <strong>Tone Explorer</strong>, where you
            can play any frequency on the fader to learn how the spectrum sounds, and a{' '}
            <strong>Single Tone Challenge</strong>: one tone at a time, no clock, with your accuracy
            graded and a side-by-side replay of the real tone and your guess. There's also a{' '}
            <strong>Frequency Reference</strong> for converting between notes and frequencies.
            Practice tones aren't scored or saved.
          </p>
          {authState === AuthState.Authenticated ? (
            <NavLink to="/practice" className="btn btn-brand">Go to Practice</NavLink>
          ) : (
            <p>
              <NavLink to="/login">Log in</NavLink> or{' '}
              <NavLink to="/createAccount">create an account</NavLink> to unlock Practice Mode.
            </p>
          )}
        </section>

        <SoundGlossary />
      </main>
    </>
  );
}
