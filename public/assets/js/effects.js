const controls = document.querySelectorAll('[data-soundtrack]');
const gauge = document.querySelector('.ignition');
const poster = gauge?.closest('.poster');
const Audio = window.AudioContext || window.webkitAudioContext;

let ctx, master, ride, suspendTimer;
let muted = false, startPending = false;
try { muted = localStorage.getItem('lm-effects-muted') === 'true'; } catch {}

function audible() {
  return !muted && !document.hidden && ctx?.state === 'running';
}

function update() {
  const label = (muted ? 'Enable' : 'Mute') + ' motorcycle ambience and effects';
  for (const control of controls) {
    control.hidden = !Audio;
    control.classList.toggle('playing', !muted);
    control.setAttribute('aria-label', label);
    control.title = label;
  }
}

function startIfReady() {
  if (!startPending || !audible()) return;
  startPending = false;
  // A brief idle on the first gesture, then only scrolling or the rev control.
  mixRide(!speed && !rev);
}

function unlock() {
  if (!Audio || muted || document.hidden || (audible() && !suspendTimer)) return;
  clearTimeout(suspendTimer);
  suspendTimer = undefined;
  if (!ctx) {
    ctx = new Audio({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    ctx.addEventListener('statechange', startIfReady);
    startPending = true;
  }
  master.gain.setTargetAtTime(.38, ctx.currentTime, .09);
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  startIfReady();
}

function pause() {
  if (!ctx) return;
  clearTimeout(suspendTimer);
  startPending = false;
  // Fade first so a pause in the middle of an exhaust pulse doesn't click.
  master.gain.setTargetAtTime(0, ctx.currentTime, .008);
  const suspend = () => {
    suspendTimer = undefined;
    master.gain.setValueAtTime(0, ctx.currentTime);
    stopRide();
    ctx.suspend().catch(update);
  };
  if (document.hidden) suspend();
  else suspendTimer = setTimeout(suspend, 55);
  update();
}

for (const control of controls) {
  control.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('lm-effects-muted', String(muted)); } catch {}
    if (muted) pause();
    else {
      startPending = true;
      unlock();
    }
    update();
  });
}

// A wheel or swipe can be the first input. Some browsers still require a
// click, tap or key press to resume audio, so keep listening until it runs.
for (const event of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click', 'wheel']) {
  document.addEventListener(event, e => {
    if (!e.isTrusted || e.target.closest?.('[data-soundtrack]')) return;
    if (event === 'wheel' && ctx) return;
    unlock();
  }, { passive: true });
}
window.addEventListener('pagehide', pause);
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  try { muted = localStorage.getItem('lm-effects-muted') === 'true'; } catch {}
  update();
  if (ctx) unlock();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  else if (ctx) unlock();
});
// Give article audio and video priority over the ride ambience.
document.addEventListener('play', event => {
  if (event.target instanceof HTMLMediaElement && !event.target.muted && audible()) {
    muted = true;
    pause();
  }
}, true);

// A light mechanical key sound with a firmer, lower click on activation.
const interactive = 'a[href],button,summary,[role="button"]';
let lastTick = -Infinity;
function tick(event) {
  if (!audible()) return;
  const target = event.target.closest(interactive);
  if (!target || target.matches(':disabled,[aria-disabled="true"],[data-soundtrack]')) return;
  const click = event.type === 'click';
  const now = ctx.currentTime;
  if (!click) {
    if (now - lastTick < .09 || performance.now() - lastScroll < 130) return;
    if (event.type === 'pointerover' && (event.pointerType === 'touch' || target.contains(event.relatedTarget))) return;
    if (event.type === 'focusin' && !target.matches(':focus-visible')) return;
    lastTick = now;
  }
  const tone = ctx.createOscillator();
  const envelope = ctx.createGain();
  tone.type = click ? 'triangle' : 'sine';
  tone.frequency.setValueAtTime(click ? 760 : 1120, now);
  tone.frequency.exponentialRampToValueAtTime(click ? 155 : 520, now + .052);
  envelope.gain.setValueAtTime(.0001, now);
  envelope.gain.exponentialRampToValueAtTime(click ? .085 : .044, now + .004);
  envelope.gain.exponentialRampToValueAtTime(.0001, now + (click ? .105 : .064));
  tone.connect(envelope).connect(master);
  tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
  tone.start(now);
  tone.stop(now + .11);
}
for (const event of ['pointerover', 'focusin', 'click']) document.addEventListener(event, tick);

// A four-stroke twin fires twice per cycle, with a short and a long gap.
// Vary the timing, pressure and texture of each exhaust pulse at idle.
function exhaust() {
  const rate = 24000;
  const buffer = ctx.createBuffer(1, rate * 6, rate);
  const samples = buffer.getChannelData(0);
  for (let cycle = 0; cycle < 60; cycle++) {
    const start = cycle * .1 + Math.random() * .003;
    for (const offset of [0, .0375]) {
      const first = Math.round((start + offset + Math.random() * .001) * rate);
      const pressure = (.83 + Math.random() * .17) * (offset ? .83 : 1);
      const pitch = 73 + Math.random() * 6;
      for (let i = 0; i < rate * .055; i++) {
        const t = i / rate;
        const phase = 2 * Math.PI * (pitch * t + .24 * (1 - Math.exp(-130 * t)));
        const pulse = Math.sin(phase) + .27 * Math.sin(phase * 1.89);
        const envelope = pressure * Math.min(1, t * 1000) * Math.exp(-95 * t);
        samples[first + i] += envelope * .75 * pulse;
      }
    }
  }
  return buffer;
}

let exhaustBuffer;
function createRide() {
  const engine = ctx.createBufferSource();
  engine.buffer = exhaustBuffer ??= exhaust();
  engine.loop = true;
  const engineLevel = ctx.createGain();
  const muffler = ctx.createBiquadFilter();
  muffler.type = 'lowpass';
  engineLevel.gain.value = 0;
  muffler.frequency.value = 310;
  engine.connect(muffler).connect(engineLevel).connect(master);
  engine.start();
  return {engine, engineLevel, muffler};
}

let rev = 0, speed = 0, releaseTimer, stopTimer;
function stopRide() {
  clearTimeout(stopTimer);
  if (!ride) return;
  ride.engine.stop();
  ride = undefined;
}

function mixRide(startup = false) {
  if (poster?.hidden) return;
  // The gauge works even when the browser blocks audio or the visitor mutes it.
  // Reserve the upper half of the dial for the manual throttle.
  const throttle = Math.max(speed * .5, rev);
  const glide = rev ? .065 : speed ? .18 : .23;
  if (gauge) {
    gauge.dispatchEvent(new CustomEvent('rpm-target', {detail: {throttle, glide}}));
  }
  if (!audible()) return;
  clearTimeout(stopTimer);
  if (startup) {
    releaseTimer = setTimeout(() => mixRide(), 115);
  } else if (!speed && !rev) {
    if (!ride) return;
    // Stop the engine loop after it has faded to silence.
    stopTimer = setTimeout(stopRide, 1100);
  }
  ride ??= createRide();
  const {engine, engineLevel, muffler} = ride;
  const now = ctx.currentTime;
  engine.playbackRate.setTargetAtTime(1 + 3.4 * throttle, now, glide);
  muffler.frequency.setTargetAtTime(310 + 700 * throttle, now, glide);
  const engineGain = startup ? .025 : Math.max(speed ? .021 + .04 * speed : 0, .095 * rev);
  engineLevel.gain.setTargetAtTime(engineGain, now, rev ? .05 : .135);
}

window.addEventListener('hero-mode', () => {
  clearTimeout(releaseTimer);
  speed = rev = 0;
  stopRide();
  gauge?.dispatchEvent(new CustomEvent('rpm-target', {detail:{throttle:0, glide:.23}}));
});

function roll(value) {
  speed = value;
  mixRide();
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => { speed = 0; mixRide(); }, 115);
}

let lastY = window.scrollY, lastScroll = -Infinity;
window.addEventListener('scroll', () => {
  const time = performance.now();
  const distance = Math.abs(window.scrollY - lastY);
  const elapsed = Math.max(8, Math.min(70, time - lastScroll));
  lastY = window.scrollY;
  lastScroll = time;
  if (!distance || poster?.hidden || (!gauge && !audible())) return;
  // Use viewport lengths per second so touch, wheel and keyboard feel alike.
  // A soft ceiling keeps abrupt anchor jumps from turning into full revs.
  const velocity = distance * 1000 / (elapsed * window.innerHeight);
  roll(velocity / (velocity + 1.25));
}, { passive: true });

window.addEventListener('engine-level', ({detail}) => {
  rev = detail;
  mixRide();
});

update();
