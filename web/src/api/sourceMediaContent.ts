/** The registered video of a source media, served with HTTP Range support. */
export const sourceMediaContentPath = (
	tenantId: string,
	sourceMediaId: string,
): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/source-media/${encodeURIComponent(sourceMediaId)}/content`;
