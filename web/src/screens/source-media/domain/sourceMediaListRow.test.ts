import { describe, expect, it } from "vitest";
import { processingStateView } from "./sourceMediaListRow";

describe("processingStateView", () => {
	it.each([
		{ state: { kind: "waiting" as const }, tone: "pending", label: "待機中" },
		{
			state: { kind: "processing" as const },
			tone: "pending",
			label: "処理中",
		},
		{ state: { kind: "completed" as const }, tone: "success", label: "完了" },
		{
			state: { kind: "failed" as const, reason: "transcription_failed" },
			tone: "danger",
			label: "失敗",
		},
	])("shows $state.kind as $label", ({ state, tone, label }) => {
		expect(processingStateView(state)).toEqual({ tone, label });
	});
});
