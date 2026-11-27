<p align="center">
  <img src="shared/icon/teindesk.png" width="112" alt="BeckScreen icon">
</p>

<h1 align="center">BeckScreen</h1>

<p align="center">
  <b>Your Mac, PC, Linux box, Android phone and iPhone, working as one desk.</b><br>
  One mouse and keyboard for every computer. Screens, files, clipboard, notifications, calls and texts, shared.<br>
  By <a href="https://tecbeck.com">Tecbeck</a>.
</p>

## About

BeckScreen is a rebranded build of [TwinDesk](https://github.com/InukaAsith/TwinDesk) by Inuka Asith,
released under the GNU General Public License v3. BeckScreen is distributed under the same licence
(see [LICENSE](LICENSE)); the original copyright notices are kept in every source file.

Changes from TwinDesk:

- Name, app icons and colour scheme (Tecbeck green, teal and cyan).
- App IDs: `com.beckscreen.android`, `com.beckscreen.ios`, `com.beckscreen.windows`, `com.beckscreen.mac`, `com.beckscreen.linux`.
- Updates are turned off: the apps never contact GitHub to check for or download a new version.
- The iPhone signer never downloads the app from GitHub; give it an IPA file.

Platforms: Windows, macOS, Linux, Android, iOS / iPadOS.

## Your own relay

To connect a phone that is away from the computer's network, run the relay on a server both can reach:

```
node relay/beckscreen-relay.js --port 47100 --key "a-long-random-secret"
```

Then on the computer: **General › Your own relay**, enter the address and key. See [docs/relay.md](docs/relay.md).

To build the relay into the computer apps (so nobody has to type it), run this before building:

```
node branding/set-relay.js <host:port> <key>
```

It writes `shared/relay-builtin.js`, which is in `.gitignore`, so the key never goes to git. Phones need nothing: they learn the relay from the computer.

## Building

The build scripts are those of the original project: see `.github/workflows/` for each platform.
The original README is kept as [README.original.md](README.original.md).

## Regenerating the branding

- `branding/icon.svg`, `branding/icon-dark.svg`: the icon masters. `python branding/make-icons.py` rebuilds every icon.
- `branding/rename.js`: the script that renamed TwinDesk to BeckScreen.
