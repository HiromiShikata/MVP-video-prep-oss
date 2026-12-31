const timecodePattern = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/;

/** Formats a length in seconds as `HH:MM:SS`. */
export const formatTimecode = (totalSeconds: number): string => {
	const whole = Math.max(0, Math.floor(totalSeconds));
	const hours = Math.floor(whole / 3600);
	const minutes = Math.floor((whole % 3600) / 60);
	const seconds = whole % 60;
	return [hours, minutes, seconds]
		.map((part) => String(part).padStart(2, "0"))
		.join(":");
};

/**
 * Reads a length typed as `HH:MM:SS`. Returns null when the text is not that
 * form, so a caller can show the input as invalid instead of guessing.
 */
export const parseTimecode = (text: string): number | null => {
	const match = timecodePattern.exec(text.trim());
	if (match === null) {
		return null;
	}
	const [hours, minutes, seconds] = match.slice(1).map(Number);
	return (hours ?? 0) * 3600 + (minutes ?? 0) * 60 + (seconds ?? 0);
};

export {
	formatClockTimestamp as formatClipTime,
	formatSrtTimestamp as formatSubtitleTime,
} from "../../../src/domain/entity/clipExportJob";

const clockPattern = /^(\d{2}):([0-5]\d):([0-5]\d)$/;
const subtitlePattern = /^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/;

/** Parses `HH:MM:SS` into whole seconds; null for any other text. */
export const parseClipSeconds = (text: string): number | null => {
	const match = clockPattern.exec(text.trim());
	if (match === null) {
		return null;
	}
	return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
};

/** Parses `HH:MM:SS,mmm` into milliseconds; null for any other text. */
export const parseSubtitleMilliseconds = (text: string): number | null => {
	const match = subtitlePattern.exec(text.trim());
	if (match === null) {
		return null;
	}
	return (
		(Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) *
			1000 +
		Number(match[4])
	);
};
