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
