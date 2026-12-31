import { navigateTo } from "../../routing/useLocation";
import { routePaths } from "../../routing/routes";
import {
	StyleGuideDetailView,
	type StyleGuideDetailTab,
} from "./adapter/presentation/StyleGuideDetailView";
import { useStyleGuideDetail } from "./adapter/repository/useStyleGuideDetail";

export type StyleGuideDetailScreenProps = {
	tenantId: string;
	styleGuideId: string;
	tab: StyleGuideDetailTab;
};

export function StyleGuideDetailScreen({
	tenantId,
	styleGuideId,
	tab,
}: StyleGuideDetailScreenProps) {
	const { guide, rules, referenceVideos, reloadAll } = useStyleGuideDetail(
		tenantId,
		styleGuideId,
	);
	const base = routePaths.tenantSection(
		tenantId,
		`style-guides/${encodeURIComponent(styleGuideId)}`,
	);
	return (
		<StyleGuideDetailView
			guide={guide.state}
			rules={
				rules.state.status === "loaded"
					? { status: "loaded", data: rules.state.data.items }
					: rules.state
			}
			referenceVideos={
				referenceVideos.state.status === "loaded"
					? { status: "loaded", data: referenceVideos.state.data.items }
					: referenceVideos.state
			}
			tab={tab}
			breadcrumbs={[
				{
					label: "制作基準",
					href: routePaths.tenantSection(tenantId, "style-guides"),
				},
				{ label: "制作基準の詳細" },
			]}
			onSelectTab={(next) =>
				navigateTo(next === "rules" ? base : `${base}?tab=reference-videos`)
			}
			onRetry={reloadAll}
			onEdit={() => navigateTo(`${base}/edit`)}
			onRegisterReferenceVideo={() =>
				navigateTo(`${base}/reference-videos/new`)
			}
		/>
	);
}
