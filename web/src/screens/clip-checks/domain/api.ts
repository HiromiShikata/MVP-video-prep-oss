import type { ApiListResponse } from "../../../api/apiClient";
import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import type {
	ClipCandidateCheck,
	ClipObservation,
} from "../../../../../src/domain/entity/clipCandidateCheck";
import type { StyleRuleValue } from "../../../../../src/domain/entity/styleGuideRule";

/** One item of the check: the criterion, what the candidate shows, and the verdict. */
export type ClipCheckRow = {
	check: ClipCandidateCheck;
	rule: StyleRuleValue | null;
	observation: ClipObservation;
};

/** `GET /api/tenants/{tenantId}/clip-candidates/{id}/checks`. */
export type ClipChecksResponse = ApiListResponse<ClipCheckRow> & {
	clipCandidate: ClipCandidate;
	/**
	 * The style guide the checks ran against, or null when the tenant has none
	 * visible to the user; the screen then leads the user to register one.
	 */
	styleGuide: { id: string; name: string } | null;
};
