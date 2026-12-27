// The model picker of a message box as two buttons: the account, then the model among that account's alone.

import { Dropdown } from "@earendil-works/elanor-react";
import { useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import type { ModelPickerHandle, ModelPickerProps } from "@earendil-works/pi-roam/v1/web/providers";
import { type ComponentType, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

type Rows = NonNullable<ModelPickerProps["models"]>;
type Account = Rows[number];

export function accountPicker(BuiltIn: ComponentType<ModelPickerProps>, holds: () => boolean) {
	return function PickerByAccount(props: ModelPickerProps) {
		const rows = props.models;
		const accounts = useMemo(() => rows?.filter(({ models }) => models.length > 0) ?? [], [rows]);
		// One account, a form, or a choice that can't change: Pi's own.
		if (!holds() || accounts.length < 2 || props.variant !== "ghost" || props.onChange === undefined)
			return <BuiltIn {...props} />;
		return <ByAccount {...props} accounts={accounts} BuiltIn={BuiltIn} change={props.onChange} />;
	};
}

function ByAccount({
	accounts,
	BuiltIn,
	change,
	ref,
	...props
}: ModelPickerProps & {
	readonly accounts: Rows;
	readonly BuiltIn: ComponentType<ModelPickerProps>;
	readonly change: NonNullable<ModelPickerProps["onChange"]>;
}) {
	const { t } = useMessages(messages);
	const { value } = props;
	const popup = usePopup();
	const parts = useRef<HTMLSpanElement>(null);
	const list = useRef<ModelPickerHandle>(null);
	useImperativeHandle(ref, () => ({ open: () => list.current?.open() }), []);
	// The account whose models the list shows while it is open on one that lacks the model in use.
	const [looked, setLooked] = useState<Account["provider"]>();
	const used = accounts.find(({ provider }) => provider === value?.provider);
	const listed = accounts.find(({ provider }) => provider === looked) ?? used;
	// Without its name, which the button says. No account in use (none picked, or gone): every model, as Pi lists them.
	const models = useMemo(() => (listed === undefined ? accounts : [{ ...listed, name: "" }]), [listed, accounts]);
	const model = used?.models.find((each) => each.model === value?.model)?.name ?? value?.model;
	const lacks = (account: Account) => value !== null && !account.models.some((each) => each.model === value.model);
	const pick = (provider: Account["provider"] | null) => {
		const next = accounts.find((each) => each.provider === provider);
		if (next === undefined || next === used) return;
		// The model and the thinking level stay. Without the model nothing changes until the person picks one.
		if (value !== null && !lacks(next)) change({ ...value, provider: next.provider });
		else setLooked(next.provider);
	};
	useEffect(() => {
		const trigger = parts.current?.querySelector("[data-providers-model-trigger]");
		if (looked === undefined || !trigger) return;
		// Closed without a pick, the list is the account in use's again. The picker tells no close but here.
		let opened = false;
		const watch = new MutationObserver(() => {
			if (trigger.getAttribute("aria-expanded") === "true") opened = true;
			else if (opened) setLooked(undefined);
		});
		watch.observe(trigger, { attributeFilter: ["aria-expanded"] });
		// Once the accounts' own list has given the focus back.
		const opening = setTimeout(() => list.current?.open(), 0);
		return () => {
			clearTimeout(opening);
			watch.disconnect();
		};
	}, [looked]);
	return (
		<span className={styles.parts} data-account-switch="" ref={parts}>
			<Dropdown.Root onOpenChange={popup.onOpenChange} onValueChange={pick} open={popup.open} value={used?.provider ?? null}>
				<Dropdown.Trigger
					aria-label={t("account")}
					className={styles.account}
					data-account-switch-trigger=""
					density="compact"
					variant="ghost"
				>
					{used?.name ?? t("choose")}
				</Dropdown.Trigger>
				<Dropdown.Portal>
					<Dropdown.Positioner>
						<Dropdown.Popup data-account-switch-accounts="">
							<Dropdown.List>
								{accounts.map((account) => (
									<Dropdown.Item data-account-switch-account={account.name} key={account.provider} value={account.provider}>
										<Dropdown.ItemText>
											{account.name}
											{lacks(account) ? (
												<span className={styles.lacks} data-account-switch-lacks="">
													{t("lacks", model ?? "")}
												</span>
											) : null}
										</Dropdown.ItemText>
										<Dropdown.ItemIndicator />
									</Dropdown.Item>
								))}
							</Dropdown.List>
						</Dropdown.Popup>
					</Dropdown.Positioner>
				</Dropdown.Portal>
			</Dropdown.Root>
			<BuiltIn {...props} models={models} onChange={change} ref={list} />
		</span>
	);
}
