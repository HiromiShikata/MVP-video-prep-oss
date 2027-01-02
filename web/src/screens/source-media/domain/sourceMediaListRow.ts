import type { ProcessingState } from "../../../../../src/domain/entity/processingState";
import type { StatusTone } from "../../../components/ui/StatusBadge";
import type { SourceMedia } from "../../../../../src/domain/entity/sourceMedia";

export type SourceMediaListItem = SourceMedia & {
	proposedClipCandidateCount: number;
	fixCheckCount: number;
};

export type ProcessingStateView = { tone: StatusTone; label: string };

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
