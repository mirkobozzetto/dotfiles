// The model a session runs on, whose account it is, and its logo: the same in the tabs and in the sidebar.
//
// The model comes from the session's agent thing, which the server serves from its own rows: holding it starts no
// session's worker and opens no transcript.

import {
	type KindName,
	nul,
	obj,
	sessionOf,
	str,
	type ThingListRow,
	union,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { CompatibleKind, ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { plugin, usePageSlot, useThings } from "@earendil-works/pi-roam/v1/web";
import { ProviderMark } from "@earendil-works/pi-roam/v1/web/providers";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect } from "react";
import { ClaudeMark } from "./claude-mark.tsx";
import styles from "./web.module.css";

const ANTHROPIC = "pi.providers.anthropic";
const MODEL_PROVIDERS = { kind: ModelProvider };
const NO_PROVIDERS: readonly ThingListRow[] = [];

export type Account = { readonly kind: KindName; readonly name: string };

/** The accounts the sessions of `place` may use, one list for all of them; `undefined` while it loads. */
export function useProviders(place: WorkspaceId): readonly ThingListRow[] | undefined {
	const listed = useThings(place, MODEL_PROVIDERS);
	return listed.kind === "loading" ? undefined : listed.kind === "ready" ? listed.rows : NO_PROVIDERS;
}

/** Whose logo a session had last, on this device: drawn at once at the next load, so the names don't move when it answers. */
const KeptAccount = plugin("mirko.session-tabs").pageSlot<Account | null>("account", {
	initial: null,
	stored: { version: 1, schema: union([obj({ kind: str<KindName>(), name: str() }), nul()]) },
});

/** The model `session` runs on and its account among `providers`: the one it had last while they load. */
export function useAccount(
	session: WorkspaceId,
	providers: readonly ThingListRow[] | undefined,
): { readonly choice: ModelChoice | undefined; readonly account: Account | undefined } {
	const { loading, choice } = useModelInUse(session);
	const [kept, setKept] = usePageSlot(KeptAccount, session);
	const found = providers?.find(({ thing }) => thing === choice?.provider);
	const settled = !loading && providers !== undefined;
	const { kind, name } = found ?? {};
	useEffect(() => {
		if (settled) setKept(kind === undefined || name === undefined ? null : { kind, name });
	}, [settled, kind, name, setKept]);
	return { choice, account: settled ? found : (kept ?? undefined) };
}

/** Nothing for a compatible endpoint, which has no logo: Pi's mark for it is a letter, read as part of the name. */
export function AccountLogo({ account }: { readonly account: Account | undefined }) {
	if (account === undefined || account.kind === CompatibleKind.name) return null;
	return (
		<span className={styles.logo}>
			{account.kind === ANTHROPIC ? (
				<ClaudeMark name={account.name} />
			) : (
				<ProviderMark kind={account.kind} labelled name={account.name} size="var(--logo-size)" />
			)}
		</span>
	);
}

const MODEL = ["main", "model", "settings"] as const;

/** The model the session's main conversation runs on: its own choice, else the session's; none known: `undefined`. */
function useModelInUse(session: WorkspaceId): { readonly loading: boolean; readonly choice: ModelChoice | undefined } {
	const agent = useSessionAgent(sessionOf(session), MODEL);
	if (agent.kind !== "ready") return { loading: agent.kind === "loading", choice: undefined };
	const { main, model, settings } = agent.held.data;
	const own = settings.rows.find(({ conversation }) => conversation === main)?.model;
	return { loading: false, choice: own ?? model ?? undefined };
}
