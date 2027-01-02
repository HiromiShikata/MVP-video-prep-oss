import { useState } from "react";
import type { SessionState } from "../../session/session";
import { canOperate } from "../../session/session";
import { ApiError } from "../../api/apiClient";
import { routePaths } from "../../routing/routes";
import { navigateTo } from "../../routing/useLocation";
import {
	styleGuideNameErrorMessage,
	validateStyleGuideName,
} from "./domain/styleGuideName";
import {
	StyleGuideListView,
	type StyleGuideCreateState,
} from "./adapter/presentation/StyleGuideListView";
import {
	createStyleGuide,
	useStyleGuideList,
} from "./adapter/repository/useStyleGuideList";

const CLOSED: StyleGuideCreateState = {
	isOpen: false,
	name: "",
	nameError: null,
	isSaving: false,
	failureMessage: null,
};

const createFailureMessage = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "制作基準を作成できませんでした。もう一度お試しください。";

export function StyleGuidesScreen({
	tenantId,
	session,
}: {
	tenantId: string;
	session: SessionState;
}) {
	const { state, reload } = useStyleGuideList(tenantId);
	const [create, setCreate] = useState<StyleGuideCreateState>(CLOSED);

	const submit = () => {
		const nameError = validateStyleGuideName(create.name);
		if (nameError !== null) {
			setCreate((current) => ({
				...current,
				nameError: styleGuideNameErrorMessage[nameError],
			}));
			return;
		}
		setCreate((current) => ({
			...current,
			isSaving: true,
			failureMessage: null,
		}));
		createStyleGuide(tenantId, create.name.trim()).then(
			(created) => {
				navigateTo(
					routePaths.tenantSection(
						tenantId,
						`style-guides/${encodeURIComponent(created.id)}`,
					),
				);
			},
			(error: unknown) => {
				setCreate((current) => ({
					...current,
					isSaving: false,
					failureMessage: createFailureMessage(error),
				}));
			},
		);
	};

	return (
		<StyleGuideListView
			canCreate={canOperate(session, "style_guide", "create")}
			state={
				state.status === "loaded"
					? { status: "loaded", data: state.data.items }
					: state
			}
			onRetry={reload}
			create={create}
			onOpenCreate={() => setCreate({ ...CLOSED, isOpen: true })}
			onCloseCreate={() => setCreate(CLOSED)}
			onChangeCreateName={(name) =>
				setCreate((current) => ({ ...current, name, nameError: null }))
			}
			onSubmitCreate={submit}
			onOpenStyleGuide={(styleGuideId) =>
				navigateTo(
					routePaths.tenantSection(
						tenantId,
						`style-guides/${encodeURIComponent(styleGuideId)}`,
					),
				)
			}
		/>
	);
}
