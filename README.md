# Browser Audio Transcriber 🎙️

A privacy-focused Chrome Extension that captures audio from any browser tab and transcribes it into text purely on the client-side using AI. 

**No server costs. No API keys. 100% Private.**

![License](https://img.shields.io/badge/license-MIT-blue.svg)

## 🚀 What is this?
This tool allows you to:
1.  **Record Audio** from any active tab (YouTube, Zoom, Meetings, Courses, etc.).
2.  **Transcribe** the speech to text in real-time.
3.  **Download** both the audio recording (`.webm`) and the full transcript (`.txt`) automatically when you finish.

## 🧠 How it Works
Unlike other tools that send your data to a cloud server (OpenAI, Deepgram, etc.), this extension runs the entire AI model **locally** in your browser.

*   **Audio Capture**: Uses the `chrome.tabCapture` API to tap into the active tab's audio stream.
*   **AI Engine**: Runs OpenAI's **Whisper** model (via [Transformers.js](https://github.com/xenova/transformers.js)) inside a Web Worker.
*   **WebAssembly**: The heavy lifting is done via WASM (ONNX Runtime), allowing near-native performance without installing anything on your OS.
*   **Parallel Processing**:
    *   One stream is downsampled to 16kHz for the AI.
    *   A parallel stream is recorded in high quality for the `.webm` download.

## 🛠️ Installation

### Prerequisites
*   Node.js & npm (for building the worker bundle)
*   Google Chrome (or Brave, Edge, Arc)

### 1. Clone & Setup
```bash
git clone https://github.com/yourusername/browser-audio-transcriber.git
cd browser-audio-transcriber
npm install
```

### 2. Build the AI Worker
The extension needs to bundle the transformers library into a single worker file.
```bash
npx esbuild worker.js --bundle --outfile=worker.bundle.js --target=es2020
```

### 3. Load into Chrome
1.  Open Chrome and navigate to `chrome://extensions`.
2.  Enable **Developer Mode** (toggle in top right).
3.  Click **Load unpacked**.
4.  Select the `browser-audio-transcriber` folder you just cloned.

## 📖 How to Use
1.  Open a tab with audio playing (e.g., a YouTube video).
2.  Click the **Transcriber Extension Icon** in your toolbar.
3.  Click **"Start Capture"**.
    *   *Note: On the very first run, it may take 10-20 seconds to cache the AI model.*
4.  Let the video play. You can see real-time logs in the extension console if you're curious!
5.  Click **"Stop Capture"** when done.
6.  **Files will automatically download**:
    *   `capture-{timestamp}.webm`: The audio recording.
    *   `transcript-{timestamp}.txt`: The generated subtitles.

## 🛡️ Privacy & Security
*   **Offline Capable**: Once the model weights are downloaded (cached on first run), the extension works entirely offline.
*   **No Data Exfiltration**: Your audio never leaves your machine. It is processed in memory and discarded.

## 🤝 Contributing
1.  Fork the repo
2.  Create your feature branch (`git checkout -b feature/amazing-feature`)
3.  Commit your changes (`git commit -m 'Add some amazing feature'`)
4.  Push to the branch (`git push origin feature/amazing-feature`)
5.  Open a Pull Request

## 📄 License
Distributed under the MIT License.
