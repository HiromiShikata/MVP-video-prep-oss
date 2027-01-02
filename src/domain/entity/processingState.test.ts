import { describe, expect, it } from "vitest";
import {
	isProcessingActive,
	type ProcessingEvent,
	type ProcessingState,
	transitionProcessingState,
} from "./processingState";

const waiting: ProcessingState = { kind: "waiting" };
const processing: ProcessingState = { kind: "processing" };
const completed: ProcessingState = { kind: "completed" };
const failed: ProcessingState = { kind: "failed", reason: "service_failed" };

const cases: readonly {
	name: string;
	state: ProcessingState;
	event: ProcessingEvent;
	expected: string;
}[] = [
	{
		name: "start from waiting",
		state: waiting,
		event: { type: "start" },
		expected: "processing",
	},
	{
		name: "complete from processing",
		state: processing,
		event: { type: "complete" },
		expected: "completed",
	},
	{
		name: "fail from processing with a reason",
		state: processing,
		event: { type: "fail", reason: "limit_reached" },
		expected: "failed:limit_reached",
	},
	{
		name: "fail with an empty reason",
		state: processing,
		event: { type: "fail", reason: " " },
		expected: "failure_reason_empty",
	},
	{
		name: "retry from failed",
		state: failed,
		event: { type: "retry" },
		expected: "waiting",
	},
	{
		name: "start from completed is invalid",
		state: completed,
		event: { type: "start" },
		expected: "invalid_transition:completed:start",
	},
	{
		name: "retry from completed is invalid",
		state: completed,
		event: { type: "retry" },
		expected: "invalid_transition:completed:retry",
	},
	{
		name: "complete from waiting is invalid",
		state: waiting,
		event: { type: "complete" },
		expected: "invalid_transition:waiting:complete",
	},
	{
		name: "retry from processing is invalid",
		state: processing,
		event: { type: "retry" },
		expected: "invalid_transition:processing:retry",
	},
];

const describeResult = (
	state: ProcessingState,
	event: ProcessingEvent,
): string => {
	const result = transitionProcessingState(state, event);
	if (result.ok) {
		return result.value.kind === "failed"
			? `failed:${result.value.reason}`
			: result.value.kind;
	}
	if (result.error.reason === "failure_reason_empty") {
		return "failure_reason_empty";
	}
	return `invalid_transition:${result.error.from}:${result.error.event}`;
};

describe("transitionProcessingState", () => {
	it("moves only along waiting, processing, completed, failed and retry", () => {
		expect(
			cases.map((c) => ({
				name: c.name,
				result: describeResult(c.state, c.event),
			})),
		).toEqual(cases.map((c) => ({ name: c.name, result: c.expected })));
	});

	it("records the machine-readable failure reason code", () => {
		const result = transitionProcessingState(processing, {
			type: "fail",
			reason: "AI service failed. Run it again.",
			reasonCode: "service_failed",
		});
		expect(
			result.ok && result.value.kind === "failed" ? result.value : null,
		).toEqual({
			kind: "failed",
			reason: "AI service failed. Run it again.",
			reasonCode: "service_failed",
		});
	});
});

describe("isProcessingActive", () => {
	it.each([
		{ state: { kind: "waiting" } as ProcessingState, expected: true },
		{ state: { kind: "processing" } as ProcessingState, expected: true },
		{ state: { kind: "completed" } as ProcessingState, expected: false },
		{
			state: { kind: "failed", reason: "service_failed" } as ProcessingState,
			expected: false,
		},
	])("$state.kind is active: $expected", ({ state, expected }) => {
		expect(isProcessingActive(state)).toBe(expected);
	});
});
