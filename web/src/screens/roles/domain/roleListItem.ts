import type { RoleKind } from "../../../../../src/domain/entity/role";

export type RoleListItem = {
	id: string;
	name: string;
	kind: RoleKind;
	memberCount: number;
};

export const roleKindLabel = (kind: RoleKind): string =>
	kind === "custom" ? "作成" : "固定";

export const ROLE_NAME_REQUIRED_MESSAGE = "ロールの名前を入力してください。";
export const ROLE_NAME_TOO_LONG_MESSAGE =
	"ロールの名前は 100 文字以内にしてください。";

const maxRoleNameLength = 100;

export const validateRoleName = (name: string): string | null => {
	if (name.trim() === "") {
		return ROLE_NAME_REQUIRED_MESSAGE;
	}
	return name.trim().length > maxRoleNameLength
		? ROLE_NAME_TOO_LONG_MESSAGE
		: null;
};
