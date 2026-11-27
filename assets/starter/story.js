import { books } from "./books.js";

let activeBook = books[0];
let pages = activeBook.pages;

const byId = id => document.getElementById(id);
const bookshelf = byId("bookshelf");
const shelfLink = byId("shelf-link");
const reader = byId("reader");
const spread = document.querySelector(".spread");
const copy = byId("story-copy");
const label = byId("page-label");
const title = byId("story-title");
const story = byId("story-text");
const read = byId("read");
const readLabel = byId("read-label");
const previous = byId("previous");
const next = byId("next");
const counter = byId("page-counter");
const viewport = byId("scene-viewport");
const space = byId("scene-space");
const scene = byId("scene-image");
const outgoing = byId("outgoing");
const leaf = byId("turn-sheet");
const front = byId("turn-front");
const back = byId("turn-back");
const starButton = byId("star-touch");
const sparkles = byId("sparkles");
const dialog = byId("book-index");
const openIndex = byId("open-index");
const audioToggle = byId("sound");
const narration = byId("narration");
const listen = byId("listen");
const listenLabel = byId("listen-label");
const narrationProgress = byId("narration-progress");
const narrationPosition = byId("narration-position");
const narrationTime = byId("narration-time");
const narrationError = byId("narration-error");
const viewControls = byId("view-controls");
const viewerModes = byId("viewer-modes");
const artMode = byId("art-mode");
const orbitMode = byId("orbit-mode");
const autoOrbit = byId("auto-orbit");
const viewAngle = byId("view-angle");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const compactReader = matchMedia("(max-width: 1000px)");
const number = value => String(value).padStart(2, "0");
const assetName = page => page.asset ?? page.id;
const asset = page => `assets/${assetName(page)}.webp`;
const bookHash = (book, page) => `#${book.id}/${page.id}`;

let current = 0;
let requested = 0;
let requestCount = 0;
let activeTurn;
let activeFade;
let activeCopy;
let bookStage;
let artworkVisible = true;
let narrationActive = false;
let narrationStarted = false;
let playRequest = 0;

const dotButtons = [];
const chapterButtons = [];
let readyImages = [];
let stageRequest = 0;
let readerOpen = false;

function preparePageControls() {
  dotButtons.length = 0;
  chapterButtons.length = 0;
  byId("page-dots").replaceChildren();
  byId("chapter-list").replaceChildren();
  readyImages = pages.map(page => {
    const image = new Image();
    image.fetchPriority = "low";
    image.src = asset(page);
    return image.decode().catch(() => undefined);
  });

  for (const [index, page] of pages.entries()) {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "page-dot";
    dot.setAttribute("aria-label", page.name);
    dot.addEventListener("click", () => goTo(index));
    byId("page-dots").append(dot);
    dotButtons.push(dot);

    const item = document.createElement("li");
    const button = document.createElement("button");
    const thumb = document.createElement("img");
    const name = document.createElement("span");
    button.type = "button";
    button.className = "chapter-option";
    thumb.src = asset(page);
    thumb.alt = "";
    thumb.width = 58;
    thumb.height = 39;
    thumb.loading = "lazy";
    name.textContent = index === 0 ? `封面 · ${activeBook.title}` : `${page.label} · ${page.name}`;
    button.append(thumb, name);
    button.addEventListener("click", () => {
      dialog.close();
      goTo(index);
    });
    item.append(button);
    byId("chapter-list").append(item);
    chapterButtons.push(button);
  }
}

function render(index) {
  const page = pages[index];
  spread.classList.toggle("is-chapter", index > 0);
  label.textContent = index === 0 ? "有声立体绘本" : page.label;

  const titleParts = page.title.map((part, partIndex) => {
    const element = document.createElement("span");
    if (partIndex === 1) element.className = "title-accent";
    element.textContent = part;
    return element;
  });
  title.replaceChildren(...titleParts);
  title.setAttribute("aria-label", page.title.join(""));

  const lines = page.text.split("\n");
  story.replaceChildren(lines[0], document.createElement("br"), lines[1]);
  scene.src = asset(page);
  scene.alt = page.alt;
  space.style.setProperty("--star-x", `${page.star[0]}%`);
  space.style.setProperty("--star-y", `${page.star[1]}%`);
  sparkles.replaceChildren();

  const atEnd = index === pages.length - 1;
  readLabel.textContent = atEnd ? "再读一次" : index === 0 ? "翻开绘本" : "继续读";
  read.setAttribute("aria-label", readLabel.textContent);
  previous.disabled = index === 0;
  next.textContent = atEnd ? "回到封面" : "下一页";
  counter.textContent = `${index === 0 ? page.name : page.label} · ${number(index + 1)} / ${number(pages.length)}`;
  loadNarration(page);

  for (const controls of [dotButtons, chapterButtons]) {
    controls.forEach((button, position) => {
      if (position === index) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }
}

function stopTurn() {
  activeTurn?.cancel();
  activeFade?.cancel();
  activeCopy?.cancel();
  activeTurn = null;
  outgoing.hidden = true;
  leaf.hidden = true;
}

function turnPage(from, to) {
  const backwards = from > to;
  const direction = backwards ? 1 : -1;
  leaf.classList.toggle("backwards", backwards);
  outgoing.src = asset(pages[from]);
  front.style.backgroundImage = `linear-gradient(${backwards ? "to left" : "to right"}, #442c414f, transparent 36%), url("${asset(pages[from])}")`;
  back.style.backgroundImage = `linear-gradient(${backwards ? "to right" : "to left"}, #1b0d214f, transparent 40%), url("${asset(pages[to])}")`;
  outgoing.hidden = false;
  leaf.hidden = false;

  activeFade = outgoing.animate([
    { opacity: 1, offset: 0 },
    { opacity: 1, offset: .18 },
    { opacity: 0, offset: .69 },
    { opacity: 0 },
  ], { duration: 760, easing: "ease-in-out", fill: "both" });

  activeCopy = copy.animate([
    { opacity: .1, transform: "translateY(7px)" },
    { opacity: 1, transform: "translateY(0)" },
  ], { duration: 410, easing: "ease-out" });

  const turn = leaf.animate([
    { transform: "rotateY(0deg)", opacity: 1 },
    { transform: `rotateY(${direction * 81}deg) skewY(${direction * 3}deg)`, opacity: 1, offset: .54 },
    { transform: `rotateY(${direction * 167}deg)`, opacity: .82, offset: .86 },
    { transform: `rotateY(${direction * 179}deg)`, opacity: 0 },
  ], { duration: 760, easing: "cubic-bezier(.44,.09,.24,1)", fill: "both" });

  activeTurn = turn;
  turn.onfinish = () => {
    if (activeTurn === turn) stopTurn();
  };
}

async function goTo(index, { animate = true, updateHash = true } = {}) {
  if (index < 0 || index >= pages.length || index === requested) return;

  requested = index;
  const request = ++requestCount;
  await readyImages[index];
  if (request !== requestCount || index === current) return;

  const from = current;
  stopTurn();
  current = index;
  render(index);
  if (updateHash) history.replaceState(null, "", bookHash(activeBook, pages[index]));
  if (bookStage) bookStage.select(index, { animate, backwards: from > index });
  if ((!bookStage || artworkVisible) && animate && !reducedMotion.matches) turnPage(from, index);
  if (animate) turnChime();
}

function syncHash() {
  const hash = location.hash.slice(1);
  if (!hash || hash === "shelf") {
    showShelf();
    return;
  }

  const [bookId, pageId] = hash.includes("/") ? hash.split("/") : [books[0].id, hash];
  const book = books.find(item => item.id === bookId);
  if (!book) {
    showShelf();
    return;
  }
  const index = Math.max(0, book.pages.findIndex(page => page.id === pageId));
  openBook(book, index);
}

const advance = () => goTo((requested + 1) % pages.length);
read.addEventListener("click", advance);
next.addEventListener("click", advance);
previous.addEventListener("click", () => goTo(requested - 1));
window.addEventListener("hashchange", syncHash);

openIndex.addEventListener("click", () => dialog.showModal());
byId("close-index").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
});

window.addEventListener("keydown", event => {
  if (!readerOpen || dialog.open || event.target.matches?.("input, select") ||
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    goTo(requested + (event.key === "ArrowRight" ? 1 : -1));
  }
});

let swipe;
let suppressStarUntil = 0;

viewport.addEventListener("pointermove", event => {
  if (bookStage || event.pointerType !== "mouse" || reducedMotion.matches) return;
  const box = viewport.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - .5;
  const y = (event.clientY - box.top) / box.height - .5;
  space.style.setProperty("--tilt-x", `${-y * 11}deg`);
  space.style.setProperty("--tilt-y", `${x * 13}deg`);
});

viewport.addEventListener("pointerleave", () => {
  space.style.removeProperty("--tilt-x");
  space.style.removeProperty("--tilt-y");
});

viewport.addEventListener("pointerdown", event => {
  if (bookStage || event.button !== 0 || !event.isPrimary || dialog.open) return;
  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
});

viewport.addEventListener("pointerup", event => {
  if (swipe?.id !== event.pointerId) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) < 38 || Math.abs(dx) < Math.abs(dy) * 1.45) return;
  suppressStarUntil = performance.now() + 400;
  goTo(requested + (dx < 0 ? 1 : -1));
});

viewport.addEventListener("pointercancel", () => { swipe = null; });

starButton.addEventListener("click", lightArtworkStar);

function lightArtworkStar() {
  if (performance.now() < suppressStarUntil) return;
  starChime();
  if (reducedMotion.matches) {
    starButton.animate([{ backgroundColor: "#ffce8660" }, { backgroundColor: "transparent" }], { duration: 300 });
    return;
  }

  sparkles.replaceChildren();
  for (let index = 0; index < 12; index++) {
    const particle = document.createElement("span");
    particle.className = "sparkle";
    particle.textContent = index % 2 ? "·" : "✦";
    particle.style.fontSize = `${8 + (index % 4) * 3}px`;
    sparkles.append(particle);
    const angle = index / 12 * 2 * Math.PI;
    const distance = 38 + index % 4 * 14;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    const flight = particle.animate([
      { opacity: 0, transform: "translate(-50%, -50%) scale(.5)" },
      { opacity: 1, offset: .22 },
      { opacity: 0, transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(.65)` },
    ], { duration: 720 + (index % 4) * 65, easing: "ease-out" });
    flight.onfinish = () => particle.remove();
  }
}

const AudioEngine = window.AudioContext || window.webkitAudioContext;
let audio;
let volume;
let soundOn = false;
let ambientTimer;

function note(frequency, when, duration, strength, shape = "sine") {
  if (!soundOn || audio?.state !== "running" || document.hidden) return;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  oscillator.type = shape;
  oscillator.frequency.value = frequency;
  envelope.gain.value = 0;
  envelope.gain.setValueAtTime(.0001, when);
  envelope.gain.exponentialRampToValueAtTime(strength, when + .035);
  envelope.gain.exponentialRampToValueAtTime(.0001, when + duration);
  oscillator.connect(envelope).connect(volume);
  oscillator.start(when);
  oscillator.stop(when + duration + .02);
}

function ambient() {
  if (!soundOn) return;
  const now = audio.currentTime;
  note(196, now, 4.6, .10);
  note(293.66, now + .28, 4.9, .062);
  note(392, now + .64, 3.5, .026);
}

function starChime() {
  if (!soundOn) return;
  const now = audio.currentTime;
  [659.25, 880, 1174.66].forEach((frequency, index) => note(frequency, now + index * .09, 1.25, .13, "triangle"));
}

function turnChime() {
  if (!soundOn) return;
  const now = audio.currentTime;
  note(440, now, .65, .12);
  note(554.37, now + .10, .8, .08);
}

if (AudioEngine) {
  audioToggle.hidden = false;
  audioToggle.addEventListener("click", async () => {
    if (audioToggle.disabled) return;
    audioToggle.disabled = true;
    try {
      if (soundOn) {
        soundOn = false;
        clearInterval(ambientTimer);
        await audio.suspend();
      } else {
        audio ??= new AudioEngine();
        if (!volume) {
          volume = audio.createGain();
          volume.gain.value = .28;
          volume.connect(audio.destination);
        }
        await audio.resume();
        soundOn = audio.state === "running";
        if (soundOn) {
          starChime();
          ambient();
          ambientTimer = setInterval(ambient, 6400);
        }
      }
    } catch {
      soundOn = false;
    } finally {
      audioToggle.setAttribute("aria-pressed", String(soundOn));
      audioToggle.disabled = false;
    }
  });
}

function timeLabel(seconds) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(total / 60)}:${number(total % 60)}`;
}

function syncNarration() {
  const hasDuration = Number.isFinite(narration.duration) && narration.duration > 0;
  listenLabel.textContent = narrationActive ? "暂停朗读" : "听绘本";
  listen.setAttribute("aria-pressed", String(narrationActive));
  narrationProgress.hidden = !narrationStarted;
  narrationPosition.disabled = !hasDuration;
  narrationPosition.max = String(hasDuration ? narration.duration : 1);
  narrationPosition.value = String(hasDuration ? narration.currentTime : 0);
  narrationTime.textContent = `${timeLabel(narration.currentTime)} / ${timeLabel(narration.duration)}`;
}

function playNarration() {
  const request = ++playRequest;
  narrationStarted = true;
  narrationActive = true;
  narrationError.hidden = true;
  if (narration.ended) narration.currentTime = 0;
  syncNarration();
  narration.play().catch(error => {
    if (request !== playRequest || error.name === "AbortError") return;
    narrationActive = false;
    narrationError.hidden = false;
    syncNarration();
  });
}

function loadNarration(page) {
  const root = document.documentElement.dataset.narrationRoot ?? "assets/voice/";
  narration.src = `${root}${assetName(page)}.mp3?v=2`;
  narrationError.hidden = true;
  if (narrationActive) playNarration();
  else syncNarration();
}

listen.hidden = false;
function placeListenButton() {
  if (compactReader.matches) byId("stage-listen-slot").append(listen);
  else document.querySelector(".story-actions").prepend(listen);
}
compactReader.addEventListener("change", placeListenButton);
placeListenButton();
listen.addEventListener("click", () => {
  if (!narrationActive) {
    playNarration();
    return;
  }
  playRequest++;
  narrationActive = false;
  narration.pause();
  syncNarration();
});

for (const event of ["loadedmetadata", "durationchange", "timeupdate"]) {
  narration.addEventListener(event, syncNarration);
}
narration.addEventListener("ended", () => {
  if (!narrationActive) return;
  if (requested < pages.length - 1) goTo(requested + 1);
  else {
    narrationActive = false;
    syncNarration();
  }
});
narrationPosition.addEventListener("input", () => {
  narration.currentTime = Number(narrationPosition.value);
});

function toggleStageControls(enabled) {
  viewport.classList.toggle("has-3d", enabled);
  viewControls.hidden = !enabled;
  viewerModes.hidden = !enabled;
  document.querySelector(".orbit-guide").hidden = !enabled;
  document.querySelector(".fallback-guide").hidden = enabled;
  starButton.hidden = enabled && !artworkVisible;
  starButton.tabIndex = enabled ? -1 : 0;
}

autoOrbit.addEventListener("click", () => bookStage?.setAuto(autoOrbit.getAttribute("aria-pressed") !== "true"));
artMode.addEventListener("click", () => bookStage?.align("home"));
orbitMode.addEventListener("click", () => { if (artworkVisible) bookStage?.align("front"); });
viewAngle.addEventListener("change", () => {
  if (viewAngle.value) bookStage?.align(viewAngle.value);
  viewAngle.value = "";
});
byId("light-star").addEventListener("click", () => bookStage?.flash());

function buildShelf() {
  const cards = byId("shelf-grid");
  for (const [index, book] of books.entries()) {
    const card = document.createElement("a");
    card.className = "book-card";
    card.href = bookHash(book, book.pages[0]);
    card.setAttribute("aria-label", `打开绘本《${book.title}》`);
    const image = document.createElement("img");
    image.src = asset(book.pages[0]);
    image.alt = book.pages[0].alt;
    image.width = 1536;
    image.height = 1024;
    image.loading = index < 3 ? "eager" : "lazy";
    image.decoding = "async";
    const body = document.createElement("div");
    body.className = "book-card-body";
    const name = document.createElement("h2");
    name.className = "book-card-title";
    name.textContent = book.title;
    const description = document.createElement("p");
    description.className = "book-card-description";
    description.textContent = book.description;
    const action = document.createElement("span");
    action.className = "book-card-action";
    action.textContent = "打开绘本";
    body.append(name, description, action);
    card.append(image, body);
    cards.append(card);
  }
}

function resetReading() {
  ++requestCount;
  ++stageRequest;
  ++playRequest;
  narrationActive = false;
  narrationStarted = false;
  narration.pause();
  stopTurn();
  if (dialog.open) dialog.close();
  bookStage?.destroy();
  bookStage = null;
  artworkVisible = true;
  viewport.classList.remove("shows-artwork");
  toggleStageControls(false);
}

function showShelf() {
  if (readerOpen) resetReading();
  readerOpen = false;
  reader.hidden = true;
  bookshelf.hidden = false;
  openIndex.hidden = true;
  shelfLink.setAttribute("aria-current", "page");
  document.title = "星光书屋 · 有声立体绘本";
}

function openBook(book, index) {
  if (readerOpen && book === activeBook) {
    goTo(index, { animate: false, updateHash: false });
    return;
  }
  resetReading();
  readerOpen = true;
  activeBook = book;
  pages = book.pages;
  current = requested = index;
  bookshelf.hidden = true;
  reader.hidden = false;
  openIndex.hidden = false;
  shelfLink.removeAttribute("aria-current");
  document.title = `${book.title} · 星光书屋`;
  reader.setAttribute("aria-label", book.title);
  preparePageControls();
  render(index);
  window.scrollTo(0, 0);
  mountStage();
}

async function mountStage() {
  const ticket = ++stageRequest;
  try {
    const { createBookStage } = await import("./book3d.js");
    if (ticket !== stageRequest) return;
    const stage = await createBookStage(byId("scene-stage"), {
      book: activeBook.id,
      artwork: pages.map(assetName),
      index: current,
      reduceMotion: reducedMotion,
      onStar: () => { if (artworkVisible) lightArtworkStar(); else starChime(); },
      onAutoChange: enabled => {
        if (ticket === stageRequest) autoOrbit.setAttribute("aria-pressed", String(enabled));
      },
      onArtworkChange: visible => {
        if (ticket !== stageRequest) return;
        artworkVisible = visible;
        viewport.classList.toggle("shows-artwork", visible);
        starButton.hidden = !visible;
        artMode.setAttribute("aria-pressed", String(visible));
        orbitMode.setAttribute("aria-pressed", String(!visible));
      },
      onUnavailable: () => {
        if (ticket !== stageRequest) return;
        bookStage = null;
        toggleStageControls(false);
      },
    });
    if (ticket !== stageRequest) {
      stage?.destroy();
      return;
    }
    bookStage = stage;
    if (stage) {
      stage.select(current, { animate: false, backwards: false });
      autoOrbit.setAttribute("aria-pressed", "false");
      toggleStageControls(true);
    }
  } catch (error) {
    if (ticket !== stageRequest) return;
    console.warn("Unable to start the 3D book view", error);
    toggleStageControls(false);
  }
}

buildShelf();
syncHash();
