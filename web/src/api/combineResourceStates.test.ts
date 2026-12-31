import { describe, expect, it } from "vitest";
import { combineResourceStates } from "./combineResourceStates";
import type { ResourceState } from "./resourceState";

const join = (users: string, organizations: string) =>
	`${users}/${organizations}`;

describe("combineResourceStates", () => {
	it.each<{
		name: string;
		states: [ResourceState<string>, ResourceState<string>];
		expected: ResourceState<string>;
	}>([
		{
			name: "all loaded combines the data",
			states: [
				{ status: "loaded", data: "u" },
				{ status: "loaded", data: "o" },
			],
			expected: { status: "loaded", data: "u/o" },
		},
		{
			name: "one loading is loading",
			states: [{ status: "loading" }, { status: "loaded", data: "o" }],
			expected: { status: "loading" },
		},
		{
			name: "a failure is reported with its message",
			states: [
				{ status: "loaded", data: "u" },
				{ status: "failed", message: "組織を読み込めませんでした。" },
			],
			expected: { status: "failed", message: "組織を読み込めませんでした。" },
		},
		{
			name: "a failure wins over loading",
			states: [{ status: "loading" }, { status: "failed", message: "失敗" }],
			expected: { status: "failed", message: "失敗" },
		},
	])("$name", ({ states, expected }) => {
		expect(combineResourceStates(states, join)).toEqual(expected);
	});
});
