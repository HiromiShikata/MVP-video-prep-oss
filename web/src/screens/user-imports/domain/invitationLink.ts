import type { CsvImportResult } from "./csvImport";

export type ImportedInvitation = {
	id: string;
	email: string;
	acceptUrl: string;
};

export const importedInvitationsOf = (response: {
	invitations?: ReadonlyArray<ImportedInvitation>;
}): ReadonlyArray<ImportedInvitation> => response.invitations ?? [];

export const canShowInvitationLinks = (result: CsvImportResult): boolean =>
	result.status === "registered" && (result.invitations ?? []).length > 0;
