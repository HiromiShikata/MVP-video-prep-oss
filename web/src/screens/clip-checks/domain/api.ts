import type { ApiListResponse } from "../../../api/apiClient";
import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import type {
	ClipCandidateCheck,
	ClipObservation,
} from "../../../../../src/domain/entity/clipCandidateCheck";
import type { StyleRuleValue } from "../../../../../src/domain/entity/styleGuideRule";

export type ClipCheckRow = {
	check: ClipCandidateCheck;
	rule: StyleRuleValue | null;
	observation: ClipObservation;
};

export type ClipChecksResponse = ApiListResponse<ClipCheckRow> & {
	clipCandidate: ClipCandidate;
	styleGuide: { id: string; name: string } | null;
};
