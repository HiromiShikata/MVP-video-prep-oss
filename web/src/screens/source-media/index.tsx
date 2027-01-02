import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import { SourceMediaListView } from "./adapter/presentation/SourceMediaListView";
import { useSourceMediaList } from "./adapter/repository/useSourceMediaList";
import { rerunSourceMediaTranscript } from "../../api/sourceMediaTranscript";
import { canOperate, type SessionState } from "../../session/session";

export function SourceMediaScreen({
	tenantId,
	session,
}: {
	tenantId: string;
	session: SessionState;
}) {
	const { state, reload } = useSourceMediaList(tenantId);
	return (
		<SourceMediaListView
			canRegister={canOperate(session, "media", "register")}
			state={
				state.status === "loaded"
					? { status: "loaded", data: state.data.items }
					: state
			}
			onRetry={reload}
			onRegister={() =>
				navigateTo(routePaths.tenantSection(tenantId, "source-media/new"))
			}
			onOpen={(sourceMediaId) =>
				navigateTo(
					routePaths.tenantSection(
						tenantId,
						`source-media/${encodeURIComponent(sourceMediaId)}/clip-candidates`,
					),
				)
			}
			canRerun={canOperate(session, "media", "register")}
			onRerun={(sourceMediaId) =>
				rerunSourceMediaTranscript(tenantId, sourceMediaId).then(reload)
			}
		/>
	);
}
