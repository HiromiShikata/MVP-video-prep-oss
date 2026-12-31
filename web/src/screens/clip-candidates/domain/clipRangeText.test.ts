import { describe, expect, it } from "vitest";
import { parseClipRangeText } from "./clipRangeText";

describe("parseClipRangeText", () => {
	it.each<{
		name: string;
		text: { startText: string; endText: string };
		duration: number;
		expected:
			| { ok: true; startSeconds: number; endSeconds: number }
			| { ok: false; message: string };
	}>([
		{
			name: "a range inside the source is accepted",
			text: { startText: "00:00:10", endText: "00:01:00" },
			duration: 3600,
			expected: { ok: true, startSeconds: 10, endSeconds: 60 },
		},
		{
			name: "the end may equal the source length",
			text: { startText: "00:00:00", endText: "00:01:00" },
			duration: 60,
			expected: { ok: true, startSeconds: 0, endSeconds: 60 },
		},
		{
			name: "a start that is not HH:MM:SS is refused with the form",
			text: { startText: "10", endText: "00:01:00" },
			duration: 3600,
			expected: { ok: false, message: "開始は 00:00:00 の形で入力します。" },
		},
		{
			name: "an end that is not HH:MM:SS is refused with the form",
			text: { startText: "00:00:10", endText: "1:00" },
			duration: 3600,
			expected: { ok: false, message: "終了は 00:00:00 の形で入力します。" },
		},
		{
			name: "an end not after the start is refused",
			text: { startText: "00:00:30", endText: "00:00:30" },
			duration: 3600,
			expected: { ok: false, message: "終了は開始より後にします。" },
		},
		{
			name: "an end beyond the source is refused",
			text: { startText: "00:00:10", endText: "00:02:00" },
			duration: 60,
			expected: { ok: false, message: "終了は素材の長さ以内にします。" },
		},
	])("$name", ({ text, duration, expected }) => {
		const result = parseClipRangeText(text, duration);
		if (expected.ok) {
			expect(result).toEqual({
				ok: true,
				range: {
					startSeconds: expected.startSeconds,
					endSeconds: expected.endSeconds,
				},
			});
		} else {
			expect(result).toEqual({ ok: false, message: expected.message });
		}
	});
});
