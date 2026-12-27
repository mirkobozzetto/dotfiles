// While the page draws, three parts of Pi's page are wrapped (`wrap.ts`): the conversation's composer, with the open
// request above it (`pinned.tsx`); the request card, which tells whether it is in sight; and the question's form, whose
// words both cards share (`sides.tsx`). Without the first two nothing is pinned.

import {
	contribute,
	defineFacet,
	type FacetHost,
	type PiRoamPrincipal,
	plugin,
	Question,
	type Registry,
	Translations,
	type Writable,
} from "@earendil-works/pi-roam/v1";
import { Components, pageHold, RequestCard, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { SessionComposer, type SessionComposerProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentProps, type ComponentType, useEffect, useLayoutEffect, useRef } from "react";
import { messages } from "./messages.ts";
import { Pinned } from "./pinned.tsx";
import { pinnedRequestsPlugin } from "./plugin.ts";
import { Shared } from "./shared.ts";
import { type FormProps, followedCard, sharedForm } from "./sides.tsx";
import { wrapIn } from "./wrap.ts";

/** The page's request forms by type name, which Pi exports no token for: registries are one by name. */
const RequestViews: Registry<readonly never[], ReadonlyMap<string, { readonly value: unknown }>> = plugin(
	"pi.things",
).registry("request-views", { version: 1 });

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);
	const shared = new Shared();
	const redrawComponents = redrawOf(host, "redraw-components", Components as Registry<readonly never[], unknown>);
	const redrawViews = redrawOf(host, "redraw-views", RequestViews);
	pageHold(self, function PinnedRequests() {
		const components = useRegistry(Components);
		const composer = components?.get(SessionComposer.name)?.value;
		const card = components?.get(RequestCard.name)?.value;
		useLayoutEffect(() => {
			const undoCard = wrapIn<(props: ComponentProps<typeof RequestCard>) => unknown>(
				card,
				"component",
				(builtIn, holds) => followedCard(
						builtIn as ComponentType<ComponentProps<typeof RequestCard>>,
						holds,
						shared,
					) as typeof builtIn,
			);
			if (undoCard === undefined) return;
			const undoComposer = wrapIn<(props: SessionComposerProps) => unknown>(
				composer,
				"component",
				(builtIn, holds) => withPinned(builtIn as ComponentType<SessionComposerProps>, holds) as typeof builtIn,
			);
			if (undoComposer === undefined) {
				undoCard();
				return;
			}
			redrawComponents();
			return () => {
				undoComposer();
				undoCard();
				redrawComponents();
			};
		}, [composer, card]);

		const views = useRegistry(RequestViews);
		const form = useRef<{ readonly entry: object; readonly mine: unknown; readonly undo: () => void }>(undefined);
		// Kept outermost: a form another plugin puts over it later (Free answer's) keeps words of its own, which only a new
		// start from here carries over. That plugin's change makes the registry's value anew, which runs this again.
		useLayoutEffect(() => {
			const entry = views instanceof Map ? views.get(Question.name)?.value : undefined;
			if (typeof entry !== "object" || entry === null) return;
			const now = entry as { Form?: unknown };
			const before = form.current;
			if (before !== undefined && before.entry === entry && before.mine === now.Form) return;
			before?.undo();
			const undo = wrapIn<(props: FormProps) => unknown>(
				entry,
				"Form",
				(builtIn, holds) => sharedForm(builtIn as ComponentType<FormProps>, holds, shared) as typeof builtIn,
			);
			form.current = undo && { entry, mine: now.Form, undo };
			if (undo !== undefined) redrawViews();
		}, [views]);
		useEffect(
			() => () => {
				form.current?.undo();
				form.current = undefined;
				redrawViews();
			},
			[],
		);
		return null;
	});

	function withPinned(BuiltIn: ComponentType<SessionComposerProps>, holds: () => boolean) {
		return function ComposerUnderPinned(props: SessionComposerProps) {
			return (
				<>
					{holds() ? <Pinned conversation={props.conversation} session={props.session} shared={shared} /> : null}
					<BuiltIn {...props} />
				</>
			);
		};
	}
});

/**
 * What draws again all that reads `registry`, for parts changed in place: this plugin's own entries of it are always
 * none, and a new empty list makes the registry's value anew.
 */
function redrawOf(
	host: FacetHost<PiRoamPrincipal>,
	name: string,
	registry: Registry<readonly never[], unknown>,
): () => void {
	let entries: Writable<readonly never[]> | undefined;
	contribute(host, pinnedRequestsPlugin.id(name), (object) => {
		entries = object.writable<readonly never[]>([]);
		object.contribute(registry, entries);
	});
	return () => {
		try {
			entries?.set([]);
		} catch {
			// Its object ended: its entries left the registry, whose readers drew again for that.
		}
	};
}
