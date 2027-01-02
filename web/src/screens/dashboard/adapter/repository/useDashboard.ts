import { useApiResource } from "../../../../api/useApiResource";
import type { DashboardResponse } from "../../domain/api";

export const useDashboard = (tenantId: string) =>
	useApiResource<DashboardResponse>(
		`/api/tenants/${encodeURIComponent(tenantId)}/dashboard`,
		"ダッシュボードを読み込めませんでした。",
	);
