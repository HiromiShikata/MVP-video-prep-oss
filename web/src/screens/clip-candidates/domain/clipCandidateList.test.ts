import { describe, expect, it } from "vitest";
import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import {
	clipCandidateDecisions,
	clipCandidateStatusBadge,
	filterClipCandidatesByStatus,
} from "./clipCandidateList";

const candidate = (
	id: string,
	status: ClipCandidate["status"],
): ClipCandidate => ({
	id,
	sourceMediaId: "m1",
	startSeconds: 0,
	endSeconds: 60,
	title: "Example title",
	reason: "Example reason",
	status,
});

describe("filterClipCandidatesByStatus", () => {
	it.each<{ status: ClipCandidate["status"]; ids: ReadonlyArray<string> }>([
		{ status: "proposed", ids: ["a", "d"] },
		{ status: "adopted", ids: ["b"] },
		{ status: "excluded", ids: ["c"] },
	])("status $status keeps only its candidates", ({ status, ids }) => {
		const candidates = [
			candidate("a", "proposed"),
			candidate("b", "adopted"),
			candidate("c", "excluded"),
			candidate("d", "proposed"),
		];
		expect(
			filterClipCandidatesByStatus(candidates, status).map((c) => c.id),
		).toEqual(ids);
	});
});

describe("clipCandidateDecisions", () => {
	it.each<{
		status: ClipCandidate["status"];
		decisions: ReadonlyArray<string>;
	}>([
		{ status: "proposed", decisions: ["adopt", "exclude"] },
		{ status: "adopted", decisions: ["exclude"] },
		{ status: "excluded", decisions: ["adopt"] },
	])("status $status offers $decisions", ({ status, decisions }) => {
		expect(clipCandidateDecisions(status)).toEqual(decisions);
	});
});

describe("clipCandidateStatusBadge", () => {
	it.each<{ status: ClipCandidate["status"]; tone: string; label: string }>([
		{ status: "proposed", tone: "pending", label: "確認待ち" },
		{ status: "adopted", tone: "success", label: "採用" },
		{ status: "excluded", tone: "neutral", label: "除外" },
	])("status $status shows $label", ({ status, tone, label }) => {
		expect(clipCandidateStatusBadge(status)).toEqual({ tone, label });
	});
});
