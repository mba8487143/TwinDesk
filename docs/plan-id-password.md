# Plan: connect by ID and password (like AnyDesk)

Status: plan, not built.

## Goal

On a computer, BeckScreen shows a fixed **ID** (e.g. `482 913 557 204`) and an **unattended-access
password** that the owner sets. On a phone, **Connect by ID** takes the ID and the password and
connects over the internet, through the built-in relay, with no Wi-Fi pairing first. After the first
time it's an ordinary paired device and reconnects by itself, as now.

## How it works today (what we build on)

- **Pairing** (`windows/hostpair.js`, `linux/hostpair.js`, `mac/…`, `*/mesh/hostpair.js`, Android
  `Link.kt`, iOS `Link.swift`): `pair.start` with a commitment, then `pair.nonce` and `pair.reveal`.
  Both sides show a 6-digit code computed from the computer's certificate fingerprint and both nonces
  (`P.sasCode`). People compare it and press Allow. The result is a token, and from then on every
  session is TLS pinned to that certificate. The QR and USB paths skip the code because the phone
  already knows a secret.
- **Relay** (`relay/beckscreen-relay.js`, `shared/relay.js`): the computer registers under
  `id = sha256("beckscreen-relay:" + certFingerprint)[0:32]`. The phone can only use the relay after
  pairing, because it learns the relay address and the id from the computer's `welcome`.

## Design

### 1. The ID is derived from the certificate

`ID = first 40 bits of sha256("beckscreen-id:" + certFingerprint)`, shown as 12 digits
(`482 913 557 204`). Because of this:

- The ID is fixed: it stays as long as the computer's certificate stays, the way AnyDesk's ID does.
- The ID also checks the certificate. After TLS, the phone computes the ID from the certificate it
  received and stops if it doesn't match what was typed. The relay or anyone in the middle would have
  to make a certificate whose hash matches 40 bits (about 2^40 attempts) before even trying a
  password.
- There's no ID server. The relay only keeps a map from ID to the connected computer, in memory.

### 2. The relay finds a computer by ID

- Computer to relay: `TDR1 host <id> <key> <shortId>`. Old relays ignore the extra field.
- Phone to relay: `TDR1 joinid <shortId> <key>`, which works like `join` once looked up.
- If a second certificate claims the same short ID, the first one keeps it and the second gets
  `taken`. The chance of that is about 1 in a million with 1,000 computers.
- The relay on the VPS has to be updated. It stays compatible with old apps.

### 3. Password pairing (a new pairing method next to the code, QR and USB ones)

1. The phone sends `pair.start {method: 'pw', ...}` through the relay.
2. The computer replies `pair.nonce {nonce: nm, salt}`. The salt belongs to that computer's password.
3. The phone checks that the certificate matches the ID (step 1 above).
4. The phone sends `pair.proof {nonce: nw, mac}` with
   `mac = HMAC-SHA256(scrypt(password, salt), "beckscreen-pw" | fp | nm | nw | phoneId)`.
5. The computer checks it in constant time and sends `pair.ok {token}`, the same as today.
6. Wrong password: the existing lockout (`shared/pairfail.js`) applies per ID, not per IP address,
   because every attempt arrives through the relay. That means 5 wrong attempts and then a wait that
   gets longer each time.

The password is never sent and never stored: the computer keeps `scrypt(password, salt)` in settings.
Owner options on the computer:

- **Mode:** *Off* (the default; ID connections are refused), *Ask* (a password is needed and someone
  on the computer must also click Allow), *Unattended* (the password alone is enough).
- **What an ID connection may do:** the same per-device switches as today (screen, control, files…).
  For a new device they start off, unless the owner turns on "allow control for ID connections".
- A list of devices paired by ID, each of which can be removed. Changing the password removes them all.

### 4. The phone needs to know the relay before pairing

- The built-in relay (`shared/relay-builtin.js`) also goes into the phone builds:
  - Android: from Gradle, `BuildConfig.RELAY_ADDR` and `RELAY_KEY`, read from the same file or from
    environment variables.
  - iOS: a value in Info.plist set at build time.
- The phone's settings can change it.

## Work, by part

| # | Part | Files | Size |
|---|---|---|---|
| 1 | Relay: ID map, `joinid`, `taken`, tests | `relay/beckscreen-relay.js`, `shared/test/relay.js` | S |
| 2 | Shared code: ID from fingerprint, password hash and check, HMAC test vectors | new `shared/remoteid.js`, `shared/protocol.js` | S |
| 3 | Computer: password pairing in hostpair (6 copies: win/mac/linux × normal/mesh), lockout per ID, registering the ID at the relay | `*/hostpair.js`, `shared/relay.js`, `shared/pairfail.js` | M |
| 4 | Computer UI: "Remote access" card (ID with a copy button, password, mode, ID devices) | new `shared/ui-remoteid.js`, `*/ui-general.js`, `shared/lang/*` | M |
| 5 | Android: built-in relay, Connect by ID screen, `joinid`, ID↔certificate check, password pairing | `build.gradle.kts`, `Relay.kt`, `Link.kt`, `Core.kt`, a new screen, `i18n/*` | L |
| 6 | iOS: the same as Android (built and tested on a Mac) | `Relay.swift`, `Link.swift`, the UI | L |
| 7 | Tests: relay, pairing (Node), Kotlin/Swift HMAC test vectors; end to end Windows ↔ Android over the VPS | `shared/test/*` | M |
| 8 | Deploy: update the relay on the VPS, new Windows and Android builds | | S |

Order: 1, 2, 3 and 7 (computer side), then 4, then 5, then 8. iOS (6) last, on a Mac.
Computer-to-computer connection by ID can come later with the same pieces.

## Risks and limits

- **40-bit ID.** A strong attacker in the middle could make a matching certificate with roughly
  2^40 hashes plus TLS key generation, which is expensive but not impossible. The password stops them
  anyway, but if they hold a matching certificate they could try guessing the password offline from
  one captured proof. A longer ID (16 digits, 53 bits) makes that much harder. A PAKE (SPAKE2) would
  remove the offline guessing altogether, but it needs elliptic-curve libraries on Kotlin, Swift and
  Node; it can come later.
- **Weak passwords.** Require at least 10 characters, or offer a generated one.
- **Everyone uses the relay key that is built into the app.** Anyone who has the app can reach the
  relay, but every connection is still TLS end to end, plus the password.
- **Lock screen / login screen.** ID connections work only while BeckScreen is running in the signed-in
  user's session. Reaching the lock or login screen needs the Full KVM service (a separate task).
- **6 copies of hostpair.** Every change has to go into all six. A small shared module keeps the copies
  in sync.
