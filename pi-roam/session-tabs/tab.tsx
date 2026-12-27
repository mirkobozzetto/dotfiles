// One tab: its model provider's logo, its session's name, what the session is doing, and on hover the model and account.
//
// The model comes from the session's agent thing, which the server serves from its own rows: holding it starts no
// session's worker and opens no transcript. The models' names are read only while the tooltip is open.

import { Tooltip } from "@earendil-works/elanor-react";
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
import { CompatibleKind } from "@earendil-works/pi-roam/v1/providers";
import { messages as sessionsMessages } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorIcon, plugin, useLinks, useMessages, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { ProviderMark, shownChoice, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import {
	markOf,
	type RowStatus,
	reasonOf,
	SessionMark,
	useFailureWords,
	useSessionAgent,
} from "@earendil-works/pi-roam/v1/web/sessions";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { memo, useEffect } from "react";
import { ClaudeMark } from "./claude-mark.tsx";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

const HINT_DELAY_MS = 300;
const ANTHROPIC = "pi.providers.anthropic";

type TabProps = {
	readonly session: WorkspaceId;
	readonly name: string;
	readonly shown: boolean;
	/** The session's row facts; `undefined` while they load. */
	readonly status: RowStatus | undefined;
	/** Whether its agent asked the person something still open. */
	readonly asks: boolean;
	/** The model providers' things the project's sessions may use; `undefined` while they load. */
	readonly providers: readonly ThingListRow[] | undefined;
};

/** Whose logo a tab drew last, on this device: drawn at once at the next load, so the names don't move when it answers. */
const KeptAccount = plugin("mirko.session-tabs").pageSlot<{ readonly kind: KindName; readonly name: string } | null>(
	"account",
	{ initial: null, stored: { version: 1, schema: union([obj({ kind: str<KindName>(), name: str() }), nul()]) } },
);

export const SessionTab = memo(function SessionTab({ session, name, shown, status, asks, providers }: TabProps) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { loading, choice } = useModelInUse(session);
	const [kept, setKept] = usePageSlot(KeptAccount, session);
	const found = providers?.find(({ thing }) => thing === choice?.provider);
	const settled = !loading && providers !== undefined;
	const account = settled ? found : (kept ?? undefined);
	const { kind, name: accountName } = found ?? {};
	useEffect(() => {
		if (settled) setKept(kind === undefined || accountName === undefined ? null : { kind, name: accountName });
	}, [settled, kind, accountName, setKept]);
	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				delay={HINT_DELAY_MS}
				render={
					<a
						aria-current={shown ? "page" : undefined}
						className={styles.tab}
						data-session-tab={session}
						href={links.href({ kind: "workspace", workspace: session })}
					>
						{/* A compatible endpoint has no logo: Pi's mark for it is a letter, which reads as part of the name. */}
						{account === undefined || account.kind === CompatibleKind.name ? null : account.kind === ANTHROPIC ? (
							<ClaudeMark name={account.name} />
						) : (
							<ProviderMark kind={account.kind} labelled name={account.name} size="var(--logo-size)" />
						)}
						<span className={styles.name}>{name || t("unnamed")}</span>
						<Marks asks={asks} status={status} />
					</a>
				}
			/>
			<Tooltip.Portal>
				<Tooltip.Positioner side="bottom">
					<Tooltip.Popup data-session-tab-hint="">
						<Hint
							account={account?.name}
							asks={asks}
							choice={choice}
							name={name}
							session={session}
							status={status}
						/>
					</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
});

const MODEL = ["main", "model", "settings"] as const;

/** The model the session's main conversation runs on: its own choice, else the session's; none known: `undefined`. */
function useModelInUse(session: WorkspaceId): { readonly loading: boolean; readonly choice: ModelChoice | undefined } {
	const agent = useSessionAgent(sessionOf(session), MODEL);
	if (agent.kind !== "ready") return { loading: agent.kind === "loading", choice: undefined };
	const { main, model, settings } = agent.held.data;
	const own = settings.rows.find(({ conversation }) => conversation === main)?.model;
	return { loading: false, choice: own ?? model ?? undefined };
}

/**
 * What the session is doing, each state a shape of its own: at work (the sidebar's moving mark), a question open for the
 * person, an answer not read yet, or failed; nothing while there is nothing to say. A failed one takes an icon, as Pi's
 * mark for it is the unread dot in another colour.
 */
function Marks({ status, asks }: Pick<TabProps, "status" | "asks">) {
	const { t } = useMessages(messages);
	const { t: say } = useMessages(sessionsMessages);
	const state = status === undefined ? "idle" : markOf(status);
	return (
		<>
			{state === "working" ? (
				<span aria-label={say("markWorking")} className={styles.mark} data-session-mark="working" role="img">
					<WorkingMark working />
				</span>
			) : null}
			{state === "failed" ? (
				<span
					aria-label={say("markFailed")}
					className={`${styles.mark} ${styles.failed}`}
					data-session-mark="failed"
					role="img"
				>
					<ErrorIcon />
				</span>
			) : null}
			{asks ? (
				<span
					aria-label={t("asks")}
					className={`${styles.mark} ${styles.asks}`}
					data-session-mark="asks"
					role="img"
				>
					?
				</span>
			) : null}
			{state === "unread" && !asks ? <SessionMark status="unread" /> : null}
		</>
	);
}

/** The tooltip's lines: the name whole, the model and its account, what the session is doing. */
function Hint({
	session,
	name,
	choice,
	account,
	status,
	asks,
}: Pick<TabProps, "session" | "name" | "status" | "asks"> & {
	readonly choice: ModelChoice | undefined;
	readonly account: string | undefined;
}) {
	const { t } = useMessages(messages);
	const { t: say } = useMessages(sessionsMessages);
	const models = useSessionModels(session, "own");
	const state = status === undefined ? "idle" : markOf(status);
	const reason = state === "failed" && status !== undefined ? reasonOf(status) : undefined;
	const why = useFailureWords(reason === undefined ? undefined : { reason }) ?? reason;
	const lines = [name || t("unnamed")];
	if (choice !== undefined) {
		const model = shownChoice(models.kind === "ready" ? models.rows : undefined, choice).name;
		lines.push(account === undefined ? model : `${model} · ${account}`);
	}
	if (state === "working") lines.push(say("markWorking"));
	if (state === "failed") lines.push(why === undefined ? say("markFailed") : say("markFailedWhy", why));
	if (asks) lines.push(t("asks"));
	else if (state === "unread") lines.push(say("markUnread"));
	return lines.map((line) => <div key={line}>{line}</div>);
}
