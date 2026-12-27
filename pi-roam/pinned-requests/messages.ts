// The pinned line's texts.

import { pinnedRequestsPlugin } from "./plugin.ts";

export const messages = pinnedRequestsPlugin.messages({
	en: {
		region: "Waiting for your answer",
		toCard: "Show in the conversation",
		answer: "Answer",
		review: "Review…",
		expand: "Show the request",
		collapse: "Fold the request",
		position: (at: number, of: number) => `${at} of ${of}`,
		next: "Next request",
	},
	fr: {
		region: "En attente de votre réponse",
		toCard: "Voir dans la discussion",
		answer: "Répondre",
		review: "Examiner…",
		expand: "Déplier la demande",
		collapse: "Replier la demande",
		position: (at: number, of: number) => `${at} sur ${of}`,
		next: "Demande suivante",
	},
});
