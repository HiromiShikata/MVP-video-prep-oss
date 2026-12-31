import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import type { SessionState } from "../../session/session";
import { canOperate } from "../../session/session";
import { SourceMediaListView } from "./adapter/presentation/SourceMediaListView";
import { useSourceMediaList } from "./adapter/repository/useSourceMediaList";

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
		/>
	);
}
