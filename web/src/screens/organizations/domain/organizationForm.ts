import { canOperate, type SessionState } from "../../../session/session";

export type OrganizationNameBody = {
	name: string;
};

const NAME_REQUIRED_MESSAGE = "組織の名前を入力してください。";
const GENERAL_SAVE_FAILURE_MESSAGE =
	"保存できませんでした。入力内容を確認して再度お試しください。";

export const organizationNameErrorOf = (input: string): string | null =>
	input.trim() === "" ? NAME_REQUIRED_MESSAGE : null;

export const organizationNameBodyOf = (
	input: string,
): OrganizationNameBody => ({
	name: input.trim(),
});

/** Creating and renaming an organization needs the organization import operation. */
export const canEditOrganizationName = (session: SessionState): boolean =>
	canOperate(session, "user_invitation", "import");

export const organizationSaveErrorMessageOf = (reason: string): string => {
	switch (reason) {
		case "name_duplicated":
			return "同じ名前の組織があります。";
		case "name_empty":
			return NAME_REQUIRED_MESSAGE;
		default:
			return GENERAL_SAVE_FAILURE_MESSAGE;
	}
};
