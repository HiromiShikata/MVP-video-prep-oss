import type { SubtitlePosition } from "../../../../src/domain/entity/styleGuideRule";

/**
 * A request to show one time range of the source video: the player seeks to
 * `startSeconds` and stops at `endSeconds`. Each request is a new object, so
 * choosing the same range again seeks again.
 */
export type PlaybackRequest = {
	startSeconds: number;
	endSeconds: number | null;
};

/** A subtitle line on the source video's timeline, in seconds. */
export type SubtitleCue = {
	startSeconds: number;
	endSeconds: number;
	text: string;
};

/** Whether playback has reached the end of the requested range. */
export const hasReachedEnd = (
	currentSeconds: number,
	endSeconds: number | null,
): boolean => endSeconds !== null && currentSeconds >= endSeconds;

/** The text of the cue on screen at the given time, or null when none is. */
export const activeCueText = (
	cues: ReadonlyArray<SubtitleCue>,
	seconds: number,
): string | null =>
	cues.find((cue) => seconds >= cue.startSeconds && seconds < cue.endSeconds)
		?.text ?? null;

/** Where the subtitle overlay sits on the video, for each position a style guide sets. */
export const overlayPositionClass: Record<SubtitlePosition, string> = {
	top: "top-3",
	middle: "top-1/2 -translate-y-1/2",
	// The control bar of the native player takes the bottom 3.5rem; the overlay sits above it.
	bottom: "bottom-14",
};

const pad = (value: number, width: number): string =>
	String(value).padStart(width, "0");

/** Formats seconds as a WebVTT timestamp, `HH:MM:SS.mmm`. */
export const formatVttTime = (seconds: number): string => {
	const totalMilliseconds = Math.max(0, Math.round(seconds * 1000));
	const hours = Math.floor(totalMilliseconds / 3_600_000);
	const minutes = Math.floor((totalMilliseconds % 3_600_000) / 60_000);
	const secs = Math.floor((totalMilliseconds % 60_000) / 1000);
	const millis = totalMilliseconds % 1000;
	return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(secs, 2)}.${pad(millis, 3)}`;
};

/** Builds a WebVTT document from the cues, so the video's captions track matches the overlay. */
export const cuesToWebVtt = (cues: ReadonlyArray<SubtitleCue>): string =>
	[
		"WEBVTT",
		"",
		...cues.flatMap((cue) => [
			`${formatVttTime(cue.startSeconds)} --> ${formatVttTime(cue.endSeconds)}`,
			cue.text,
			"",
		]),
	].join("\n");
