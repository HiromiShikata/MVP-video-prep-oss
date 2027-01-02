export const AUDIO_CHUNK_SECONDS = 60;

export type AudioChunkPlan = {
	index: number;
	startMs: number;
	durationMs: number;
};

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
