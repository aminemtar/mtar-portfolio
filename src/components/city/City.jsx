import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { INFO } from '../../data/info';
import { ProjectModal } from '../ui/ProjectModal';
import { startCity } from './engine';
import './city.css';

const MOOD_KEY = 'city-mood';
const MOOD_ORDER = ['golden', 'day', 'night'];
const readMood = () => { try { const v = localStorage.getItem(MOOD_KEY); return MOOD_ORDER.includes(v) ? v : 'golden'; } catch { return 'golden'; } };

const MoodIcon = ({ mood }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {mood === 'day' && (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>)}
    {mood === 'golden' && (<><path d="M5 18a7 7 0 0114 0" /><path d="M12 6v3M4.2 10.2l2 1.4M19.8 10.2l-2 1.4M2 18h20M6 21h12" /></>)}
    {mood === 'night' && <path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" />}
  </svg>
);

const INTRO_KEY = 'city-intro-seen';
const introSeen = () => { try { return sessionStorage.getItem(INTRO_KEY) === '1'; } catch { return false; } };

const isTouch = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/* ---------- details shown when you walk into a building that is not a project ---------- */
const Panel = ({ poi, onClose, copy, lang }) => {
  const e = poi.ref;
  return (
    <div className="city-panel-backdrop" onClick={onClose}>
      <div className="city-panel" onClick={(ev) => ev.stopPropagation()} role="dialog" aria-label={poi.title}>
        <button className="city-x" onClick={onClose} aria-label={copy.close}>×</button>
        <span className="city-panel-tag" style={{ background: poi.color }}>{poi.kind === 'experience' ? copy.kinds.experience : poi.kind === 'education' ? copy.kinds.education : copy.kinds.contact}</span>
        {poi.kind === 'experience' && (
          <>
            <h2>{e.company}</h2>
            <p className="city-panel-sub">{e.role} · {e.period}</p>
            <p className="city-panel-lead">{e.summary}</p>
            {e.metrics && (
              <dl className="city-metrics">
                {e.metrics.map(([v, l]) => <div key={l}><dt>{v}</dt><dd>{l}</dd></div>)}
              </dl>
            )}
            <ul>{e.points.slice(0, 4).map((p) => <li key={p}>{p}</li>)}</ul>
            {e.stack && <div className="city-chips">{e.stack.map((s) => <span key={s}>{s}</span>)}</div>}
          </>
        )}
        {poi.kind === 'education' && (
          <>
            <h2>{e.school}</h2>
            <p className="city-panel-sub">{e.program}</p>
            <p className="city-panel-lead">{e.note}</p>
          </>
        )}
        {poi.kind === 'contact' && (
          <>
            <h2>{copy.contactTitle}</h2>
            <p className="city-panel-lead">{copy.contactSub}</p>
            <div className="city-actions">
              <a className="city-btn city-btn-dark" href={`mailto:${INFO.emails[0]}`}>{INFO.emails[0]}</a>
              <a className="city-btn" href={INFO.cv[lang]} download={INFO.cvFileName[lang]}>{copy.cv}</a>
              <a className="city-btn" href={INFO.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
              <a className="city-btn" href={INFO.github} target="_blank" rel="noreferrer">GitHub</a>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const City = ({ onClose }) => {
  const { t, lang } = useT();
  const copy = t.city;
  const canvasRef = useRef(null);
  const mapRef = useRef(null);
  const game = useRef(null);
  const closedAt = useRef(0);
  const [near, setNear] = useState(null);
  const [open, setOpen] = useState(null);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [places, setPlaces] = useState(false);
  const [running, setRunning] = useState(false);
  const [going, setGoing] = useState(null);
  const [intro, setIntro] = useState(() => !introSeen());
  const [leaving, setLeaving] = useState(false);
  const introRef = useRef(intro);
  const [mood, setMood] = useState(readMood);
  const moodRef = useRef(mood);
  moodRef.current = mood;
  const touch = useMemo(isTouch, []);
  const openRef = useRef(null);
  openRef.current = open;

  useEffect(() => {
    const instance = startCity({
      canvas: canvasRef.current,
      mood: moodRef.current,
      intro: introRef.current,
      minimap: mapRef.current,
      t,
      copy,
      onNear: setNear,
      onTravel: setGoing,
      onOpen: setOpen,
      onReady: () => setReady(true),
      onError: () => setBroken(true),
    });
    if (!instance) { queueMicrotask(() => setBroken(true)); return undefined; }
    game.current = instance;
    return () => { instance.stop(); game.current = null; };
    // the city is rebuilt when the language changes so the signs are re-written
  }, [t]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (openRef.current || performance.now() - closedAt.current < 80) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const enterCity = () => {
    if (leaving) return;
    setLeaving(true);
    game.current?.enter();
    try { sessionStorage.setItem(INTRO_KEY, '1'); } catch { /* shown again next time */ }
    window.setTimeout(() => setIntro(false), 1400);
  };

  const nextMood = () => {
    const next = MOOD_ORDER[(MOOD_ORDER.indexOf(mood) + 1) % MOOD_ORDER.length];
    setMood(next);
    game.current?.setMood(next);
    try { localStorage.setItem(MOOD_KEY, next); } catch { /* not remembered */ }
  };

  const closePanel = () => { closedAt.current = performance.now(); setOpen(null); };

  const pad = useRef(null);
  const [knob, setKnob] = useState([0, 0]);
  const onPad = (e) => {
    if (e.type === 'pointerup' || e.type === 'pointercancel') { setKnob([0, 0]); game.current?.setStick(0, 0); return; }
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
    else if (e.buttons === 0) return;
    const r = pad.current.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2); let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    setKnob([x, y]);
    game.current?.setStick(x, -y);
  };

  const hold = (method, value) => ({
    onPointerDown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); game.current?.[method](value); },
    onPointerUp: () => game.current?.[method](0),
    onPointerCancel: () => game.current?.[method](0),
  });

  const onMapClick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const id = game.current?.pickFromMap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (id) game.current.goTo(id);
  };

  const groups = useMemo(() => {
    const order = [['experience', copy.kinds.experience], ['project', copy.kinds.project], ['education', copy.kinds.education], ['contact', copy.kinds.contact]];
    const list = game.current?.pois || [];
    return order.map(([k, label]) => [label, list.filter((p) => p.kind === k)]).filter(([, l]) => l.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, copy]);

  const sections = useMemo(() => {
    const list = game.current?.pois || [];
    const first = (avenue) => list
      .filter((p) => p.avenue === avenue && p.kind !== 'contact' && p.kind !== 'education')
      .sort((a, b) => Math.hypot(a.door.x, a.door.z) - Math.hypot(b.door.x, b.door.z))[0];
    const d = copy.districts;
    const named = [['north', d.north[0]], ['east', d.east[0]], ['west', d.west[0]], ['south', d.south[0]]];
    const out = named.map(([k, label]) => { const p = first(k); return p && { key: k, label: label.toLowerCase().replace(/^\w/, (ch) => ch.toUpperCase()).replace(/ & /, ' & '), target: p.id, color: p.color }; }).filter(Boolean);
    const contact = list.find((p) => p.kind === 'contact');
    if (contact) out.push({ key: 'contact', label: copy.kinds.contact, target: contact.id, color: contact.color });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, copy]);

  if (broken) {
    return (
      <div className="city" role="dialog">
        <div className="city-fallback">
          <p>{copy.unsupported}</p>
          <button className="city-btn city-btn-dark" onClick={onClose}>{copy.back}</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`city ${intro ? 'is-intro' : ''}`} role="dialog" aria-label={copy.title}>
      <canvas ref={canvasRef} className="city-canvas" />
      {!ready && <div className="city-loading">{copy.loading}</div>}

      {intro && ready && (
        <div className={`city-intro ${leaving ? 'is-leaving' : ''}`}>
          <div className="city-intro-copy">
            <span className="city-intro-eyebrow">{copy.intro.eyebrow}</span>
            <h1>{copy.intro.name}<em>{copy.intro.city}</em></h1>
            <p>{copy.intro.lead}</p>
            <ul>{copy.intro.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
            <button type="button" className="city-intro-go" onClick={enterCity} autoFocus>
              {copy.intro.cta}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
        </div>
      )}

      <header className="city-top">
        <button className="city-btn city-btn-dark" onClick={onClose}>← {copy.back}</button>
        <div className="city-top-right">
          <button className="city-btn city-icon" onClick={nextMood} aria-label={`${copy.mood}: ${copy.moods[mood]}`} title={copy.moods[mood]}><MoodIcon mood={mood} /></button>
          <button className="city-btn" onClick={() => setPlaces(!places)} aria-expanded={places}>{copy.places}</button>
        </div>
      </header>

      <canvas ref={mapRef} className="city-map" width={360} height={360} onClick={onMapClick} aria-label={copy.map} />

      {places && (
        <nav className="city-places" aria-label={copy.places}>
          <h3>{copy.sections}</h3>
          <div className="city-sections" role="group" aria-label={copy.sections}>
            {sections.map((s) => (
              <button key={s.key} type="button" className={going && going === s.target ? 'is-on' : ''} onClick={() => { game.current?.goTo(s.target); setPlaces(false); }}>
                <i style={{ background: s.color }} />{s.label}
              </button>
            ))}
          </div>
          {groups.map(([label, list]) => (
            <div key={label}>
              <h3>{label}</h3>
              {list.map((p) => (
                <button key={p.id} onClick={() => { game.current.goTo(p.id); setPlaces(false); }}>
                  <i style={{ background: p.color }} />
                  <span>{p.title}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      )}

      {!touch && <p className="city-hint">{copy.hint}</p>}

      {(
        <div
          ref={pad}
          className="city-pad"
          onPointerDown={onPad}
          onPointerMove={onPad}
          onPointerUp={onPad}
          onPointerCancel={onPad}
        >
          <i style={{ transform: `translate(${knob[0] * 34}px, ${knob[1] * 34}px)` }} />
        </div>
      )}

      <div className="city-ctrl" aria-label={copy.controls}>
        <button type="button" {...hold('setTurn', -1)} aria-label={copy.turnLeft}>⟲</button>
        <button type="button" {...hold('setTurn', 1)} aria-label={copy.turnRight}>⟳</button>
        <button type="button" className={running ? 'is-on' : ''} aria-pressed={running} aria-label={copy.run} onClick={() => { game.current?.setRun(!running); setRunning(!running); }}>{copy.runShort}</button>
        <button type="button" {...hold('setZoom', -1)} aria-label={copy.zoomIn}>＋</button>
        <button type="button" {...hold('setZoom', 1)} aria-label={copy.zoomOut}>－</button>
      </div>

      {near && !open && (
        <button className="city-prompt" onClick={() => setOpen(near)}>
          <i style={{ background: near.color }} />
          <span>
            <strong>{near.title}</strong>
            <small>{near.subtitle}</small>
          </span>
          <em>{touch ? copy.tap : copy.press}</em>
        </button>
      )}

      {open && open.kind === 'project' && <ProjectModal project={open.ref} onClose={closePanel} />}
      {open && open.kind !== 'project' && <Panel poi={open} onClose={closePanel} copy={copy} lang={lang} />}
    </div>
  );
};

export default City;
