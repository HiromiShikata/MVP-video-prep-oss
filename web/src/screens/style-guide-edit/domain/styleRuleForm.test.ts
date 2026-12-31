import { describe, expect, it } from "vitest";
import type { StyleGuideRule } from "../../../../../src/domain/entity/styleGuideRule";
import {
	formFromRules,
	hasStyleRuleFormErrors,
	NO_STYLE_RULE_FORM_ERRORS,
	toStyleRuleValues,
	validateStyleRuleForm,
	type StyleRuleForm,
} from "./styleRuleForm";

const validForm: StyleRuleForm = {
	duration: "00:01:15",
	subtitlePosition: "bottom",
	charsPerLine: "16",
	status: "confirmed",
};

const rule = (
	id: string,
	status: "draft" | "confirmed",
	value: StyleGuideRule["value"],
): StyleGuideRule => ({ id, styleGuideId: "g1", status, value });

describe("formFromRules", () => {
	it("starts every item blank when the guide has no rules", () => {
		expect(formFromRules([])).toEqual({
			duration: "",
			subtitlePosition: "",
			charsPerLine: "",
			status: "draft",
		});
	});

	it("fills the form from saved rules and shows confirmed only when all are confirmed", () => {
		const rules = [
			rule("r1", "confirmed", { itemCode: "duration", targetSeconds: 75 }),
			rule("r2", "confirmed", {
				itemCode: "subtitle_position",
				position: "top",
			}),
			rule("r3", "draft", {
				itemCode: "subtitle_chars_per_line",
				maxCharsPerLine: 14,
			}),
		];
		expect(formFromRules(rules)).toEqual({
			duration: "00:01:15",
			subtitlePosition: "top",
			charsPerLine: "14",
			status: "draft",
		});
	});
});

describe("validateStyleRuleForm", () => {
	it.each([
		{ name: "a valid form", form: validForm, hasError: false },
		{
			name: "a blank duration",
			form: { ...validForm, duration: "" },
			hasError: true,
		},
		{
			name: "a zero duration",
			form: { ...validForm, duration: "00:00:00" },
			hasError: true,
		},
		{
			name: "a duration without hours form",
			form: { ...validForm, duration: "75" },
			hasError: true,
		},
		{
			name: "no subtitle position",
			form: { ...validForm, subtitlePosition: "" as const },
			hasError: true,
		},
		{
			name: "a blank character count",
			form: { ...validForm, charsPerLine: " " },
			hasError: true,
		},
		{
			name: "a fractional character count",
			form: { ...validForm, charsPerLine: "1.5" },
			hasError: true,
		},
		{
			name: "a zero character count",
			form: { ...validForm, charsPerLine: "0" },
			hasError: true,
		},
	])("reports errors for $name: $hasError", ({ form, hasError }) => {
		expect(hasStyleRuleFormErrors(validateStyleRuleForm(form))).toBe(hasError);
	});

	it("reports no errors for the no-error constant", () => {
		expect(hasStyleRuleFormErrors(NO_STYLE_RULE_FORM_ERRORS)).toBe(false);
	});
});

describe("toStyleRuleValues", () => {
	it("returns the three rule values for a valid form", () => {
		expect(toStyleRuleValues(validForm)).toEqual([
			{ itemCode: "duration", targetSeconds: 75 },
			{ itemCode: "subtitle_position", position: "bottom" },
			{ itemCode: "subtitle_chars_per_line", maxCharsPerLine: 16 },
		]);
	});

	it.each([
		{ name: "a blank duration", form: { ...validForm, duration: "" } },
		{
			name: "a missing position",
			form: { ...validForm, subtitlePosition: "" as const },
		},
		{ name: "a fractional count", form: { ...validForm, charsPerLine: "1.5" } },
	])("returns no values for $name", ({ form }) => {
		expect(toStyleRuleValues(form)).toEqual([]);
	});
});
