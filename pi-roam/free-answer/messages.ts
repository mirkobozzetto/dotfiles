// The texts people read, worded as Pi's own question card words them.

import { freeAnswerPlugin } from "./plugin.ts";

export const messages = freeAnswerPlugin.messages({
	en: {
		answers: "Your answer",
		own: "Your own answer",
		placeholder: "Or write your own answer…",
		submit: "Submit",
		submitting: "Submitting…",
		decline: "Decline",
		invalid: "Enter an answer of 1 to 4,000 characters or select one of the offered answers.",
		failed: "Couldn't send your answer. Check the request and try again.",
	},
	fr: {
		answers: "Votre réponse",
		own: "Votre propre réponse",
		placeholder: "Ou écrivez votre réponse…",
		submit: "Envoyer",
		submitting: "Envoi…",
		decline: "Refuser",
		invalid: "Saisissez une réponse de 1 à 4 000 caractères ou choisissez une des réponses proposées.",
		failed: "Impossible d’envoyer votre réponse. Vérifiez la demande et réessayez.",
	},
});
