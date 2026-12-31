import { useState } from "react";
import { mutationFailureMessage } from "../../api/mutationFailureMessage";
import { routePaths } from "../../routing/routes";
import { ClipChecksView } from "./adapter/presentation/ClipChecksView";
import {
	useClipCheckRun,
	useClipChecks,
} from "./adapter/repository/useClipChecks";
import type { CheckFilter } from "./domain/clipCheckRow";

export type ClipChecksScreenProps = {
	tenantId: string;
	clipCandidateId: string;
};

export function ClipChecksScreen({
	tenantId,
	clipCandidateId,
}: ClipChecksScreenProps) {
	const checks = useClipChecks(tenantId, clipCandidateId);
	const run = useClipCheckRun(tenantId, clipCandidateId);
	const [filter, setFilter] = useState<CheckFilter>("all");
	const [notice, setNotice] = useState<string | null>(null);
	const [isBusy, setIsBusy] = useState(false);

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
				setNotice(
					mutationFailureMessage(error, "照合を開始できませんでした。"),
				);
			},
		);
	};

	const sourceMediaPath =
		checks.state.status === "loaded"
			? routePaths.clipCandidates(
					tenantId,
					checks.state.data.clipCandidate.sourceMediaId,
				)
			: routePaths.tenantSection(tenantId, "source-media");

	return (
		<ClipChecksView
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
			styleGuidePath={(styleGuideId) =>
				routePaths.tenantSection(
					tenantId,
					`style-guides/${encodeURIComponent(styleGuideId)}`,
				)
			}
			onRetry={checks.reload}
			onRunChecks={runChecks}
			onFilterChange={setFilter}
		/>
	);
}
