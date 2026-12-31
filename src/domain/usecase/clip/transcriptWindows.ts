import type { TranscriptSegment } from "../../entity/sourceMediaTranscript";

export const splitTranscriptWindows = (
	segments: readonly TranscriptSegment[],
	maxCharacters: number,
): readonly (readonly TranscriptSegment[])[] => {
	const windows: TranscriptSegment[][] = [];
	let current: TranscriptSegment[] = [];
	let currentCharacters = 0;
	for (const segment of segments) {
		const characters = [...segment.text].length;
		if (current.length > 0 && currentCharacters + characters > maxCharacters) {
			windows.push(current);
			current = [];
			currentCharacters = 0;
		}
		current.push(segment);
		currentCharacters += characters;
	}
	if (current.length > 0) {
		windows.push(current);
	}
	return windows;
};
