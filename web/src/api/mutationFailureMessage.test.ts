import { describe, expect, it } from "vitest";
import { ApiError } from "./apiClient";
import { mutationFailureMessage } from "./mutationFailureMessage";

const NETWORK_MESSAGE =
	"通信できませんでした。時間をおいて再度お試しください。";

describe("mutationFailureMessage", () => {
	it("returns the network message when an ApiError has status 0", () => {
		const error = new ApiError(0, "network_error");

		expect(mutationFailureMessage(error, "保存に失敗しました")).toBe(
			NETWORK_MESSAGE,
		);
	});

	it("returns the fallback when an ApiError has a non-zero HTTP status", () => {
		const fallback = "保存に失敗しました";

		expect(
			mutationFailureMessage(new ApiError(400, "validation_failed"), fallback),
		).toBe(fallback);
		expect(
			mutationFailureMessage(new ApiError(500, "internal_error"), fallback),
		).toBe(fallback);
	});

	it("returns the fallback when the error is not an ApiError", () => {
		const fallback = "保存に失敗しました";

		expect(mutationFailureMessage(new Error("boom"), fallback)).toBe(fallback);
		expect(mutationFailureMessage("boom", fallback)).toBe(fallback);
	});
});
