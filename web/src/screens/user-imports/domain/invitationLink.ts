import type { CsvImportResult } from "./csvImport";

/** The invitation a user import creates for one registered user. */
export type ImportedInvitation = {
	id: string;
	email: string;
	acceptUrl: string;
};

export const importedInvitationsOf = (response: {
	invitations?: ReadonlyArray<ImportedInvitation>;
}): ReadonlyArray<ImportedInvitation> => response.invitations ?? [];

/** The links are shown once, only right after a registration that created invitations. */
export const canShowInvitationLinks = (result: CsvImportResult): boolean =>
	result.status === "registered" && (result.invitations ?? []).length > 0;
