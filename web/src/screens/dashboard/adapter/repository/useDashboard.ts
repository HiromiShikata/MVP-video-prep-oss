import { useApiResource } from "../../../../api/useApiResource";
import type { DashboardResponse } from "../../domain/api";

/** Loads `GET /api/tenants/{tenantId}/dashboard`. */
export const useDashboard = (tenantId: string) =>
	useApiResource<DashboardResponse>(
		`/api/tenants/${encodeURIComponent(tenantId)}/dashboard`,
		"ダッシュボードを読み込めませんでした。",
	);
