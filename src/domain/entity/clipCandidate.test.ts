import { describe, expect, it } from "vitest";
import {
	type ClipCandidate,
	type ClipCandidateInput,
	createClipCandidate,
	decideClipCandidate,
	reviseClipCandidateRange,
	validateClipRange,
} from "./clipCandidate";

const input: ClipCandidateInput = {
	id: "clip-candidate-1",
	sourceMediaId: "source-media-1",
	startSeconds: 10,
	endSeconds: 70,
	title: "Title 1",
	reason: "Reason 1",
	sourceDurationSeconds: 3600,
};

const rangeCases: readonly {
	name: string;
	range: { startSeconds: number; endSeconds: number };
	expected: string | null;
}[] = [
	{
		name: "inside the source",
		range: { startSeconds: 10, endSeconds: 70 },
		expected: null,
	},
	{
		name: "negative start",
		range: { startSeconds: -1, endSeconds: 70 },
		expected: "start_negative",
	},
	{
		name: "end equal to start",
		range: { startSeconds: 10, endSeconds: 10 },
		expected: "end_not_after_start",
	},
	{
		name: "end before start",
		range: { startSeconds: 10, endSeconds: 5 },
		expected: "end_not_after_start",
	},
	{
		name: "end beyond the source",
		range: { startSeconds: 10, endSeconds: 3601 },
		expected: "end_beyond_source",
	},
	{
		name: "start is NaN",
		range: { startSeconds: Number.NaN, endSeconds: 70 },
		expected: "not_finite",
	},
	{
		name: "end is Infinity",
		range: { startSeconds: 10, endSeconds: Number.POSITIVE_INFINITY },
		expected: "not_finite",
	},
];

describe("validateClipRange", () => {
	it("accepts a range inside the source and names the first violated rule", () => {
		expect(
			rangeCases.map((c) => {
				const result = validateClipRange(c.range, 3600);
				return { name: c.name, reason: result.ok ? null : result.error.reason };
			}),
		).toEqual(rangeCases.map((c) => ({ name: c.name, reason: c.expected })));
	});
});

describe("createClipCandidate", () => {
	it("creates a proposed candidate and rejects an empty title or a bad range", () => {
		const cases = [
			{ name: "valid candidate", input, expected: null, status: "proposed" },
			{
				name: "blank title",
				input: { ...input, title: " " },
				expected: "title_empty",
				status: null,
			},
			{
				name: "bad range",
				input: { ...input, endSeconds: 5 },
				expected: "end_not_after_start",
				status: null,
			},
		];
		const results = cases.map((c) => {
			const result = createClipCandidate(c.input);
			return {
				name: c.name,
				reason: result.ok ? null : result.error.reason,
				status: result.ok ? result.value.status : null,
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({
				name: c.name,
				reason: c.expected,
				status: c.status,
			})),
		);
	});
});

describe("reviseClipCandidateRange", () => {
	const candidate: ClipCandidate = {
		id: "clip-candidate-1",
		sourceMediaId: "source-media-1",
		startSeconds: 10,
		endSeconds: 70,
		title: "Title 1",
		reason: "Reason 1",
		status: "adopted",
	};

	it("changes the range, keeps the status, and rejects an invalid range", () => {
		const revised = reviseClipCandidateRange(
			candidate,
			{ startSeconds: 20, endSeconds: 80 },
			3600,
		);
		const invalid = reviseClipCandidateRange(
			candidate,
			{ startSeconds: 20, endSeconds: 10 },
			3600,
		);
		expect({
			revised: revised.ok && {
				start: revised.value.startSeconds,
				end: revised.value.endSeconds,
				status: revised.value.status,
			},
			invalidReason: invalid.ok ? null : invalid.error.reason,
		}).toEqual({
			revised: { start: 20, end: 80, status: "adopted" },
			invalidReason: "end_not_after_start",
		});
	});
});

describe("decideClipCandidate", () => {
	const cases: readonly {
		name: string;
		status: ClipCandidate["status"];
		decision: "adopt" | "exclude";
		expected: string;
	}[] = [
		{
			name: "adopt a proposed candidate",
			status: "proposed",
			decision: "adopt",
			expected: "adopted",
		},
		{
			name: "exclude a proposed candidate",
			status: "proposed",
			decision: "exclude",
			expected: "excluded",
		},
		{
			name: "exclude an adopted candidate",
			status: "adopted",
			decision: "exclude",
			expected: "excluded",
		},
		{
			name: "adopt an excluded candidate",
			status: "excluded",
			decision: "adopt",
			expected: "adopted",
		},
		{
			name: "adopt an adopted candidate again",
			status: "adopted",
			decision: "adopt",
			expected: "already_in_status:adopted",
		},
		{
			name: "exclude an excluded candidate again",
			status: "excluded",
			decision: "exclude",
			expected: "already_in_status:excluded",
		},
	];
	it("moves between proposed, adopted and excluded and rejects repeating the same status", () => {
		const results = cases.map((c) => {
			const candidate: ClipCandidate = {
				id: "clip-candidate-1",
				sourceMediaId: "source-media-1",
				startSeconds: 10,
				endSeconds: 70,
				title: "Title 1",
				reason: "Reason 1",
				status: c.status,
			};
			const result = decideClipCandidate(candidate, c.decision);
			return {
				name: c.name,
				outcome: result.ok
					? result.value.status
					: `already_in_status:${result.error.status}`,
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, outcome: c.expected })),
		);
	});
});
