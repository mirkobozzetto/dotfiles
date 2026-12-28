# Pi Roam, the personal part

The plugins, keys, commands and scripts live in [pi-roam-setup](https://github.com/mirkobozzetto/pi-roam-setup), cloned in
`~/code/pi-roam-setup`. Pi loads them from there. Only what is mine stays here:

- `mcp/mcp.json`: this Mac's MCP servers, linked from `~/.config/pi/mcp.json`
- `sync-skills.json`: what `sync-skills.py` reads here, linked from `~/.config/pi/sync-skills.json`
- `skills-off.txt`: the skills left out of Pi
- `pi-note.md`: the instructions for Pi alone
- `garde-fous/`: the plugin that reads each command before it runs, installed from this folder
- `garde-fous.json`: its rules for every project, linked from `~/.config/pi/garde-fous.json`
- `mailbox/`: the plugin that hands a session the text a program of this Mac leaves for it, installed from this folder
- `skills/garde-fous/`: how an agent sees, adds and retires a rule
