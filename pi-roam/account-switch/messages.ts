// The account button's texts.

import { accountSwitchPlugin } from "./plugin.ts";

export const messages = accountSwitchPlugin.messages({
	en: {
		account: "Account",
		choose: "Choose an account",
		lacks: (model: string) => `Doesn't have ${model}: pick another model`,
	},
	fr: {
		account: "Compte",
		choose: "Choisir un compte",
		lacks: (model: string) => `N'a pas ${model} : choisir un autre modèle`,
	},
});
