/*
 * The brain: decides where to walk, what to look at and what to say.
 * Runs one animation loop and writes straight to the DOM, so React never re-renders per frame.
 */
import { applyPose, createCharacter } from './character';
import { createRenderer } from './gl';
import { SECTIONS, describe } from './lines';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const damp = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

export const startDirector = ({ canvas, actor, bubble, getText }) => {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;
  const character = createCharacter();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  const pose = {
    time: 0, phase: 0, walk: 0, bodyYaw: 0, twist: 0, headYaw: 0, headPitch: 0,
    eyeX: 0, eyeY: 0, blink: 0, wave: 0, point: 0, pointSide: 1, pointAngle: 1.2, hop: 0,
  };
  const mouse = { x: 0, y: 0, moved: -10, over: null };
  let size = { w: 0, h: 0 };
  let x = null;
  let section = SECTIONS[0];
  let focus = null;
  let pending = { element: null, since: 0 };
  let spoken = '';
  let described = null;
  let bubbleUntil = 0;
  let waveUntil = 2.8;
  let pointUntil = 0;
  let hopStart = -10;
  let nextThink = 0;
  let focusSince = 0;
  let cycle = 0;
  let scrolledAt = -10;
  let lastScrollY = window.scrollY;
  let scrollDirection = 1;
  let nextBlink = 2;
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
  };

  const setFocus = (element) => {
    if (element === focus) return;
    focus?.removeAttribute('data-guide-focus');
    focus = element;
    focus?.setAttribute('data-guide-focus', '');
    focusSince = time;
    pointUntil = element ? time + 2.2 : 0;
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
    const narrow = vw < 760;
    const zone = vw * (narrow ? 0.14 : 0.1);
    const edge = narrow ? 2 : 14;
    const targetX = section.side < 0
      ? edge + progress * zone
      : vw - size.w - edge - (1 - progress) * zone;
    if (x === null || still) x = targetX;

    const gap = targetX - x;
    const speed = clamp(gap * 3, -size.h * 2.4, size.h * 2.4);
    x += speed * dt;
    const travelling = !still && Math.abs(gap) > 6;
    const strolling = !still && time - scrolledAt < 0.18;
    pose.walk = damp(pose.walk, travelling || strolling ? 1 : 0, 9, dt);
    const cadence = travelling ? clamp(Math.abs(speed) / (size.h * 0.09), 6, 11.5) : 7.5;
    if (pose.walk > 0.02) pose.phase += cadence * dt;
    const heading = travelling ? Math.sign(gap) : scrollDirection;

    /* ---- what to look at ---- */
    const eyeLevel = { x: x + size.w / 2, y: vh - size.h * 0.86 };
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
    const bodyTarget = pose.walk > 0.35 ? heading * 1.22 : gazeYaw * 0.38;
    pose.bodyYaw = damp(pose.bodyYaw, bodyTarget, 7, dt);
    const relative = gazeYaw - pose.bodyYaw;
    const twist = clamp(relative * 0.28, -0.4, 0.4);
    // A neck only turns so far, even when the body walks the other way.
    const neckYaw = clamp(relative - twist, -1.25, 1.25);
    pose.twist = damp(pose.twist, twist, 5, dt);
    pose.headYaw = damp(pose.headYaw, neckYaw, still ? 3 : 7, dt);
    pose.headPitch = damp(pose.headPitch, gazePitch, 6, dt);
    pose.eyeX = damp(pose.eyeX, clamp((relative - pose.twist - pose.headYaw) * 2 + neckYaw * 0.4, -1, 1), 16, dt);
    pose.eyeY = damp(pose.eyeY, clamp(gazePitch * 2, -1, 1), 16, dt);

    /* ---- gestures ---- */
    if (time > nextBlink + 0.14) nextBlink = time + 1.8 + Math.random() * 3;
    pose.blink = time > nextBlink ? Math.sin(clamp((time - nextBlink) / 0.14, 0, 1) * Math.PI) : 0;
    const waving = !still && time < waveUntil && pose.walk < 0.4;
    pose.wave = damp(pose.wave, waving ? 1 : 0, 8, dt);
    const pointing = !still && !waving && look && time < pointUntil && pose.walk < 0.2;
    if (pointing && pose.point < 0.05) pose.pointSide = look.x > eyeLevel.x ? 1 : -1;
    if (look) {
      const up = vh - size.h * 0.65 - look.y;
      pose.pointAngle = clamp(Math.atan2(Math.abs(look.x - eyeLevel.x), -up), 0.65, 2.1);
    }
    const sameSide = look && Math.sign(look.x - eyeLevel.x) === pose.pointSide;
    pose.point = damp(pose.point, pointing && sameSide ? 1 : 0, 7, dt);
    const hopT = (time - hopStart) / 0.5;
    pose.hop = !still && hopT < 1 ? Math.sin(hopT * Math.PI) * 0.07 : 0;
    pose.time = still ? 0 : time;
    if (still) pose.walk = 0;

    applyPose(character, pose);
    renderer.render(character.root, canvas.clientWidth, canvas.clientHeight);
    actor.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;

    const showBubble = time < bubbleUntil || actor.matches(':hover');
    bubble.classList.toggle('is-open', showBubble && spoken !== '');
    const width = bubble.offsetWidth;
    const left = clamp(x + size.w / 2 - width / 2, 8, Math.max(8, vw - width - 8));
    bubble.style.transform = `translate3d(${left.toFixed(1)}px, 0, 0)`;
    bubble.style.setProperty('--tail', `${clamp(x + size.w / 2 - left, 18, width - 18)}px`);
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

  measure();
  say(getText().copy.hero);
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
      spoken = '';
      const { t, lang, copy } = getText();
      say(focus && section.id !== 'hero' ? describe(section, focus, t, lang) : copy[section.id]);
    },
    stop() {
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
