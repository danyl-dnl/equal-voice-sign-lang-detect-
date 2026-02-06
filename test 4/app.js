/***********************
  MODEL LINK
************************/
const MODEL_URL = "https://teachablemachine.withgoogle.com/models/n7WcqlIdt/"; // must end with /

/***********************
  BACKUP: If TM returns "Class 1/2/3..."
  ⚠️ If your class order differs, adjust this map.
************************/
const CLASS_FALLBACK_MAP = {
  "CLASS 1": "YES",
  "CLASS 2": "NO",
  "CLASS 3": "OTHER",
  "CLASS 4": "HELLO",
  "CLASS 5": "THANK YOU",
  "CLASS 6": "HOW ARE YOU"
};

function normalizeLabel(raw){
  const s = (raw || "OTHER").trim().toUpperCase();
  if (CLASS_FALLBACK_MAP[s]) return CLASS_FALLBACK_MAP[s];
  return s;
}

/***********************
  UI ELEMENTS
************************/
const startBtn = document.getElementById("startBtn");
const stopBtn  = document.getElementById("stopBtn");
const cardBtn  = document.getElementById("cardBtn");
const speakBtn = document.getElementById("speakBtn");

const envPill  = document.getElementById("envPill");
const permPill = document.getElementById("permPill");
const statusBox= document.getElementById("statusBox");

const cameraArea = document.getElementById("cameraArea");

const confPill = document.getElementById("confPill");
const confBar  = document.getElementById("confBar");
const stableText = document.getElementById("stableText");

const resultWord = document.getElementById("resultWord");
const resultPhrase = document.getElementById("resultPhrase");
const historyEl = document.getElementById("history");

const topPredsEl = document.getElementById("topPreds"); // ✅ debug

const overlay = document.getElementById("overlay");
const cardWord = document.getElementById("cardWord");
const cardPhrase = document.getElementById("cardPhrase");
const closeOverlayBtn = document.getElementById("closeOverlayBtn");

const langEN = document.getElementById("langEN");
const langML = document.getElementById("langML");

/***********************
  STATE
************************/
let model = null;
let webcam = null;
let running = false;

let language = "EN";
let lastLabel = "";
let stableCount = 0;

let lastSpokenLabel = "";
let lastSpokenAt = 0;

const HISTORY_MAX = 10;
let history = [];

/***********************
  PHRASES
************************/
const PHRASES_EN = {
  "YES": "Yes.",
  "NO": "No.",
  "HELLO": "Hello.",
  "THANK YOU": "Thank you.",
  "HOW ARE YOU": "How are you?",
  "OTHER": "Not sure. Please try again."
  
};

const PHRASES_ML = {
  "YES": "അതെ.",
  "NO": "അല്ല.",
  "HELLO": "ഹലോ.",
  "THANK YOU": "നന്ദി.",
    "HOW ARE YOU": "സുഖമാണോ?",
  "OTHER": "ഉറപ്പില്ല. വീണ്ടും ശ്രമിക്കുക."

};

/***********************
  SETTINGS (LESS STRICT ✅)
  This helps detect Hello/Thank you.
************************/
const THRESHOLD = 0.70;   // was 0.85 (too strict)
const STABLE_NEED = 3;    // was 6   (too strict)
const SPEAK_COOLDOWN_MS = 1400;

/***********************
  HELPERS
************************/
function setLang(newLang){
  language = newLang;
  langEN.classList.toggle("active", newLang === "EN");
  langML.classList.toggle("active", newLang === "ML");
  updateDisplayedText(currentBestLabel, currentBestConfidence);
}

function getPhrase(label){
  const L = normalizeLabel(label);
  if (language === "ML") return PHRASES_ML[L] || PHRASES_ML["OTHER"];
  return PHRASES_EN[L] || PHRASES_EN["OTHER"];
}

function pushHistory(label){
  const L = normalizeLabel(label);
  if (history[0] === L) return;
  history.unshift(L);
  history = history.slice(0, HISTORY_MAX);

  historyEl.innerHTML = "";
  history.forEach(item=>{
    const chip = document.createElement("div");
    chip.className = "chip";
    chip.textContent = item;
    historyEl.appendChild(chip);
  });
}

function speak(label){
  if (!("speechSynthesis" in window)) {
    statusBox.textContent = "Status: Text-to-speech not supported on this browser.";
    return;
  }

  const L = normalizeLabel(label);
  if (L === "OTHER") return; // ✅ don't speak OTHER

  const now = Date.now();
  if (L === lastSpokenLabel && (now - lastSpokenAt) < SPEAK_COOLDOWN_MS) return;

  const text = getPhrase(L);
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.0;
  u.pitch = 1.0;
  window.speechSynthesis.speak(u);

  lastSpokenLabel = L;
  lastSpokenAt = now;
}

/***********************
  LIVE DISPLAY
************************/
let currentBestLabel = "OTHER";
let currentBestConfidence = 0;

function updateDisplayedText(bestLabel, bestConf){
  const L = normalizeLabel(bestLabel);
  const phrase = getPhrase(L);

  resultWord.textContent = L;
  resultPhrase.textContent = phrase;

  cardWord.textContent = L;
  cardPhrase.textContent = phrase;

  const pct = Math.round((bestConf || 0) * 100);
  confPill.textContent = `Confidence: ${isFinite(pct) ? pct : "--"}%`;
  confBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
}

function setStatus(text){ statusBox.textContent = `Status: ${text}`; }

/***********************
  MAIN FLOW
************************/
startBtn.addEventListener("click", start);
stopBtn.addEventListener("click", stop);

cardBtn.addEventListener("click", () => overlay.classList.add("show"));
closeOverlayBtn.addEventListener("click", () => overlay.classList.remove("show"));
overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("show"); });

speakBtn.addEventListener("click", () => speak(currentBestLabel));

langEN.addEventListener("click", () => setLang("EN"));
langML.addEventListener("click", () => setLang("ML"));

async function start(){
  try{
    startBtn.disabled = true;
    setStatus("Loading model…");
    envPill.textContent = "Model: loading…";

    const modelURL = MODEL_URL + "model.json";
    const metaURL  = MODEL_URL + "metadata.json";

    model = await tmImage.load(modelURL, metaURL);
    envPill.textContent = "Model: loaded ✅";

    setStatus("Starting camera…");
    permPill.textContent = "Camera: requesting…";

    webcam = new tmImage.Webcam(640, 420, true);
    await webcam.setup();
    await webcam.play();

    permPill.textContent = "Camera: active ✅";

    cameraArea.innerHTML = "";
    cameraArea.appendChild(webcam.canvas);

    running = true;
    stopBtn.disabled = false;
    cardBtn.disabled = false;
    speakBtn.disabled = false;

    updateDisplayedText("OTHER", 0);
    setStatus("Running. Show YES / NO / HELLO / THANK YOU / HOW ARE YOU.");

    window.requestAnimationFrame(loop);

  } catch(err){
    console.log(err);
    startBtn.disabled = false;
    envPill.textContent = "Model: error ❌";
    permPill.textContent = "Camera: error ❌";
    setStatus("Error. Re-export model and ensure Live Server + camera permission.");
  }
}

async function loop(){
  if (!running) return;

  webcam.update();
  await predict();

  window.requestAnimationFrame(loop);
}

async function predict(){
  const preds = await model.predict(webcam.canvas);

  // ✅ Debug: show top 3 predictions always
  const sorted = [...preds].sort((a,b)=>b.probability-a.probability);
  topPredsEl.textContent =
    "Top predictions: " +
    sorted.slice(0,3)
      .map(p => `${p.className} ${(p.probability*100).toFixed(0)}%`)
      .join(" | ");

  // best
  const best = sorted[0];
  const label = normalizeLabel(best.className);
  const conf = best.probability;

  currentBestLabel = label;
  currentBestConfidence = conf;

  // if confidence low -> show clean OTHER
  if (conf < THRESHOLD){
    stableCount = 0;
    lastLabel = "";
    stableText.textContent = "unstable";
    updateDisplayedText("OTHER", 0);
    return;
  }

  if (label === lastLabel) stableCount++;
  else { lastLabel = label; stableCount = 1; }

  stableText.textContent = `${stableCount}/${STABLE_NEED}`;

  if (stableCount >= STABLE_NEED){
    updateDisplayedText(label, conf);
    pushHistory(label);
    speak(label);
  }
}

async function stop(){
  running = false;

  try { if (webcam) webcam.stop(); } catch(e){}
  cameraArea.innerHTML = "";

  stopBtn.disabled = true;
  cardBtn.disabled = true;
  speakBtn.disabled = true;
  startBtn.disabled = false;

  envPill.textContent = "Model: loaded ✅";
  permPill.textContent = "Camera: stopped";
  stableText.textContent = "--";
  topPredsEl.textContent = "Top predictions: --";

  updateDisplayedText("OTHER", 0);
  setStatus("Stopped. Click “Start Camera” to run again.");
}
