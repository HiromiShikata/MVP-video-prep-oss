import { describe, expect, it } from "vitest";
import { shouldPollResource } from "./resourcePolling";

const polling = { pollWhile: (value: { busy: boolean }) => value.busy };

describe("shouldPollResource", () => {
	it.each([
		{
			name: "loaded and still busy",
			state: { status: "loaded" as const, data: { busy: true } },
			polling,
			expected: true,
		},
		{
			name: "loaded and finished",
			state: { status: "loaded" as const, data: { busy: false } },
			polling,
			expected: false,
		},
		{
			name: "loading",
			state: { status: "loading" as const },
			polling,
			expected: false,
		},
		{
			name: "failed",
			state: { status: "failed" as const, message: "Example failure" },
			polling,
			expected: false,
		},
		{
			name: "loaded without a polling rule",
			state: { status: "loaded" as const, data: { busy: true } },
			polling: undefined,
			expected: false,
		},
	])("$name", ({ state, polling: rule, expected }) => {
		expect(shouldPollResource(state, rule)).toBe(expected);
	});
});
