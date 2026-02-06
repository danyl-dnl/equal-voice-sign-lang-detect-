// 1) Paste your Teachable Machine model link here (must end with /)
const MODEL_URL = "https://teachablemachine.withgoogle.com/models/HwAfwnDEf/";
// Example:
// const MODEL_URL = "https://teachablemachine.withgoogle.com/models/abcd1234/";

let model, webcam, isRunning = false;

// Simple “stability”: only update text if we see same label a few times
let lastLabel = "";
let sameCount = 0;

const startBtn = document.getElementById("startBtn");
const stopBtn  = document.getElementById("stopBtn");

const cameraArea = document.getElementById("cameraArea");
const resultText = document.getElementById("resultText");
const resultSub  = document.getElementById("resultSub");
const confidencePill = document.getElementById("confidencePill");
const statusBox  = document.getElementById("statusBox");

startBtn.addEventListener("click", start);
stopBtn.addEventListener("click", stop);

async function start() {
  try {
    startBtn.disabled = true;
    statusBox.innerText = "Status: Loading model…";

    const modelURL = MODEL_URL + "model.json";
    const metaURL  = MODEL_URL + "metadata.json";

    model = await tmImage.load(modelURL, metaURL);

    statusBox.innerText = "Status: Starting camera…";

    webcam = new tmImage.Webcam(420, 320, true);
    await webcam.setup();   // asks permission
    await webcam.play();

    // Show webcam canvas on page
    cameraArea.innerHTML = "";
    cameraArea.appendChild(webcam.canvas);

    isRunning = true;
    stopBtn.disabled = false;

    statusBox.innerText = "Status: Running ✅ Show YES / NO / OTHER";
    resultSub.innerText = "Hold your sign steady for 1 second.";

    window.requestAnimationFrame(loop);
  } catch (err) {
    console.log(err);
    statusBox.innerText = "Status: Error ❌ (Check camera permission / model link)";
    startBtn.disabled = false;
  }
}

async function loop() {
  if (!isRunning) return;

  webcam.update();
  await predict();

  window.requestAnimationFrame(loop);
}

async function predict() {
  const predictions = await model.predict(webcam.canvas);

  // Find best prediction
  let best = predictions[0];
  for (let i = 1; i < predictions.length; i++) {
    if (predictions[i].probability > best.probability) best = predictions[i];
  }

  const label = best.className;
  const conf = best.probability;

  // Update confidence UI
  confidencePill.innerText = "Confidence: " + (conf * 100).toFixed(0) + "%";

  // Threshold + stability
  const THRESHOLD = 0.85;

  if (conf < THRESHOLD) {
    resultText.innerText = "OTHER";
    resultSub.innerText = "Not confident. Try again with better lighting.";
    lastLabel = "";
    sameCount = 0;
    return;
  }

  if (label === lastLabel) sameCount++;
  else {
    lastLabel = label;
    sameCount = 1;
  }

  // Only show final label if we saw it a few times in a row
  if (sameCount >= 5) {
    resultText.innerText = label.toUpperCase();
    resultSub.innerText = "Detected successfully ✅";
  }
}

async function stop() {
  isRunning = false;

  if (webcam) {
    try {
      webcam.stop();
    } catch (e) {}
  }

  cameraArea.innerHTML = "";
  resultText.innerText = "Stopped";
  resultSub.innerText = "Click “Start Camera” to begin again.";
  confidencePill.innerText = "Confidence: --%";

  statusBox.innerText = "Status: Stopped";
  stopBtn.disabled = true;
  startBtn.disabled = false;
}
