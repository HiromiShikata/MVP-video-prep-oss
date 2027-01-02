export const AUDIO_CHUNK_SECONDS = 60;
export const AUDIO_CHUNK_MAX_BYTES = 3 * 1024 * 1024;
export const FRAME_MAX_BYTES = 5 * 1024 * 1024;
export const TRANSCRIPT_WINDOW_MAX_CHARACTERS = 8000;

export const expectedAudioChunkCount = (durationSeconds: number): number =>
	Math.ceil(durationSeconds / AUDIO_CHUNK_SECONDS);
