import { describe, expect, it } from "vitest";
import {
	type ProcessingState,
	transitionProcessingState,
} from "./processingState";

describe("transitionProcessingState for a failed AI step (criterion 14)", () => {
	it("moves a failed step back to waiting on retry so that it can run again", () => {
		const failed: ProcessingState = {
			kind: "failed",
			reason: "model output invalid",
			stage: "candidates",
		};
		const result = transitionProcessingState(failed, { type: "retry" });
		expect(result).toEqual({ ok: true, value: { kind: "waiting" } });
	});

	it("keeps the reason and stage when a running step fails", () => {
		const running: ProcessingState = {
			kind: "processing",
			stage: "candidates",
		};
		const result = transitionProcessingState(running, {
			type: "fail",
			reason: "limit reached",
		});
		expect(result).toEqual({
			ok: true,
			value: { kind: "failed", reason: "limit reached", stage: "candidates" },
		});
	});

	it("refuses a failure without a reason so that the failed state always explains itself", () => {
		const running: ProcessingState = {
			kind: "processing",
			stage: "transcript",
		};
		const result = transitionProcessingState(running, {
			type: "fail",
			reason: "   ",
		});
		expect(result.ok).toBe(false);
	});
});
