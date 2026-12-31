import { describe, expect, it } from "vitest";
import {
	formatClipTime,
	formatSubtitleTime,
	parseClipSeconds,
	parseSubtitleMilliseconds,
} from "./timecode";

describe("clip time", () => {
	it.each<{ name: string; text: string; seconds: number | null }>([
		{ name: "zero", text: "00:00:00", seconds: 0 },
		{ name: "minutes and seconds", text: "00:01:30", seconds: 90 },
		{ name: "hours", text: "01:02:03", seconds: 3723 },
		{ name: "surrounding spaces are ignored", text: " 00:00:05 ", seconds: 5 },
		{ name: "one-digit hours are refused", text: "0:00:05", seconds: null },
		{ name: "seconds of 60 are refused", text: "00:00:60", seconds: null },
		{ name: "milliseconds are refused", text: "00:00:05,100", seconds: null },
		{ name: "empty text is refused", text: "", seconds: null },
	])("parseClipSeconds: $name", ({ text, seconds }) => {
		expect(parseClipSeconds(text)).toBe(seconds);
	});

	it.each<{ seconds: number; text: string }>([
		{ seconds: 0, text: "00:00:00" },
		{ seconds: 3723, text: "01:02:03" },
	])("formatClipTime($seconds) is $text", ({ seconds, text }) => {
		expect(formatClipTime(seconds)).toBe(text);
	});
});

describe("subtitle time", () => {
	it.each<{ name: string; text: string; milliseconds: number | null }>([
		{ name: "zero", text: "00:00:00,000", milliseconds: 0 },
		{ name: "with milliseconds", text: "00:00:01,500", milliseconds: 1500 },
		{ name: "hours and minutes", text: "01:01:01,001", milliseconds: 3661001 },
		{ name: "comma is required", text: "00:00:01.500", milliseconds: null },
		{
			name: "three digits of milliseconds are required",
			text: "00:00:01,5",
			milliseconds: null,
		},
	])("parseSubtitleMilliseconds: $name", ({ text, milliseconds }) => {
		expect(parseSubtitleMilliseconds(text)).toBe(milliseconds);
	});

	it.each<{ milliseconds: number; text: string }>([
		{ milliseconds: 1500, text: "00:00:01,500" },
		{ milliseconds: 3661001, text: "01:01:01,001" },
	])("formatSubtitleTime($milliseconds) is $text", ({ milliseconds, text }) => {
		expect(formatSubtitleTime(milliseconds)).toBe(text);
	});
});
