import { describe, expect, it } from "vitest";
import {
	activeCueText,
	cuesToWebVtt,
	hasReachedEnd,
	type SubtitleCue,
} from "./playback";

const cues: ReadonlyArray<SubtitleCue> = [
	{ startSeconds: 10, endSeconds: 12, text: "first" },
	{ startSeconds: 12, endSeconds: 15, text: "second" },
];

describe("hasReachedEnd", () => {
	it.each<{
		name: string;
		current: number;
		end: number | null;
		expected: boolean;
	}>([
		{
			name: "no end means never reached",
			current: 999,
			end: null,
			expected: false,
		},
		{ name: "before the end", current: 59.9, end: 60, expected: false },
		{ name: "at the end", current: 60, end: 60, expected: true },
		{ name: "past the end", current: 61, end: 60, expected: true },
	])("$name", ({ current, end, expected }) => {
		expect(hasReachedEnd(current, end)).toBe(expected);
	});
});

describe("activeCueText", () => {
	it.each<{ name: string; seconds: number; expected: string | null }>([
		{ name: "before every cue", seconds: 9.5, expected: null },
		{ name: "start of the first cue", seconds: 10, expected: "first" },
		{ name: "the end of a cue is exclusive", seconds: 12, expected: "second" },
		{ name: "after every cue", seconds: 15, expected: null },
	])("$name", ({ seconds, expected }) => {
		expect(activeCueText(cues, seconds)).toBe(expected);
	});
});

describe("cuesToWebVtt", () => {
	it.each<{ name: string; cues: ReadonlyArray<SubtitleCue>; expected: string }>(
		[
			{ name: "no cues is an empty document", cues: [], expected: "WEBVTT\n" },
			{
				name: "one cue with milliseconds",
				cues: [{ startSeconds: 1.5, endSeconds: 3661.25, text: "Hello" }],
				expected: "WEBVTT\n\n00:00:01.500 --> 01:01:01.250\nHello\n",
			},
		],
	)("$name", ({ cues, expected }) => {
		expect(cuesToWebVtt(cues)).toBe(expected);
	});
});
