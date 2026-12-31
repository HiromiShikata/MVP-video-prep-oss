import { describe, expect, it } from "vitest";
import { createStyleGuide, type StyleGuide } from "./styleGuide";

const base: StyleGuide = {
	id: "style-guide-1",
	tenantId: "tenant-1",
	name: "Style guide 1",
	updatedAt: "2026-01-01T00:00:00Z",
};

describe("createStyleGuide", () => {
	it("rejects a blank name and accepts a named style guide", () => {
		const cases = [
			{ name: "named style guide", input: base, expected: null },
			{
				name: "blank name",
				input: { ...base, name: "" },
				expected: "name_empty",
			},
		];
		const results = cases.map((c) => {
			const result = createStyleGuide(c.input);
			return { name: c.name, reason: result.ok ? null : result.error.reason };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, reason: c.expected })),
		);
	});
});
