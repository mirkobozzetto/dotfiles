// The plugin's texts people read: the row's name, a nameless session's tab, the commands' titles.

import { sessionTabsPlugin } from "./plugin.ts";

export const messages = sessionTabsPlugin.messages({
	en: {
		tabs: "Sessions of this project",
		unnamed: "New session",
		asks: "Waiting for your answer",
		next: "Next session",
		previous: "Previous session",
		nextProject: "Next project",
		previousProject: "Previous project",
		goTo: "Go to session by number",
		close: "Close tab",
		reopen: "Reopen closed tab",
		stillWorks: (name: string) => `“${name}” is still working`,
		closeAnyway: "Close it and stop its work",
	},
	fr: {
		tabs: "Sessions de ce projet",
		unnamed: "Nouvelle session",
		asks: "Attend votre réponse",
		next: "Session suivante",
		previous: "Session précédente",
		nextProject: "Projet suivant",
		previousProject: "Projet précédent",
		goTo: "Aller à la session par son numéro",
		close: "Fermer l'onglet",
		reopen: "Rouvrir l'onglet fermé",
		stillWorks: (name: string) => `« ${name} » travaille encore`,
		closeAnyway: "Fermer et arrêter son travail",
	},
});
