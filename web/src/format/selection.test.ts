import { describe, expect, it } from "vitest";
import { namesOfIds, toggleSelectedId } from "./selection";

describe("toggleSelectedId", () => {
	it.each([
		{
			name: "adds an unchecked id at the end",
			ids: ["a"],
			id: "b",
			expected: ["a", "b"],
		},
		{ name: "removes a checked id", ids: ["a", "b"], id: "a", expected: ["b"] },
		{ name: "adds to an empty selection", ids: [], id: "a", expected: ["a"] },
	])("$name", ({ ids, id, expected }) => {
		expect(toggleSelectedId(ids, id)).toEqual(expected);
	});
});

describe("namesOfIds", () => {
	it.each([
		{
			name: "keeps the order of the ids and leaves out unknown ids",
			ids: ["o2", "gone", "o1"],
			expected: ["Team B", "Team A"],
		},
		{ name: "no ids gives no names", ids: [], expected: [] },
	])("$name", ({ ids, expected }) => {
		const options = [
			{ id: "o1", name: "Team A" },
			{ id: "o2", name: "Team B" },
		];
		expect(namesOfIds(ids, options)).toEqual(expected);
	});
});
