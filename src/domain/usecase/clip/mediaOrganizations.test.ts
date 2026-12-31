import { describe, expect, it } from "vitest";
import type { ClipExportJob } from "../../entity/clipExportJob";
import type { TenantUserOrganization } from "../../entity/tenantUserOrganization";
import {
	actorWith,
	createClipFakes,
	grantFor,
	mediaFixture,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";
import { listExports } from "./exportClipFile";
import { getClipDashboard } from "./getClipDashboard";

const membership = (
	tenantUserId: string,
	organizationId: string,
): TenantUserOrganization => ({
	id: `${tenantUserId}-${organizationId}`,
	tenantId,
	tenantUserId,
	organizationId,
});

const exportJob = (id: string, sourceMediaId: string): ClipExportJob => ({
	id,
	tenantId,
	sourceMediaId,
	clipCandidateId: null,
	format: "csv",
	status: { kind: "completed" },
	fileKey: `exports/${id}`,
});

const seedMixedList = () => {
	const fakes = createClipFakes();
	fakes.state.media.set(
		"media-in",
		mediaFixture({ id: "media-in", registeredByTenantUserId: "user-a" }),
	);
	fakes.state.media.set(
		"media-out",
		mediaFixture({ id: "media-out", registeredByTenantUserId: "user-b" }),
	);
	fakes.state.exportJobs.set("job-in", exportJob("job-in", "media-in"));
	fakes.state.exportJobs.set("job-out", exportJob("job-out", "media-out"));
	fakes.exportJobs.findCreatedAt = (_tenantId, exportJobId) =>
		Promise.resolve(
			exportJobId === "job-in" ? "2026-01-01T00:00:00.000Z" : null,
		);
	fakes.state.tenantUserOrganizations.push(
		membership("user-a", "org-in"),
		membership("user-b", "org-out"),
	);
	const lookups: (readonly string[])[] = [];
	const tenantUserOrganizations = {
		findByTenantUserIds: (tenantUserIds: readonly string[]) => {
			lookups.push(tenantUserIds);
			return fakes.tenantUserOrganizations.findByTenantUserIds(tenantUserIds);
		},
	};
	return { fakes, lookups, tenantUserOrganizations };
};

describe("organization scope of lists", () => {
	const scopedActor = actorWith(
		[grantFor("export", ["view"], "organization")],
		"user-c",
	);
	const scopedActorWithOrg = {
		...scopedActor,
		grants: [
			{
				...grantFor("export", ["view"], "organization"),
				roleOrganizationIds: ["org-in"],
			},
		],
	};

	it("lists only the exports whose media registrant belongs to the actor's organization, with one membership query", async () => {
		const { fakes, lookups, tenantUserOrganizations } = seedMixedList();
		const result = await listExports(
			{
				sourceMedia: fakes.sourceMedia,
				clipCandidates: fakes.clipCandidates,
				subtitleDrafts: fakes.subtitleDrafts,
				exportJobs: fakes.exportJobs,
				files: fakes.files,
				tenantUserOrganizations,
			},
			{ actor: scopedActorWithOrg, tenantId },
		);
		expect(result.ok && result.value.map((job) => job.id)).toEqual(["job-in"]);
		expect(lookups).toEqual([["user-a", "user-b"]]);
	});

	it("counts the dashboard's exports waiting or failed in the actor's organization with one membership query", async () => {
		const { fakes, lookups, tenantUserOrganizations } = seedMixedList();
		fakes.state.exportJobs.set("job-in", {
			...exportJob("job-in", "media-in"),
			status: { kind: "failed", reason: "Example failure" },
		});
		fakes.state.exportJobs.set("job-out", {
			...exportJob("job-out", "media-out"),
			status: { kind: "failed", reason: "Example failure" },
		});
		const result = await getClipDashboard(
			{
				sourceMedia: fakes.sourceMedia,
				clipCandidates: fakes.clipCandidates,
				checks: fakes.checks,
				exportJobs: fakes.exportJobs,
				invitations: { countExpired: () => Promise.resolve(0) },
				tenantUserOrganizations,
			},
			{ actor: scopedActorWithOrg, tenantId, now: "2026-01-15T00:00:00.000Z" },
		);
		expect(result.ok && result.value.exportsWaitingOrFailed).toBe(1);
		expect(lookups).toEqual([["user-a", "user-b"]]);
	});
});
