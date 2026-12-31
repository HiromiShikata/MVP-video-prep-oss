import type { SourceMedia } from "../../entity/sourceMedia";
import type { TenantUserOrganization } from "../../entity/tenantUserOrganization";
import { resolveOrganizationIdsByTenantUser } from "../organizationScope";

export type MediaOrganizationDependencies = {
	tenantUserOrganizations: {
		findByTenantUserIds(
			tenantUserIds: readonly string[],
		): Promise<readonly TenantUserOrganization[]>;
	};
};

type Registrant = Pick<SourceMedia, "registeredByTenantUserId">;

export const organizationIdsOfMediaRegistrants = (
	deps: MediaOrganizationDependencies,
	medias: readonly Registrant[],
): Promise<ReadonlyMap<string, readonly string[]>> =>
	resolveOrganizationIdsByTenantUser(
		{ tenantUserOrganizations: deps.tenantUserOrganizations },
		{
			tenantUserIds: [
				...new Set(
					medias.flatMap((media) =>
						media.registeredByTenantUserId === null
							? []
							: [media.registeredByTenantUserId],
					),
				),
			],
		},
	);

export const mediaOrganizationIds = (
	organizations: ReadonlyMap<string, readonly string[]>,
	media: Registrant,
): readonly string[] =>
	media.registeredByTenantUserId === null
		? []
		: (organizations.get(media.registeredByTenantUserId) ?? []);

export const organizationIdsOfMedia = async (
	deps: MediaOrganizationDependencies,
	media: Registrant,
): Promise<readonly string[]> =>
	mediaOrganizationIds(
		await organizationIdsOfMediaRegistrants(deps, [media]),
		media,
	);
