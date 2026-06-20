// Web Audio lookahead scheduler — keeps beats accurate regardless of JS timer drift
const LOOKAHEAD_MS   = 25.0;  // how often the scheduler fires (ms)
const SCHEDULE_AHEAD = 0.1;   // how far ahead to schedule beats (seconds)

let audioCtx     = null;
let bpm          = 120;
let beatsPerBar  = 4;
let currentBeat  = 0;
let isPlaying    = false;
let nextBeatTime = 0;
let schedTimer   = null;
let beatEls      = [];

function ctx() {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

// Synthesize a damped-sine woodblock click into a buffer
function makeClick(isAccent) {
  const ac       = ctx();
  const duration = 0.06;
  const len      = Math.ceil(ac.sampleRate * duration);
  const buf      = ac.createBuffer(1, len, ac.sampleRate);
  const data     = buf.getChannelData(0);
  const freq     = isAccent ? 1400 : 900;
  const decay    = isAccent ? 70 : 90;

  for (let i = 0; i < len; i++) {
    const t = i / ac.sampleRate;
    data[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-decay * t);
  }
  return buf;
}

function scheduleClick(time, isAccent) {
  const ac  = ctx();
  const src = ac.createBufferSource();
  src.buffer = makeClick(isAccent);

  const gain = ac.createGain();
  gain.gain.value = isAccent ? 1.0 : 0.6;

  src.connect(gain);
  gain.connect(ac.destination);
  src.start(time);
}

function flashBeat(beatIndex) {
  beatEls.forEach((el, i) => el.classList.toggle('active', i === beatIndex));
}

function scheduleBeat(beatIndex, time) {
  scheduleClick(time, beatIndex === 0);

  const delayMs = Math.max(0, (time - ctx().currentTime) * 1000);
  setTimeout(() => flashBeat(beatIndex), delayMs);
}

function scheduler() {
  const ac = ctx();
  while (nextBeatTime < ac.currentTime + SCHEDULE_AHEAD) {
    scheduleBeat(currentBeat, nextBeatTime);
    nextBeatTime += 60.0 / bpm;
    currentBeat   = (currentBeat + 1) % beatsPerBar;
  }
  schedTimer = setTimeout(scheduler, LOOKAHEAD_MS);
}

function start() {
  if (isPlaying) return;
  const ac = ctx();
  if (ac.state === 'suspended') ac.resume();
  isPlaying    = true;
  currentBeat  = 0;
  nextBeatTime = ac.currentTime + 0.05;
  scheduler();
  updatePlayBtn();
}

function stop() {
  if (!isPlaying) return;
  isPlaying = false;
  clearTimeout(schedTimer);
  beatEls.forEach(el => el.classList.remove('active'));
  updatePlayBtn();
}

function toggle() {
  isPlaying ? stop() : start();
}

function setBpm(v) {
  bpm = Math.max(30, Math.min(300, Math.round(v)));
  document.getElementById('bpm-display').textContent = bpm;
  document.getElementById('bpm-slider').value = bpm;
}

function setBeatsPerBar(n) {
  beatsPerBar = Math.max(1, Math.min(12, n));
  currentBeat = 0;
  document.getElementById('ts-num').textContent = beatsPerBar;
  renderBeatDots();
}

function renderBeatDots() {
  const row = document.getElementById('beat-row');
  row.innerHTML = '';
  beatEls = [];
  for (let i = 0; i < beatsPerBar; i++) {
    const dot = document.createElement('div');
    dot.className = 'beat-dot' + (i === 0 ? ' accent' : '');
    row.appendChild(dot);
    beatEls.push(dot);
  }
}

function updatePlayBtn() {
  const btn = document.getElementById('btn-play');
  btn.textContent = isPlaying ? '⏹' : '▶';
  btn.classList.toggle('playing', isPlaying);
}

// Tap tempo — average last 8 taps, expire after 2.5 s of silence
let tapTimes = [];
function tap() {
  const now = performance.now();
  tapTimes = tapTimes.filter(t => now - t < 2500);
  tapTimes.push(now);
  if (tapTimes.length >= 2) {
    let sum = 0;
    for (let i = 1; i < tapTimes.length; i++) sum += tapTimes[i] - tapTimes[i - 1];
    setBpm(Math.round(60000 / (sum / (tapTimes.length - 1))));
  }
  if (tapTimes.length > 8) tapTimes = tapTimes.slice(-8);
}

// Hold-to-repeat for +/− buttons
function holdAdj(delta) {
  setBpm(bpm + delta);
  const interval = setInterval(() => setBpm(bpm + delta), 80);
  const cancel = () => clearInterval(interval);
  document.addEventListener('pointerup',     cancel, { once: true });
  document.addEventListener('pointercancel', cancel, { once: true });
}

// Drag BPM number vertically to change value
let drag = null;
const bpmDisplay = document.getElementById('bpm-display');

bpmDisplay.addEventListener('pointerdown', e => {
  drag = { y: e.clientY, bpm };
  bpmDisplay.setPointerCapture(e.pointerId);
  bpmDisplay.style.cursor = 'ns-resize';
});
bpmDisplay.addEventListener('pointermove', e => {
  if (!drag) return;
  setBpm(drag.bpm + Math.round((drag.y - e.clientY) / 1.5));
});
bpmDisplay.addEventListener('pointerup',     () => { drag = null; });
bpmDisplay.addEventListener('pointercancel', () => { drag = null; });

// Scroll wheel on BPM number
bpmDisplay.addEventListener('wheel', e => {
  e.preventDefault();
  setBpm(bpm - Math.sign(e.deltaY));
}, { passive: false });

// Controls
document.getElementById('btn-play').addEventListener('click', toggle);
document.getElementById('btn-tap').addEventListener('click', tap);
document.getElementById('bpm-slider').addEventListener('input', e => setBpm(+e.target.value));
document.getElementById('btn-minus').addEventListener('pointerdown', () => holdAdj(-1));
document.getElementById('btn-plus').addEventListener('pointerdown',  () => holdAdj(+1));
document.getElementById('ts-minus').addEventListener('click', () => setBeatsPerBar(beatsPerBar - 1));
document.getElementById('ts-plus').addEventListener('click',  () => setBeatsPerBar(beatsPerBar + 1));

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.target !== document.body && e.target.tagName !== 'BODY') return;
  if (e.key === ' ')          { e.preventDefault(); toggle(); }
  if (e.key === 'ArrowUp')    { e.preventDefault(); setBpm(bpm + 1); }
  if (e.key === 'ArrowDown')  { e.preventDefault(); setBpm(bpm - 1); }
  if (e.key === 't' || e.key === 'T') tap();
});

// Boot
renderBeatDots();

// PWA install
(function () {
  if (window.matchMedia('(display-mode: standalone)').matches) return;

  const btn = document.getElementById('install-btn');
  let prompt;

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  if (isIOS) {
    btn.textContent = '⊕ Install';
    btn.hidden = false;
    btn.addEventListener('click', () => alert('Tap the Share icon ⎋, then "Add to Home Screen".'));
    return;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    btn.hidden = false;
  });

  window.addEventListener('appinstalled', () => { btn.hidden = true; prompt = null; });

  btn.addEventListener('click', async () => {
    if (!prompt) return;
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') btn.hidden = true;
    prompt = null;
  });
}());
