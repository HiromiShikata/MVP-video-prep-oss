import type { ProcessingState } from "../../../../../src/domain/entity/processingState";
import type { StatusTone } from "../../../components/ui/StatusBadge";
import type { SourceMedia } from "../../../../../src/domain/entity/sourceMedia";

/** One row of `GET /api/tenants/{tenantId}/source-media`. */
export type SourceMediaListItem = SourceMedia & {
	/** Clip candidates waiting for a decision (確認待ち). */
	proposedClipCandidateCount: number;
	/** Checks whose verdict is `fix` (直す). */
	fixCheckCount: number;
};

export type ProcessingStateView = { tone: StatusTone; label: string };

/** Maps a processing state to the badge the list shows. */
export const processingStateView = (
	state: ProcessingState,
): ProcessingStateView => {
	switch (state.kind) {
		case "waiting":
			return { tone: "pending", label: "待機中" };
		case "processing":
			return { tone: "pending", label: "処理中" };
		case "completed":
			return { tone: "success", label: "完了" };
		case "failed":
			return { tone: "danger", label: "失敗" };
	}
};
