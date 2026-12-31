export type TranscriptSegment = {
	startMs: number;
	endMs: number;
	text: string;
};

export type SourceMediaTranscript = {
	id: string;
	sourceMediaId: string;
	segmentsKey: string;
};
