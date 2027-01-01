import { useEffect, useRef, useState } from "react";
import type { ClipCandidate } from "../../../../src/domain/entity/clipCandidate";
import { isProcessingActive } from "../../../../src/domain/entity/processingState";
import type { PlaybackRequest } from "../../components/media/playback";
import { sourceMediaContentPath } from "../../api/sourceMediaContent";
import { mutationFailureMessage } from "../../api/mutationFailureMessage";
import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import type { ClipCandidateStatus } from "../../../../src/domain/entity/clipCandidate";
import { canOperate, type SessionState } from "../../session/session";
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
	session: SessionState;
};

export function ClipCandidatesScreen({
	tenantId,
	sourceMediaId,
	session,
}: ClipCandidatesScreenProps) {
	const transcript = useSourceMediaTranscript(tenantId, sourceMediaId);
	// The transcription and the candidate step share the media's processing state.
	const isProcessing =
		transcript.state.status === "loaded" &&
		isProcessingActive(transcript.state.data.processingState);
	const candidates = useClipCandidates(tenantId, sourceMediaId, isProcessing);
	const changes = useClipCandidateChanges(tenantId, sourceMediaId);
	const [tab, setTab] = useState<ClipCandidateStatus>("proposed");
	const [notice, setNotice] = useState<string | null>(null);
	const [rangeError, setRangeError] = useState<{
		candidateId: string;
		message: string;
	} | null>(null);
	const [isBusy, setIsBusy] = useState(false);
	const [playback, setPlayback] = useState<PlaybackRequest | null>(null);
	const wasProcessing = useRef(false);

	// The last read during processing may predate its end, so the list is read once more when it ends.
	const reloadCandidates = candidates.reload;
	useEffect(() => {
		if (wasProcessing.current && !isProcessing) {
			reloadCandidates();
		}
		wasProcessing.current = isProcessing;
	}, [isProcessing, reloadCandidates]);

	/** Sends one change, then reloads the list and the processing state so they show the saved state. */
	const runChange = (change: () => Promise<unknown>, failure: string) => {
		setIsBusy(true);
		setNotice(null);
		change().then(
			() => {
				setIsBusy(false);
				candidates.reload();
				transcript.reload();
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
			setRangeError({ candidateId: clipCandidateId, message: parsed.message });
			return;
		}
		setRangeError(null);
		runChange(
			() => changes.reviseCandidateRange(clipCandidateId, parsed.range),
			"時刻を保存できませんでした。",
		);
	};

	return (
		<ClipCandidatesView
			canCreateCandidates={canOperate(session, "media", "register")}
			canEditCandidates={canOperate(session, "clip_subtitle", "edit")}
			state={candidates.state}
			transcript={
				transcript.state.status === "loaded"
					? { status: "loaded", data: transcript.state.data.segments.items }
					: transcript.state
			}
			tab={tab}
			notice={notice}
			rangeError={rangeError}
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
			processingState={
				transcript.state.status === "loaded"
					? transcript.state.data.processingState
					: undefined
			}
			canRerun={canOperate(session, "media", "register")}
			onRerun={() =>
				changes.rerunTranscript().then(() => {
					transcript.reload();
					candidates.reload();
				})
			}
		/>
	);
}
