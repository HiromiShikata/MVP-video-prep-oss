import { describe, expect, it } from "vitest";
import { ApiError } from "../../../api/apiClient";
import { registrationFailureMessage } from "./registrationFailureMessage";

describe("registrationFailureMessage", () => {
	it("shows the source-media message for a stable refusal code", () => {
		expect(
			registrationFailureMessage(new ApiError(413, "total_too_large")),
		).toBe("素材が 5 GB を超えているため、登録できません。");
		expect(
			registrationFailureMessage(new ApiError(413, "part_too_large")),
		).toBe(
			"送信した部分が大きすぎるため、登録を取り消しました。もう一度登録してください。",
		);
		expect(
			registrationFailureMessage(new ApiError(413, "part_number_out_of_range")),
		).toBe("素材が大きすぎるため、登録できません。");
	});

	it("shows the communication message when the request did not reach the server", () => {
		expect(registrationFailureMessage(new ApiError(0, "network"))).toBe(
			"通信できませんでした。時間をおいて再度お試しください。",
		);
	});

	it("falls back to the registration message for any other error", () => {
		expect(registrationFailureMessage(new Error("boom"))).toBe(
			"参考動画を登録できませんでした。ファイルと尺を確認して再度お試しください。",
		);
	});
});
