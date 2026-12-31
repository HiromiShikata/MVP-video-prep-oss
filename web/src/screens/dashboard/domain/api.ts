/**
 * `GET /api/tenants/{tenantId}/dashboard`: the counts of work that needs an
 * action now. Each count leads to the list where that work is done.
 */
export type DashboardResponse = {
	/** Clip candidates whose status is `proposed`. */
	proposedClipCandidateCount: number;
	/** Checks whose verdict is `fix`. */
	fixCheckCount: number;
	/** Export jobs whose status is `waiting`, `processing` or `failed`. */
	waitingExportCount: number;
	/** Invitations that have passed their expiry and were neither used nor cancelled. */
	expiredInvitationCount: number;
};
