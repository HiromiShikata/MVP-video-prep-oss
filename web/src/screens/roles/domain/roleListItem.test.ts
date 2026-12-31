import { describe, expect, it } from "vitest";
import {
	ROLE_NAME_REQUIRED_MESSAGE,
	ROLE_NAME_TOO_LONG_MESSAGE,
	roleKindLabel,
	validateRoleName,
} from "./roleListItem";

describe("roleKindLabel", () => {
	it.each([
		{ kind: "superAdmin" as const, label: "固定" },
		{ kind: "owner" as const, label: "固定" },
		{ kind: "custom" as const, label: "作成" },
	])("$kind is shown as $label", ({ kind, label }) => {
		expect(roleKindLabel(kind)).toBe(label);
	});
});

describe("validateRoleName", () => {
	it.each([
		{ name: "Editor", expected: null },
		{ name: "   ", expected: ROLE_NAME_REQUIRED_MESSAGE },
		{ name: "a".repeat(100), expected: null },
		{ name: "a".repeat(101), expected: ROLE_NAME_TOO_LONG_MESSAGE },
	])(
		"a name of $name.length characters gives $expected",
		({ name, expected }) => {
			expect(validateRoleName(name)).toBe(expected);
		},
	);
});
