/*
 * The brain: decides where to walk, what to look at and what to say.
 * Runs one animation loop and writes straight to the DOM, so React never re-renders per frame.
 */
import { CYCLE_SECONDS, NECK_YAW, STRIDE_METRES, solvePose } from './character';
import { createRenderer, loadModel } from './gl';
import { SECTIONS, describe } from './lines';

/* The camera shows this many metres from the top of the canvas to the bottom. */
const VIEW_METRES = 1.86;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const damp = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

export const startDirector = ({ canvas, actor, bubble, getText, onError }) => {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;
  const abort = new AbortController();
  let ready = false;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  const pose = {
    time: 0, phase: 0, walk: 0, bodyYaw: 0, headYaw: 0, headPitch: 0, hop: 0,
    wave: 0, talk: 0, point: 0, pointSide: 1,
  };
  const mouse = { x: 0, y: 0, moved: -10, over: null };
  let size = { w: 0, h: 0 };
  let lane = { width: 170, center: 85 };
  const LANE_MIN_VIEWPORT = 1280;
  let snapping = false;
  let snapUntil = 0;
  const LANE_MAX = 190;
  let x = null;
  let section = SECTIONS[0];
  let focus = null;
  let pending = { element: null, since: 0 };
  let spoken = '';
  let waveUntil = 3;
  let pointUntil = 0;
  let talkUntil = 0;
  let described = null;
  let bubbleUntil = 0;
  let hopStart = -10;
  let nextThink = 0;
  let focusSince = 0;
  let cycle = 0;
  let scrolledAt = -10;
  let lastScrollY = window.scrollY;
  let scrollDirection = 1;
  let frame = 0;
  let last = performance.now();
  let time = 0;

  const measure = () => {
    size = { w: actor.offsetWidth, h: actor.offsetHeight };
  };

  const say = (lines) => {
    const key = lines.join('|');
    if (key === spoken) return;
    spoken = key;
    bubble.replaceChildren(
      ...lines.filter(Boolean).map((text, i) => {
        const el = document.createElement(i === 0 ? 'strong' : 'span');
        el.textContent = text;
        return el;
      }),
    );
    bubbleUntil = time + 6;
    talkUntil = time + 4.6;
  };

  const setFocus = (element) => {
    if (element === focus) return;
    focus?.removeAttribute('data-guide-focus');
    focus = element;
    focus?.setAttribute('data-guide-focus', '');
    focusSince = time;
    pointUntil = element ? time + 3.2 : 0;
  };

  const visibleItems = () => {
    const scope = document.querySelector(section.selector);
    if (!scope) return [];
    return Array.from(scope.querySelectorAll(section.items)).filter((el) => {
      const r = el.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      return r.width > 0 && cy > 70 && cy < window.innerHeight - 30;
    });
  };

  const think = () => {
    const probe = window.innerHeight * 0.55;
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const found = atEnd
      ? SECTIONS[SECTIONS.length - 1]
      : SECTIONS.findLast((s) => {
          const el = document.querySelector(s.selector);
          return el && el.getBoundingClientRect().top <= probe;
        });
    if (found && found !== section) {
      section = found;
      setFocus(null);
      cycle = 0;
      say(getText().copy[section.id]);
      focusSince = time;
      if (section.id === 'contact') waveUntil = time + 3;
      return;
    }

    const items = visibleItems();
    const hovered = mouse.over && document.contains(mouse.over) ? mouse.over : null;
    let wanted = hovered;
    if (!wanted && items.length) {
      if (time - scrolledAt < 1.2) {
        // While scrolling, watch whatever is closest to the reading line.
        const distance = (el) => {
          const r = el.getBoundingClientRect();
          return Math.abs(r.top + r.height / 2 - window.innerHeight * 0.45);
        };
        wanted = items.reduce((a, b) => (distance(b) < distance(a) ? b : a));
      } else if (!items.includes(focus)) {
        wanted = items[cycle % items.length];
      } else if (time - focusSince > 5) {
        cycle += 1;
        wanted = items[(items.indexOf(focus) + 1) % items.length];
      } else {
        wanted = focus;
      }
    }

    // Wait for the target to settle before committing, so fast scrolling does not flicker.
    if (wanted !== pending.element) pending = { element: wanted, since: time };
    if (wanted !== focus && (wanted === hovered || time - pending.since > 0.35) && time - focusSince > 0.5) {
      setFocus(wanted);
    }
    // Describe what he is looking at, but let the section intro be read first.
    if (focus && focus !== described && section.id !== 'hero' && (focus === hovered || time > bubbleUntil - 2.5)) {
      described = focus;
      const { t, lang } = getText();
      say(describe(section, focus, t, lang));
    }
  };

  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!ready) return;
    time += dt;
    const still = calm.matches;

    const sy = window.scrollY;
    if (Math.abs(sy - lastScrollY) > 0.5) {
      scrollDirection = Math.sign(sy - lastScrollY);
      scrolledAt = time;
      lastScrollY = sy;
    }
    if (time >= nextThink) {
      nextThink = time + 0.12;
      think();
    }

    /* ---- where to walk ---- */
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const el = document.querySelector(section.selector);
    const rect = el?.getBoundingClientRect();
    const progress = rect ? clamp((vh * 0.55 - rect.top) / rect.height, 0, 1) : 0;
    // He only walks where there is a side margin, so he never stands over text or cards.
    const away = vw < LANE_MIN_VIEWPORT;
    actor.classList.toggle('is-away', away);
    const boundsEl = document.querySelector(section.bounds || section.selector) || el;
    const bs = boundsEl ? getComputedStyle(boundsEl) : null;
    const contentLeft = boundsEl ? boundsEl.getBoundingClientRect().left + (section.bounds ? 0 : parseFloat(bs.paddingLeft) || 0) : 0;
    const contentRight = boundsEl ? boundsEl.getBoundingClientRect().right - (section.bounds ? 0 : parseFloat(bs.paddingRight) || 0) : vw;
    const laneWidth = Math.min(section.side < 0 ? contentLeft : vw - contentRight, LANE_MAX);
    lane = { width: laneWidth, center: section.side < 0 ? contentLeft - laneWidth / 2 : contentRight + laneWidth / 2 };
    const targetX = lane.center - size.w / 2;
    if (x === null || still) x = targetX;
    // Changing sides: fade out, reappear in the other margin. He never strolls across the page.
    if (!snapping && Math.abs(targetX - x) > vw * 0.3) {
      snapping = true;
      snapUntil = now + 380;
      actor.classList.add('is-hopping');
    }
    if (snapping && now >= snapUntil) {
      snapping = false;
      x = targetX;
      actor.classList.remove('is-hopping');
    }

    const gap = snapping ? 0 : targetX - x;
    const speed = clamp(gap * 3, -size.h * 1.35, size.h * 1.35);
    x += speed * dt;
    const travelling = !still && Math.abs(gap) > 6;
    const strolling = !still && time - scrolledAt < 0.18;
    pose.walk = damp(pose.walk, travelling || strolling ? 1 : 0, 9, dt);
    // Match the steps to the ground covered, so the feet do not skate.
    const stridePixels = (STRIDE_METRES / VIEW_METRES) * size.h;
    const cadence = travelling
      ? clamp((Math.abs(speed) / stridePixels) * 2 * Math.PI, 4.5, 10.5)
      : (2 * Math.PI) / CYCLE_SECONDS;
    if (pose.walk > 0.02) pose.phase += cadence * dt;
    const heading = travelling ? Math.sign(gap) : scrollDirection;

    /* ---- what to look at ---- */
    const eyeLevel = { x: x + size.w / 2, y: vh - size.h * 0.9 };
    let look = null;
    const glance = time - focusSince > 3.8 && time - focusSince < 5 && !mouse.over;
    const mouseFresh = time - mouse.moved < 1.6;
    if (actor.matches(':hover, :focus-within')) look = null;
    else if (focus && !glance) {
      const r = focus.getBoundingClientRect();
      look = { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 160) };
    } else if (mouseFresh) look = mouse;
    else if (section.id !== 'contact' && !glance) {
      look = { x: eyeLevel.x - section.side * vw * 0.3, y: vh * (0.42 + 0.12 * Math.sin(time * 0.6)) };
    }

    const reach = Math.max(220, vw * 0.24);
    const gazeYaw = look ? clamp(Math.atan2(look.x - eyeLevel.x, reach), -1.3, 1.3) : 0;
    const gazePitch = look ? clamp(-Math.atan2(eyeLevel.y - look.y, reach * 2), -0.5, 0.35) : 0.02;
    // While walking he angles toward travel; standing, his whole body helps him look.
    const bodyTarget = pose.walk > 0.35 ? heading * 1.0 : gazeYaw - clamp(gazeYaw, -0.3, 0.3) * (1 - Math.max(pose.point, pose.wave));
    pose.bodyYaw = damp(pose.bodyYaw, bodyTarget, 6, dt);
    const neckYaw = clamp(gazeYaw - pose.bodyYaw, -NECK_YAW, NECK_YAW);
    pose.headYaw = damp(pose.headYaw, neckYaw, still ? 3 : 6, dt);
    pose.headPitch = damp(pose.headPitch, gazePitch * 0.45, 5, dt);

    /* ---- gestures: wave hello, point at a new card, then talk about it ---- */
    const standing = !still && pose.walk < 0.25;
    const waving = standing && time < waveUntil;
    const pointing = standing && !waving && look && section.id !== 'hero' && time < pointUntil;
    const talking = standing && !waving && !pointing && time < talkUntil;
    if (look && pose.point < 0.05 && pose.talk < 0.05) pose.pointSide = look.x > eyeLevel.x ? 1 : -1;
    if (pointing) pose.lift = damp(pose.lift ?? 0, clamp((eyeLevel.y - look.y) / (vh * 0.5), -0.3, 1), 4, dt);
    pose.wave = damp(pose.wave, waving ? 1 : 0, 7, dt);
    pose.point = damp(pose.point, pointing ? 1 : 0, 6, dt);
    pose.talk = damp(pose.talk, talking ? 1 : 0, 5, dt);

    const hopT = (time - hopStart) / 0.5;
    pose.hop = !still && hopT < 1 ? Math.sin(hopT * Math.PI) * 0.07 : 0;
    pose.time = still ? 0 : time;
    if (still) pose.walk = 0;

    renderer.render(solvePose(pose), canvas.clientWidth, canvas.clientHeight);
    actor.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;

    const showBubble = time < bubbleUntil || actor.matches(':hover');
    bubble.classList.toggle('is-open', !away && !snapping && showBubble && spoken !== '');
    bubble.style.maxWidth = `${Math.max(120, lane.width - 14)}px`;
    const width = bubble.offsetWidth;
    const left = clamp(lane.center - width / 2, 6, Math.max(6, vw - width - 6));
    bubble.style.transform = `translate3d(${left.toFixed(1)}px, 0, 0)`;
    bubble.style.setProperty('--tail', `${clamp(lane.center - left, 14, width - 14)}px`);
  };

  const onMove = (e) => {
    if (e.pointerType === 'touch') return;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.moved = time;
  };
  const onOver = (e) => {
    const selector = SECTIONS.map((s) => s.items).join(', ');
    const item = e.target.closest?.(selector) || null;
    mouse.over = item && section && item.closest(section.selector) ? item : null;
  };
  const onVisibility = () => {
    cancelAnimationFrame(frame);
    if (!document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  actor.classList.add('is-loading');
  loadModel(`${import.meta.env.BASE_URL}guide/`, abort.signal)
    .then((model) => {
      if (abort.signal.aborted) return;
      renderer.upload(model);
      ready = true;
      waveUntil = time + 3;
      actor.classList.remove('is-loading');
      say(getText().copy.hero);
    })
    .catch(() => !abort.signal.aborted && onError());

  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerover', onOver, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  frame = requestAnimationFrame(tick);

  return {
    /* Click on the guide: hop, then lead the visitor to the next section */
    advance() {
      hopStart = time;
      const next = SECTIONS[(SECTIONS.indexOf(section) + 1) % SECTIONS.length];
      const behavior = calm.matches ? 'auto' : 'smooth';
      if (next.id === 'hero') window.scrollTo({ top: 0, behavior });
      else document.querySelector(next.selector)?.scrollIntoView({ behavior, block: 'start' });
    },
    refresh() {
      if (!ready) return;
      spoken = '';
      const { t, lang, copy } = getText();
      say(focus && section.id !== 'hero' ? describe(section, focus, t, lang) : copy[section.id]);
    },
    stop() {
      abort.abort();
      cancelAnimationFrame(frame);
      setFocus(null);
      window.removeEventListener('resize', measure);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.dispose();
    },
  };
};
