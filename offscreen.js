// offscreen.js

let audioContext;
let mediaStream;
let source;
let whisperWorker;
let processor;
let recorder; // Restore MediaRecorder for file download
let audioChunks = []; // Store recorded audio file
let transcriptText = ""; // Accumulate transcript
let pcmData = []; // Store raw float data for AI
let isProcessing = false;




function log(msg) {
    const debug = document.getElementById('debug');
    if (debug) debug.innerText += msg + '\n';
    console.log('[Offscreen]', msg);
    // Forward logs to popup if needed, or just console
}

chrome.runtime.onMessage.addListener(async (message) => {
    if (message.action === 'INIT_RECORDING') {
        startRecording(message.streamId);
    } else if (message.action === 'STOP_RECORDING') {
        stopRecording();
    }
});

async function startRecording(streamId) {
    try {
        log('Starting recording with streamId: ' + streamId);

        // 1. Get the media stream using the ID from tabCapture
        // NOTE: We MUST request video for tab capture sources, even if we only want audio.
        // Otherwise it fails with "Error starting tab capture" or "InvalidConstraint".
        mediaStream = await navigator.mediaDevices.getUserMedia({
            audio: {
                mandatory: {
                    chromeMediaSource: 'tab',
                    chromeMediaSourceId: streamId
                }
            },
            video: {
                mandatory: {
                    chromeMediaSource: 'tab',
                    chromeMediaSourceId: streamId
                }
            }
        });

        log('MediaStream acquired');

        // 2. Create Audio Context to process (and play back) the audio
        audioContext = new AudioContext(); // Defaults to 48kHz usually

        // 3. Create a source from the stream
        source = audioContext.createMediaStreamSource(mediaStream);

        // 4. CRITICAL: Connect to destination to hear the audio
        source.connect(audioContext.destination);

        // 5. Initialize Whisper Worker
        if (!whisperWorker) {
            whisperWorker = new Worker('worker.bundle.js');
            whisperWorker.onmessage = (e) => {
                const msg = e.data;
                if (msg.status === 'ready') {
                    log('Whisper model loaded!');
                } else if (msg.status === 'progress') {
                    // log(`Loading model: ${Math.round(msg.progress)}%`);
                } else if (msg.status === 'complete') {
                    log(`TRANSCRIPT: ${msg.output.text}`);

                    // Accumulate transcript
                    transcriptText += msg.output.text + "\n";

                    // Trigger download of this transcript if we wanted, or send to UI
                    chrome.runtime.sendMessage({
                        action: 'TRANSCRIPT_UPDATE',
                        text: msg.output.text
                    });

                    isProcessing = false;
                }
            };
            whisperWorker.postMessage({ action: 'load' });
        }

        // 6. Capture Raw Audio (PCM) via ScriptProcessor
        // Buffer size 4096 = ~0.08s at 48kHz
        processor = audioContext.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(audioContext.destination);

        processor.onaudioprocess = (e) => {
            const inputData = e.inputBuffer.getChannelData(0);

            // Downsample to 16kHz and push to buffer
            const downsampled = downsampleBuffer(inputData, audioContext.sampleRate, 16000);
            pcmData.push(...downsampled);

            // Every ~5 seconds of audio (16000 * 5 = 80000 samples), send to worker
            if (pcmData.length > 16000 * 5 && !isProcessing) {
                log('Sending chunk to Whisper...');
                isProcessing = true;
                const audioToSend = new Float32Array(pcmData);

                // CRITICAL: Keep last 0.5s (8000 samples) for overlap
                // This prevents words from being cut off at the chunk boundary
                const overlap = 8000;
                if (pcmData.length > overlap) {
                    pcmData = pcmData.slice(-overlap);
                } else {
                    pcmData = [];
                }

                whisperWorker.postMessage({
                    action: 'transcribe',
                    audio: audioToSend
                });
            }
        };

        // 7. Start MediaRecorder for File Download (Parallel)
        // We use the same audio-only strategy as before
        const audioTracks = mediaStream.getAudioTracks();
        const audioStream = new MediaStream(audioTracks);

        let options = { mimeType: 'audio/webm' };
        if (!MediaRecorder.isTypeSupported('audio/webm')) {
            options = undefined;
        }

        recorder = new MediaRecorder(audioStream, options);

        recorder.ondataavailable = (e) => {
            if (e.data.size > 0) audioChunks.push(e.data);
        };

        recorder.onstop = async () => {
            // Bundle Audio
            const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
            audioChunks = [];
            const audioReader = new FileReader();

            // Bundle Transcript
            const transcriptBlob = new Blob([transcriptText], { type: 'text/plain' });
            const transcriptReader = new FileReader();

            // Wait for both to be ready
            audioReader.onloadend = () => {
                transcriptReader.onloadend = () => {
                    log('Sending finished files to background...');
                    chrome.runtime.sendMessage({
                        action: 'DOWNLOAD_COMPLETE',
                        audioDataUrl: audioReader.result,
                        transcriptDataUrl: transcriptReader.result
                    });
                };
                transcriptReader.readAsDataURL(transcriptBlob);
            };
            audioReader.readAsDataURL(audioBlob);
        };

        recorder.start();

        document.getElementById('status').innerText = 'Recording Active...';
        document.getElementById('status').className = 'status recording';

        // Handle stream ending (e.g. user closes tab)
        mediaStream.getAudioTracks()[0].onended = () => {
            log('Stream ended by user/browser');
            stopRecording();
        };

    } catch (err) {
        log(`Error starting recording: ${err.name} - ${err.message}`);
    }
}

function stopRecording() {
    log('Stopping recording');

    if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
        recorder = null;
    }

    if (processor) {
        processor.disconnect();
        processor = null;
    }

    if (source) {
        source.disconnect();
        source = null;
    }

    if (mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop());
        mediaStream = null;
    }

    if (audioContext) {
        audioContext.close();
        audioContext = null;
    }

    document.getElementById('status').innerText = 'Idle';
    document.getElementById('status').className = 'status idle';
}

// Simple valid downsampler
function downsampleBuffer(buffer, sampleRate, outSampleRate) {
    if (outSampleRate === sampleRate) {
        return buffer;
    }
    if (outSampleRate > sampleRate) {
        throw new Error("Downsampling rate show be smaller than original sample rate");
    }
    const sampleRateRatio = sampleRate / outSampleRate;
    const newLength = Math.round(buffer.length / sampleRateRatio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < result.length) {
        let nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
        // Use average value of skipped samples
        let accum = 0, count = 0;
        for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
            accum += buffer[i];
            count++;
        }
        result[offsetResult] = accum / count;
        offsetResult++;
        offsetBuffer = nextOffsetBuffer;
    }
    return result;
}
