
import { pipeline, env } from '@xenova/transformers';

// Skip local model checks since we are running in browser
env.allowLocalModels = false;
env.useBrowserCache = true;

class PipelineFactory {
    static task = 'automatic-speech-recognition';
    static model = 'Xenova/whisper-tiny';
    static instance = null;

    static async getInstance(progress_callback = null) {
        if (this.instance === null) {
            this.instance = await pipeline(this.task, this.model, {
                quantized: true,
                progress_callback
            });
        }
        return this.instance;
    }
}

self.addEventListener('message', async (event) => {
    const message = event.data;

    // Do transcription
    if (message.action === 'transcribe') {
        const transcriber = await PipelineFactory.getInstance((data) => {
            self.postMessage({
                status: 'progress',
                ...data
            });
        });

        const audio = message.audio;

        // Run transcription
        // 'audio' should be a Float32Array of 16kHz audio
        try {
            const output = await transcriber(audio, {
                chunk_length_s: 30,
                stride_length_s: 5,
                language: 'english',
                task: 'transcribe',
                return_timestamps: true,
            });

            self.postMessage({
                status: 'complete',
                output
            });
        } catch (err) {
            self.postMessage({
                status: 'error',
                data: err.message
            });
        }
    }

    // Preload model
    if (message.action === 'load') {
        await PipelineFactory.getInstance((data) => {
            self.postMessage({
                status: 'loading',
                ...data
            });
        });
        self.postMessage({ status: 'ready' });
    }
});
