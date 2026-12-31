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
	rule: StyleRuleValue;
	observation: ClipObservation;
};

/** `GET /api/tenants/{tenantId}/clip-candidates/{id}/checks`. */
export type ClipChecksResponse = ApiListResponse<ClipCheckRow> & {
	clipCandidate: ClipCandidate;
	/** The style guide the checks ran against; the screen shows its name. */
	styleGuide: { id: string; name: string };
};
