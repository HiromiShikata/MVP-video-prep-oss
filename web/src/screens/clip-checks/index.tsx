import { useMemo, useState } from "react";
import type { PlaybackRequest } from "../../components/media/playback";
import { sourceMediaContentPath } from "../../api/sourceMediaContent";
import { ApiError } from "../../api/apiClient";
import { mutationFailureMessage } from "../../api/mutationFailureMessage";
import { routePaths } from "../../routing/routes";
import type { SessionState } from "../../session/session";
import { canOperate } from "../../session/session";
import { ClipChecksView } from "./adapter/presentation/ClipChecksView";
import {
	useClipCheckRun,
	useClipChecks,
} from "./adapter/repository/useClipChecks";
import type { CheckFilter } from "./domain/clipCheckRow";

export type ClipChecksScreenProps = {
	tenantId: string;
	clipCandidateId: string;
	session: SessionState;
};

export function ClipChecksScreen({
	tenantId,
	clipCandidateId,
	session,
}: ClipChecksScreenProps) {
	const checks = useClipChecks(tenantId, clipCandidateId);
	const run = useClipCheckRun(tenantId, clipCandidateId);
	const [filter, setFilter] = useState<CheckFilter>("all");
	const [notice, setNotice] = useState<string | null>(null);
	const [isBusy, setIsBusy] = useState(false);
	const [styleGuideMissing, setStyleGuideMissing] = useState(false);

	const runChecks = () => {
		setIsBusy(true);
		setNotice(null);
		run.runChecks().then(
			() => {
				setIsBusy(false);
				checks.reload();
			},
			(error: unknown) => {
				setIsBusy(false);
				if (error instanceof ApiError && error.code === "style_guide_missing") {
					setStyleGuideMissing(true);
					return;
				}
				setNotice(
					mutationFailureMessage(error, "照合を開始できませんでした。"),
				);
			},
		);
	};

	const clipCandidate =
		checks.state.status === "loaded" ? checks.state.data.clipCandidate : null;
	const noStyleGuide =
		checks.state.status === "loaded" && checks.state.data.styleGuide === null;
	const playback = useMemo<PlaybackRequest | null>(
		() =>
			clipCandidate === null
				? null
				: {
						startSeconds: clipCandidate.startSeconds,
						endSeconds: clipCandidate.endSeconds,
					},
		[clipCandidate],
	);

	const sourceMediaPath =
		checks.state.status === "loaded"
			? routePaths.clipCandidates(
					tenantId,
					checks.state.data.clipCandidate.sourceMediaId,
				)
			: routePaths.tenantSection(tenantId, "source-media");

	return (
		<ClipChecksView
			canCheck={canOperate(session, "clip_subtitle", "check")}
			state={checks.state}
			filter={filter}
			notice={notice}
			isBusy={isBusy}
			breadcrumbs={[
				{
					label: "素材",
					href: routePaths.tenantSection(tenantId, "source-media"),
				},
				{ label: "切り抜き候補", href: sourceMediaPath },
				{ label: "基準との照合" },
			]}
			correctionTarget={(itemCode) =>
				itemCode === "duration"
					? {
							label: "時間の範囲を直す",
							href:
								checks.state.status === "loaded"
									? routePaths.clipCandidates(
											tenantId,
											checks.state.data.clipCandidate.sourceMediaId,
										)
									: sourceMediaPath,
						}
					: {
							label: "字幕を直す",
							href: routePaths.clipSubtitles(tenantId, clipCandidateId),
						}
			}
			sourceMediaUrl={sourceMediaContentPath(
				tenantId,
				clipCandidate?.sourceMediaId ?? "",
			)}
			playback={playback}
			onRetry={checks.reload}
			styleGuideName={
				checks.state.status === "loaded"
					? (checks.state.data.styleGuide?.name ?? null)
					: null
			}
			styleGuideMissing={styleGuideMissing || noStyleGuide}
			styleGuidesHref={routePaths.tenantSection(tenantId, "style-guides")}
			onRunChecks={runChecks}
			onFilterChange={setFilter}
		/>
	);
}
