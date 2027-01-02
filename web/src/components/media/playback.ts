import type { SubtitlePosition } from "../../../../src/domain/entity/styleGuideRule";

export type PlaybackRequest = {
	startSeconds: number;
	endSeconds: number | null;
};

export type SubtitleCue = {
	startSeconds: number;
	endSeconds: number;
	text: string;
};

export const hasReachedEnd = (
	currentSeconds: number,
	endSeconds: number | null,
): boolean => endSeconds !== null && currentSeconds >= endSeconds;

export const activeCueText = (
	cues: ReadonlyArray<SubtitleCue>,
	seconds: number,
): string | null =>
	cues.find((cue) => seconds >= cue.startSeconds && seconds < cue.endSeconds)
		?.text ?? null;

export const overlayPositionClass: Record<SubtitlePosition, string> = {
	top: "top-3",
	middle: "top-1/2 -translate-y-1/2",
	bottom: "bottom-14",
};

const pad = (value: number, width: number): string =>
	String(value).padStart(width, "0");

export const formatVttTime = (seconds: number): string => {
	const totalMilliseconds = Math.max(0, Math.round(seconds * 1000));
	const hours = Math.floor(totalMilliseconds / 3_600_000);
	const minutes = Math.floor((totalMilliseconds % 3_600_000) / 60_000);
	const secs = Math.floor((totalMilliseconds % 60_000) / 1000);
	const millis = totalMilliseconds % 1000;
	return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(secs, 2)}.${pad(millis, 3)}`;
};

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
