import { type DomainResult, fail, succeed } from "../result";
import type { Timestamp } from "./timestamp";

export type StyleGuide = {
	id: string;
	tenantId: string;
	name: string;
	updatedAt: Timestamp;
	createdByTenantUserId?: string;
};

export const createStyleGuide = (
	input: StyleGuide,
): DomainResult<StyleGuide, { reason: "name_empty" }> =>
	input.name.trim() === "" ? fail({ reason: "name_empty" }) : succeed(input);
