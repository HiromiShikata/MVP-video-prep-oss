import { describe, expect, it } from "vitest";
import { externalFailureReason } from "./transcriptionFailure";

describe("externalFailureReason", () => {
	it.each([
		{
			reason: "daily_limit_reached",
			expected:
				"Today's AI transcription limit is reached. The limit resets at 00:00 UTC, so run it again tomorrow.",
		},
		{
			reason: "limit_reached",
			expected:
				"AI usage limit reached (HTTP 429 or code 3036). Run it again later.",
		},
		{ reason: "service_failed", expected: "AI service failed. Run it again." },
	] as const)("explains $reason to the user", ({ reason, expected }) => {
		expect(externalFailureReason({ reason })).toBe(expected);
	});
});
