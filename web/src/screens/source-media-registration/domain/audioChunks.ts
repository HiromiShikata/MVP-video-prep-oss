/** Length of one audio chunk: about five minutes of the source video. */
export const AUDIO_CHUNK_SECONDS = 300;

export type AudioChunkPlan = {
	index: number;
	startMs: number;
	durationMs: number;
};

/**
 * Splits the audio of a video into consecutive chunks of at most
 * `chunkSeconds`. The last chunk ends at the end of the video. A video with no
 * length gives no chunks.
 */
export const planAudioChunks = (
	durationSeconds: number,
	chunkSeconds: number = AUDIO_CHUNK_SECONDS,
): ReadonlyArray<AudioChunkPlan> => {
	if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
		return [];
	}
	const totalMs = Math.round(durationSeconds * 1000);
	const chunkMs = Math.round(chunkSeconds * 1000);
	const chunks: AudioChunkPlan[] = [];
	for (let startMs = 0, index = 0; startMs < totalMs; index += 1) {
		const durationMs = Math.min(chunkMs, totalMs - startMs);
		chunks.push({ index, startMs, durationMs });
		startMs += chunkMs;
	}
	return chunks;
};
