import type { SourceMediaAudioChunk } from "../adapter-interface/repository/SourceMediaAudioChunkRepository";
import { expectedAudioChunkCount } from "./clipConstants";

export const sortAudioChunks = (
	chunks: readonly SourceMediaAudioChunk[],
): readonly SourceMediaAudioChunk[] =>
	[...chunks].sort((a, b) => a.chunkIndex - b.chunkIndex);

export const isAudioChunkSetComplete = (
	chunks: readonly SourceMediaAudioChunk[],
	durationSeconds: number,
): boolean => {
	const sorted = sortAudioChunks(chunks);
	return (
		sorted.length === expectedAudioChunkCount(durationSeconds) &&
		sorted.every((chunk, index) => chunk.chunkIndex === index)
	);
};
