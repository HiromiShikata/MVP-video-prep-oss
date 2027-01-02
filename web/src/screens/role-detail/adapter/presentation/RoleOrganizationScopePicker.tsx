import {
	organizationPickerItemsOf,
	type OrganizationOption,
} from "../../domain/roleOrganizationScope";

export type RoleOrganizationScopePickerProps = {
	organizations: ReadonlyArray<OrganizationOption>;
	selectedOrganizationIds: ReadonlyArray<string>;
	errorMessage: string | null;
	onToggleOrganization: (organizationId: string) => void;
};

export function RoleOrganizationScopePicker({
	organizations,
	selectedOrganizationIds,
	errorMessage,
	onToggleOrganization,
}: RoleOrganizationScopePickerProps) {
	const items = organizationPickerItemsOf(
		organizations,
		selectedOrganizationIds,
	);
	return (
		<section className="flex flex-col gap-3">
			<h2 className="text-xl font-bold text-foreground">見られる組織</h2>
			<fieldset
				aria-label="見られる組織"
				className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0"
			>
				{items.map((item) => (
					<label
						key={item.id}
						className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-background px-3 text-base text-foreground"
					>
						<input
							type="checkbox"
							checked={item.checked}
							onChange={() => onToggleOrganization(item.id)}
						/>
						{item.name}
					</label>
				))}
			</fieldset>
			{errorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{errorMessage}
				</p>
			)}
		</section>
	);
}
