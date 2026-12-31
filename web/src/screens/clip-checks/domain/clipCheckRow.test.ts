import { describe, expect, it } from "vitest";
import type { ClipCheckRow } from "./api";
import {
	checkItemLabel,
	checkVerdictBadge,
	countChecks,
	describeObservation,
	describeRule,
	filterChecks,
} from "./clipCheckRow";

const row = (
	id: string,
	verdict: ClipCheckRow["check"]["verdict"],
): ClipCheckRow => ({
	check: {
		id,
		clipCandidateId: "c1",
		styleGuideId: "g1",
		itemCode: "duration",
		verdict,
	},
	rule: { itemCode: "duration", targetSeconds: 60 },
	observation: {
		durationSeconds: 58,
		subtitlePosition: null,
		maxSubtitleCharsPerLine: null,
	},
});

describe("checkVerdictBadge", () => {
	it.each<{
		verdict: ClipCheckRow["check"]["verdict"];
		tone: string;
		label: string;
	}>([
		{ verdict: "match", tone: "success", label: "合う" },
		{ verdict: "fix", tone: "fix", label: "直す" },
		{ verdict: "undecided", tone: "pending", label: "未確定" },
	])("verdict $verdict shows $label", ({ verdict, tone, label }) => {
		expect(checkVerdictBadge(verdict)).toEqual({ tone, label });
	});
});

describe("criterion and observation text", () => {
	it.each<{ name: string; text: string; expected: string }>([
		{
			name: "item label of duration",
			text: checkItemLabel("duration"),
			expected: "尺",
		},
		{
			name: "item label of subtitle position",
			text: checkItemLabel("subtitle_position"),
			expected: "テロップの位置",
		},
		{
			name: "item label of subtitle characters",
			text: checkItemLabel("subtitle_chars_per_line"),
			expected: "字幕の文字数",
		},
		{
			name: "duration criterion is an upper limit",
			text: describeRule({ itemCode: "duration", targetSeconds: 60 }),
			expected: "60 秒以下",
		},
		{
			name: "position criterion shows the Japanese position",
			text: describeRule({ itemCode: "subtitle_position", position: "bottom" }),
			expected: "下",
		},
		{
			name: "characters criterion shows the maximum",
			text: describeRule({
				itemCode: "subtitle_chars_per_line",
				maxCharsPerLine: 20,
			}),
			expected: "20 文字以内",
		},
		{
			name: "duration observation shows the seconds",
			text: describeObservation("duration", {
				durationSeconds: 58,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: null,
			}),
			expected: "58 秒",
		},
		{
			name: "unknown position observation shows a dash",
			text: describeObservation("subtitle_position", {
				durationSeconds: 58,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: null,
			}),
			expected: "—",
		},
		{
			name: "known characters observation shows the count",
			text: describeObservation("subtitle_chars_per_line", {
				durationSeconds: 58,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: 18,
			}),
			expected: "18 文字",
		},
	])("$name", ({ text, expected }) => {
		expect(text).toBe(expected);
	});
});

describe("countChecks and filterChecks", () => {
	const rows = [
		row("a", "match"),
		row("b", "fix"),
		row("c", "fix"),
		row("d", "undecided"),
	];

	it("counts each verdict and the total", () => {
		expect(countChecks(rows)).toEqual({
			all: 4,
			match: 1,
			fix: 2,
			undecided: 1,
		});
	});

	it.each<{
		filter: "all" | "match" | "fix" | "undecided";
		ids: ReadonlyArray<string>;
	}>([
		{ filter: "all", ids: ["a", "b", "c", "d"] },
		{ filter: "fix", ids: ["b", "c"] },
		{ filter: "undecided", ids: ["d"] },
	])("filter $filter keeps the matching rows", ({ filter, ids }) => {
		expect(filterChecks(rows, filter).map((r) => r.check.id)).toEqual(ids);
	});
});
