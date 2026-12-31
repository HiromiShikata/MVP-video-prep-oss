import { useState } from "react";
import type { ClipCandidate } from "../../../../src/domain/entity/clipCandidate";
import type { PlaybackRequest } from "../../components/media/playback";
import { sourceMediaContentPath } from "../../api/sourceMediaContent";
import { mutationFailureMessage } from "../../api/mutationFailureMessage";
import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import type { ClipCandidateStatus } from "../../../../src/domain/entity/clipCandidate";
import { ClipCandidatesView } from "./adapter/presentation/ClipCandidatesView";
import {
	useClipCandidateChanges,
	useClipCandidates,
	useSourceMediaTranscript,
} from "./adapter/repository/useClipCandidates";
import { parseClipRangeText, type ClipRangeText } from "./domain/clipRangeText";

export type ClipCandidatesScreenProps = {
	tenantId: string;
	sourceMediaId: string;
};

export function ClipCandidatesScreen({
	tenantId,
	sourceMediaId,
}: ClipCandidatesScreenProps) {
	const candidates = useClipCandidates(tenantId, sourceMediaId);
	const transcript = useSourceMediaTranscript(tenantId, sourceMediaId);
	const changes = useClipCandidateChanges(tenantId, sourceMediaId);
	const [tab, setTab] = useState<ClipCandidateStatus>("proposed");
	const [notice, setNotice] = useState<string | null>(null);
	const [isBusy, setIsBusy] = useState(false);
	const [playback, setPlayback] = useState<PlaybackRequest | null>(null);

	/** Sends one change, then reloads the list so it shows the saved state. */
	const runChange = (change: () => Promise<unknown>, failure: string) => {
		setIsBusy(true);
		setNotice(null);
		change().then(
			() => {
				setIsBusy(false);
				candidates.reload();
			},
			(error: unknown) => {
				setIsBusy(false);
				setNotice(mutationFailureMessage(error, failure));
			},
		);
	};

	const reviseRange = (clipCandidateId: string, text: ClipRangeText) => {
		if (candidates.state.status !== "loaded") {
			return;
		}
		const parsed = parseClipRangeText(
			text,
			candidates.state.data.sourceMedia.durationSeconds,
		);
		if (!parsed.ok) {
			setNotice(parsed.message);
			return;
		}
		runChange(
			() => changes.reviseCandidateRange(clipCandidateId, parsed.range),
			"時刻を保存できませんでした。",
		);
	};

	return (
		<ClipCandidatesView
			state={candidates.state}
			transcript={
				transcript.state.status === "loaded"
					? { status: "loaded", data: transcript.state.data.segments.items }
					: transcript.state
			}
			tab={tab}
			notice={notice}
			isBusy={isBusy}
			sourceMediaListPath={routePaths.tenantSection(tenantId, "source-media")}
			onRetry={candidates.reload}
			onTabChange={setTab}
			onCreateCandidates={() =>
				runChange(
					() => changes.createCandidates(),
					"切り抜き候補を作成できませんでした。",
				)
			}
			onDecide={(clipCandidateId, decision) =>
				runChange(
					() => changes.decideCandidate(clipCandidateId, decision),
					"判断を保存できませんでした。",
				)
			}
			onReviseRange={reviseRange}
			sourceMediaUrl={sourceMediaContentPath(tenantId, sourceMediaId)}
			playback={playback}
			onPlayCandidate={(candidate: ClipCandidate) =>
				setPlayback({
					startSeconds: candidate.startSeconds,
					endSeconds: candidate.endSeconds,
				})
			}
			onOpenSubtitles={(clipCandidateId) =>
				navigateTo(routePaths.clipSubtitles(tenantId, clipCandidateId))
			}
			onOpenChecks={(clipCandidateId) =>
				navigateTo(routePaths.clipChecks(tenantId, clipCandidateId))
			}
		/>
	);
}
