import { Button } from "../../../../components/ui/Button";
import { Card } from "../../../../components/ui/Card";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { TextField } from "../../../../components/ui/TextField";
import type {
	TenantCreateErrors,
	TenantCreateInput,
} from "../../domain/tenantCreateInput";

export type TenantCreateStage = "input" | "confirm" | "created";

export type CreatedTenantView = {
	tenantId: string;
	tenantName: string;
	ownerEmail: string;
	inviteUrl: string;
	expiresLabel: string;
};

export type TenantCreateViewProps = {
	stage: TenantCreateStage;
	input: TenantCreateInput;
	errors: TenantCreateErrors;
	onChangeName: (value: string) => void;
	onChangeOwnerEmail: (value: string) => void;
	onChangeSourceMediaRetentionDays: (value: string) => void;
	onReview: () => void;
	onBack: () => void;
	onCreate: () => void;
	isCreating: boolean;
	createErrorMessage: string | null;
	created: CreatedTenantView | null;
	onCopyLink: () => void;
	onOpenTenant: () => void;
};

const detailRow = (label: string, value: string) => (
	<div className="flex flex-col gap-1">
		<dt className="text-sm text-muted-foreground">{label}</dt>
		<dd className="text-base text-foreground">{value}</dd>
	</div>
);

export function TenantCreateView(props: TenantCreateViewProps) {
	const { stage, input, errors, created } = props;
	if (stage === "created" && created !== null) {
		return (
			<div className="flex flex-col gap-6">
				<PageHeader
					breadcrumbs={[
						{ label: "テナント", href: "/tenants" },
						{ label: "テナントを作成" },
					]}
					title="テナントを作成"
					action={
						<div className="flex flex-wrap gap-2">
							<Button variant="secondary" onClick={props.onOpenTenant}>
								テナントを開く
							</Button>
							<Button onClick={props.onCopyLink}>リンクをコピー</Button>
						</div>
					}
				/>
				<Card title="Owner の招待">
					<dl className="grid gap-4 md:grid-cols-2">
						{detailRow("名前", created.tenantName)}
						{detailRow("Owner のメールアドレス", created.ownerEmail)}
					</dl>
				</Card>
				<Card title="招待リンク">
					<p className="text-sm text-danger">
						この画面を離れると、リンクは二度と表示されません。
					</p>
					<dl className="grid gap-4 md:grid-cols-2">
						<div className="flex flex-col gap-1">
							<dt className="text-sm text-muted-foreground">URL</dt>
							<dd className="break-all rounded-md bg-muted p-3 text-sm text-foreground">
								{created.inviteUrl}
							</dd>
						</div>
						{detailRow("期限", created.expiresLabel)}
					</dl>
				</Card>
			</div>
		);
	}
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				breadcrumbs={[
					{ label: "テナント", href: "/tenants" },
					{ label: "テナントを作成" },
				]}
				title="テナントを作成"
				action={
					stage === "input" ? (
						<Button onClick={props.onReview}>確認へ進む</Button>
					) : (
						<Button onClick={props.onCreate} disabled={props.isCreating}>
							{props.isCreating ? "作成中" : "テナントを作成"}
						</Button>
					)
				}
			/>
			{stage === "input" ? (
				<Card title="テナントの情報">
					<div className="grid gap-4 md:grid-cols-2">
						<TextField
							id="tenant-name"
							label="名前"
							value={input.name}
							onChange={props.onChangeName}
							required
							error={errors.name}
						/>
						<TextField
							id="owner-email"
							label="Owner のメールアドレス"
							type="email"
							value={input.ownerEmail}
							onChange={props.onChangeOwnerEmail}
							required
							error={errors.ownerEmail}
						/>
						<TextField
							id="tenant-retention-days"
							label="素材の保存期間（日）"
							value={input.sourceMediaRetentionDays}
							onChange={props.onChangeSourceMediaRetentionDays}
							required
							error={errors.sourceMediaRetentionDays}
						/>
					</div>
				</Card>
			) : (
				<Card
					title="作成の確認"
					footer={
						<Button variant="secondary" onClick={props.onBack}>
							戻る
						</Button>
					}
				>
					<dl className="grid gap-4 md:grid-cols-2">
						{detailRow("名前", input.name)}
						{detailRow("Owner のメールアドレス", input.ownerEmail)}
						{detailRow(
							"素材の保存期間（日）",
							`${input.sourceMediaRetentionDays} 日`,
						)}
					</dl>
					{props.createErrorMessage === null ? null : (
						<p role="alert" className="text-sm text-danger">
							{props.createErrorMessage}
						</p>
					)}
				</Card>
			)}
		</div>
	);
}
