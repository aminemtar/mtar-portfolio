import React, { useEffect, useRef, useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { startDirector } from './director';
import { copyFor } from './lines';
import './guide.css';

const KEY = 'portfolio-guide';

const readHidden = () => {
  try {
    return localStorage.getItem(KEY) === 'off';
  } catch {
    return false;
  }
};

export const Guide = () => {
  const { t, lang } = useT();
  const copy = copyFor(lang);
  const [hidden, setHidden] = useState(readHidden);
  const [unsupported, setUnsupported] = useState(false);
  const actor = useRef(null);
  const stage = useRef(null);
  const bubble = useRef(null);
  const director = useRef(null);
  const text = useRef(null);

  useEffect(() => {
    text.current = { t, lang, copy };
    director.current?.refresh();
  }, [t, lang, copy]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, hidden ? 'off' : 'on');
    } catch {
      /* private mode: the choice just is not remembered */
    }
    if (hidden || unsupported) return undefined;
    // A fresh canvas per mount keeps the WebGL context clean across hide/show.
    const canvas = document.createElement('canvas');
    stage.current.appendChild(canvas);
    director.current = startDirector({
      canvas,
      actor: actor.current,
      bubble: bubble.current,
      getText: () => text.current,
      onError: () => setUnsupported(true),
    });
    if (!director.current) queueMicrotask(() => setUnsupported(true));
    const lost = (e) => {
      e.preventDefault();
      setUnsupported(true);
    };
    canvas.addEventListener('webglcontextlost', lost);
    document.body.classList.add('has-guide');
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      director.current?.stop();
      director.current = null;
      canvas.remove();
      document.body.classList.remove('has-guide');
    };
  }, [hidden, unsupported]);

  if (unsupported) return null;

  if (hidden) {
    return (
      <button type="button" className="guide-show" onClick={() => setHidden(false)}>
        🚶 {copy.show}
      </button>
    );
  }

  return (
    <div className="guide">
      <div ref={bubble} className="guide-bubble" aria-hidden="true" />
      <div ref={actor} className="guide-actor">
        <div className="guide-shadow" />
        <div ref={stage} className="guide-stage" aria-hidden="true" />
        <button
          type="button"
          className="guide-hit"
          aria-label={copy.label}
          onClick={() => director.current?.advance()}
        />
        <button type="button" className="guide-close" aria-label={copy.hide} title={copy.hide} onClick={() => setHidden(true)}>
          ×
        </button>
      </div>
    </div>
  );
};
