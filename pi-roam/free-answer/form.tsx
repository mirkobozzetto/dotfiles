// The question's form with a field under its choices. Everything else a question shows (no choices, answered, closed)
// is Pi's own form.

import {
	Button,
	Field,
	Fieldset,
	Form,
	Notice,
	Radio,
	SelectionControlAndLabel,
	Stack,
	TextArea,
} from "@earendil-works/elanor-react";
import { checkValue, Question, type RequestId, type Static } from "@earendil-works/pi-roam/v1";
import { type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { Component, type ComponentType, type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

export type QuestionProps = RequestFormProps<Static<typeof Question.input>, Static<typeof Question.answer>>;

/** What is marked (a choice by its place, the field, or nothing yet) and what the field holds. */
type Draft = { readonly marked: string; readonly own: string };

const OWN = "own";
const NOTHING: Draft = { marked: "", own: "" };

/** Pi's question form (`BuiltIn`) with the field; what was typed is kept while the page stays, the Inbox's included. */
export function freeAnswerForm(BuiltIn: ComponentType<QuestionProps>, holds: () => boolean): ComponentType<QuestionProps> {
	const drafts = new Map<RequestId, Draft>();
	return function QuestionWithField(props: QuestionProps) {
		const { input, canAnswer, refreshing, session } = props;
		// Only an agent's question: a plugin's own server code may count on getting one of its choices. A reread keeps the
		// field mounted with its caret, as Pi's own text question does.
		const offered = holds() && session !== undefined && Array.isArray(input.choices) && (canAnswer || refreshing);
		if (!offered) return <BuiltIn {...props} />;
		return (
			<Otherwise shows={<BuiltIn {...props} />}>
				<ChoicesAndField {...props} choices={[...new Set(input.choices)]} drafts={drafts} />
			</Otherwise>
		);
	};
}

/** Pi's own form in place of one that cannot draw. */
class Otherwise extends Component<{ readonly shows: ReactNode; readonly children: ReactNode }> {
	override state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	override render() {
		return this.state.failed ? this.props.shows : this.props.children;
	}
}

function ChoicesAndField({
	request,
	choices,
	drafts,
	compact,
	canAnswer,
	pending,
	failed,
	answer,
	decline,
}: QuestionProps & { readonly choices: readonly string[]; readonly drafts: Map<RequestId, Draft> }) {
	const { t } = useMessages(messages);
	const [draft, setDraft] = useState(() => drafts.get(request) ?? NOTHING);
	const [refused, setRefused] = useState(false);
	const errorId = useId();
	const change = (next: Draft) => {
		setRefused(false);
		drafts.set(request, next);
		setDraft(next);
	};
	const text = draft.marked === OWN ? draft.own : (choices[Number(draft.marked || "-1")] ?? "");
	const valid = text.trim() !== "" && checkValue(Question.answer, { text }) === undefined;
	const tooLong = draft.marked === OWN && text.trim() !== "" && !valid;
	const wrong = canAnswer && (refused || tooLong);
	const error = wrong ? t("invalid") : canAnswer && failed ? t("failed") : undefined;
	const describedBy = error === undefined ? undefined : errorId;
	const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		// The caret's keys are the field's, not the radios'.
		if (/^(Arrow|Home|End)/.test(event.key)) event.stopPropagation();
		if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
			event.preventDefault();
			event.currentTarget.form?.requestSubmit();
		}
	};
	return (
		<Form
			data-free-answer=""
			onFormSubmit={() => {
				if (!canAnswer || pending) return;
				if (!valid) {
					setRefused(true);
					return;
				}
				drafts.delete(request);
				void answer({ text });
			}}
		>
			<Stack align="stretch" gap={compact ? "small" : "medium"}>
				<Fieldset.Root
					disabled={pending}
					render={
						<Radio.Group
							aria-describedby={describedBy}
							aria-invalid={wrong}
							aria-label={t("answers")}
							onValueChange={(marked: string) => change({ ...draft, marked })}
							value={draft.marked}
						/>
					}
				>
					<Stack align="stretch" gap="small">
						<Stack
							align="stretch"
							className={styles.choices}
							data-waiting={canAnswer ? undefined : ""}
							gap={compact ? "xxSmall" : "small"}
						>
							{choices.map((choice, at) => (
								<SelectionControlAndLabel
									control={
										<Radio.Root data-coding-answer={choice} value={String(at)}>
											<Radio.Indicator />
										</Radio.Root>
									}
									key={choice}
								>
									{choice}
								</SelectionControlAndLabel>
							))}
						</Stack>
						<div className={styles.own}>
							<Radio.Root aria-label={t("own")} data-free-answer-own="" value={OWN}>
								<Radio.Indicator />
							</Radio.Root>
							<Field.Root className={styles.field} invalid={tooLong}>
								<TextArea
									aria-describedby={describedBy}
									aria-label={t("own")}
									disabled={pending}
									onKeyDown={onKeyDown}
									onValueChange={(own) => change({ marked: OWN, own })}
									placeholder={t("placeholder")}
									rows={1}
									value={draft.own}
								/>
							</Field.Root>
						</div>
					</Stack>
				</Fieldset.Root>
				{error !== undefined && (
					<Notice.Root live={false} semantic="negative">
						<Notice.Icon />
						<Notice.Title id={errorId} role="alert">
							{error}
						</Notice.Title>
					</Notice.Root>
				)}
				<Stack align="end">
					<Stack align="center" direction="row" gap="small" wrap="wrap">
						<Button disabled={pending || !canAnswer} hierarchy="tertiary" onClick={() => void decline()} type="button">
							{t("decline")}
						</Button>
						<Button disabled={!canAnswer || tooLong || (compact && !valid)} pending={pending} type="submit">
							{t(pending ? "submitting" : "submit")}
						</Button>
					</Stack>
				</Stack>
			</Stack>
		</Form>
	);
}
