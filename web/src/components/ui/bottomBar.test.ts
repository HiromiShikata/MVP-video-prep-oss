import { describe, expect, it } from "vitest";
import { bottomBarSpacePx } from "./bottomBar";

describe("bottomBarSpacePx", () => {
	it.each([
		{
			name: "no bottom bar keeps the page's own bottom space",
			barHeight: 0,
			expected: 24,
		},
		{
			name: "a one-row bar is cleared with its real height",
			barHeight: 72,
			expected: 96,
		},
		{
			name: "a two-row bar is cleared with its real height",
			barHeight: 136,
			expected: 160,
		},
	])("$name", ({ barHeight, expected }) => {
		expect(bottomBarSpacePx(barHeight)).toBe(expected);
	});
});
