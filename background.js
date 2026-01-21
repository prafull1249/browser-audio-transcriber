// background.js - orchestrates capture and download


let offscreenCreating = null; // Promise to track offscreen creation

// Ensure the offscreen document exists
async function setupOffscreenDocument(path) {
  // Check if an offscreen document is already open
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [path]
  });

  if (existingContexts.length > 0) {
    return;
  }

  // create offscreen document
  if (offscreenCreating) {
    await offscreenCreating;
  } else {
    offscreenCreating = chrome.offscreen.createDocument({
      url: path,
      reasons: [chrome.offscreen.Reason.USER_MEDIA],
      justification: 'Recording tab audio for transcription',
    });
    await offscreenCreating;
    offscreenCreating = null;
  }
}

// Listen for messages from popup or offscreen
chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
  if (message.action === 'START_CAPTURE') {
    console.log('Background: Received START_CAPTURE');
    const streamId = message.streamId;
    await setupOffscreenDocument('offscreen.html');

    // Forward the stream ID to the offscreen document to start gum
    chrome.runtime.sendMessage({
      action: 'INIT_RECORDING',
      streamId: streamId,
      data: message.data
    });

    // Save state
    await chrome.storage.session.set({ recordingState: { isRecording: true, tabId: message.data.tabId } });

  } else if (message.action === 'STOP_CAPTURE') {
    console.log('Background: Received STOP_CAPTURE. Notifying offscreen...');
    chrome.runtime.sendMessage({ action: 'STOP_RECORDING' });

    // Clear state
    await chrome.storage.session.remove('recordingState');

    // NOTE: We do NOT close the document here. We wait for 'DOWNLOAD_COMPLETE'
    // form the offscreen doc (triggered by recorder.onstop)

  } else if (message.action === 'TRANSCRIPT_UPDATE') {
    console.log('TRANSCRIPT RECEIVED:', message.text);

  } else if (message.action === 'DOWNLOAD_COMPLETE') {
    const timestamp = Date.now();

    // Download Audio
    chrome.downloads.download({
      url: message.audioDataUrl,
      filename: `capture-${timestamp}.webm`
    });

    // Download Transcript
    chrome.downloads.download({
      url: message.transcriptDataUrl,
      filename: `transcript-${timestamp}.txt`
    });

    // Close offscreen document now that files are handed off
    setTimeout(() => { chrome.offscreen.closeDocument(); }, 1000);
  }
});
