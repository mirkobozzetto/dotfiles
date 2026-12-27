# Account switch

An account button beside the message box's model picker, for Pi Roam 1.12. The model list then holds the models of the
account in use only.

![The account button and its list](docs/accounts-light.png)

- It lists the accounts Pi offers in the place. Picking one keeps the conversation, the model and the thinking level.
- An account without the model in use says so. Picking it opens the list of its models; nothing changes until you pick
  one, and closing the list leaves everything as it was.
- Only a person switches: nothing changes by itself when an account reaches its limit.
- With one account, in forms and where the choice can't change, the picker is Pi's own.

## How it works

`web.tsx` wraps the component Pi draws as its model picker (`ModelPicker`) while the page draws. Pi lets a plugin replace
it, but gives the replacement no way to draw the built-in one. Pi updates itself: a picker of another shape is left
alone (`wrap.ts`). `picker.tsx` hands the built-in picker one account's models. The button makes the same choice Pi's
own list makes: nothing else is stored or sent.

## Install

```sh
pi-roam plugin install ~/dotfiles/pi-roam/account-switch
```

## Test it

Nothing to install: the checks use the Node and the Pi Roam of the installed app.

```sh
test/run.sh e2e     # a throwaway Pi Roam with its page in a headless Chromium; screenshots go to docs/
test/run.sh check   # TypeScript and pi-roam plugin check
```
