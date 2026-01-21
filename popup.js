// popup.js

const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const statusDiv = document.getElementById('status');

// Check initial state
chrome.storage.session.get(['recordingState'], (result) => {
    if (result.recordingState && result.recordingState.isRecording) {
        statusDiv.innerText = 'Capture Active!';
        startBtn.disabled = true;
        stopBtn.disabled = false;
    }
});

startBtn.addEventListener('click', async () => {
    // 1. Get the current active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab) {
        statusDiv.innerText = 'No active tab found.';
        return;
    }

    statusDiv.innerText = 'Requesting Capture ID...';

    // 2. Get the streamId for the current tab using chrome.tabCapture
    // We omit consumerTabId so the streamId is valid for the extension context (Offscreen Doc)
    chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (streamId) => {
        if (chrome.runtime.lastError) {
            statusDiv.innerText = 'Error: ' + chrome.runtime.lastError.message;
            return;
        }

        // 3. Send the streamId to the background script
        chrome.runtime.sendMessage({
            action: 'START_CAPTURE',
            streamId: streamId,
            data: { tabId: tab.id }
        }, () => {
            statusDiv.innerText = 'Capture Active!';
            startBtn.disabled = true;
            stopBtn.disabled = false;
        });
    });
});

stopBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'STOP_CAPTURE' }, () => {
        statusDiv.innerText = 'Capture Stopped';
        startBtn.disabled = false;
        stopBtn.disabled = true;
    });
});
