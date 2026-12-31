# SCORCH

An artillery game in the browser, after the original Scorched Earth 1.5: tanks on a landscape that is blown apart and piles up, wind, the whole arsenal of the original, money and a shop between the rounds. Play it at [scorch.mobile](https://scorch.mobile). It needs no installing and no account.

![A hotseat game on the big screen](docs/screenshots/hotseat-round.jpg)

## Three ways to play, and watching

- **Hotseat**: one big screen (a TV, a laptop, a projector) shows the field, and 2 to 10 players join with their phones by scanning its QR code or typing its six-character code on the front page. The phones are the controllers. The big screen can be cast to a TV with Chromecast or Google TV (see "Casting the big screen to a TV").
- **Online**: everyone plays on a device of their own, which shows both the field and the controls. A game is public (in the list of online games) or private (joined with its link or code). Its host can mute a player for everyone, and every player can mute another on their own device. In a public game a name or a speech bubble with a word of a short list (`shared/wordFilter.ts`) is refused.
- **Watching**: a TV, a projector or another device can watch a hotseat or online game without playing in it, also one that has already started: open the link of watching from the lobby of an online game, or join with the code and choose Watch the game. It shows the field as the big screen of a hotseat game does, with its own sound and full screen. A game can have ten watching at a time.
- **Single player**: against computer tanks, from Moron to Cyborg as in the original. It runs in the browser alone, with no connection to the server.
- **Tutorial**: seven short missions that teach how to aim, fire and correct a shot, shop, drive with fuel and use a shield, and end with a first battle against a computer tank: Learn to play on the front page. It runs in the browser alone, as single player does.

| Hotseat lobby                                                      | Hotseat phone                                                  | Online on a phone held sideways                                 |
| ------------------------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------- |
| ![The lobby of a hotseat game](docs/screenshots/hotseat-lobby.jpg) | ![A phone as a controller](docs/screenshots/hotseat-phone.jpg) | ![An online game on a phone](docs/screenshots/online-phone.jpg) |

| Online on a desktop                                                 | Single player                                                               |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![An online game on a desktop](docs/screenshots/online-desktop.jpg) | ![Single player against computer tanks](docs/screenshots/single-player.jpg) |

In every way of playing the turns go one at a time (classic), all at once with a reload time for each weapon (live), or so that everyone sets a shot and the shots go off together (synchronous). The settings of a game are those of the menus of the original, in the same groups: the economy, the physics, the land, the walls, the skies, teams and the rest. Talking Tanks, the lines the tanks say by themselves, are in single player only. A new game starts with the settings of the last one of its kind on the device, and a setup can be saved as a named preset and chosen again on any setup page. The graphics, the sounds, the music and the texts are SCORCH's own, and nothing is copied from the files of the original; only the small icons of the weapons follow those of the shop of the original, cell by cell, drawn again as sharp shapes. What is measured from the original and what is our own is written down in [docs/ORIGINAL.md](docs/ORIGINAL.md).

What is not in the game, on purpose: computer players in hotseat and online games (only single player has them), accounts, and saving a game. What is still to be done is in the [issues](https://github.com/jussikinnula/scorch/issues); those labelled `1.0.0` are what is left for the first release for everyone.

The settings of a device (the music, the effects and their flight sounds, the volume, the day or night look, the quality of the graphics, whether the trees of the field are drawn and the thumb stick of a phone held sideways) are on the Settings page of the front page and in the System menu of a game, which are the same settings. The quality of the graphics is Auto (the default, which steps down by itself on a slow device), Performance, Balanced or Ultra. **Extend to widescreen** fills the available width on wide displays by stretching the field horizontally, with all the terrain and tanks in view. It is off by default and has no effect on Cavern maps. Its shortcut is beside the fullscreen button during eligible rounds.

A game controller (an Xbox One or Series or a PlayStation 4 or 5 controller, or any the browser reads with its standard mapping) plays single player and online games as the keyboard does, and goes through the menus of every page, also on the big screen of a hotseat game: the right stick aims and sets the power and the D-pad does it a step at a time, the left stick moves the tank, RT fires, LT engages the shield, the bumpers change the weapon, A opens the inventory, X uses a battery, Y chooses the guidance, View tells the state of the game and Menu opens the System menu. In the menus the left stick and the D-pad go from one control to the next, A chooses, B goes back, the bumpers go through the tabs of the shop and the settings, and the right stick scrolls. The Settings page lists every button, named as on the controller that is connected.

Weapons on the front page is a reference of every weapon and accessory, grouped by what they do: what each does, its numbers from the game itself, and a short scene of the real game where a tank uses it. In the shop, the name of an item opens its entry over the shop.

## Running it

It needs Node 26 and npm 11 (the exact version is in `.node-version`, which fnm, Render and the workflows all read; `.nvmrc` has the same for nvm).

```
npm ci
npm run dev
```

This starts the backend and the Vite development server of the frontend: open [http://localhost:4100](http://localhost:4100). The backend is at [http://localhost:4101](http://localhost:4101) (its health check is `/health`). Single player works without the backend, from the frontend alone.

- `npm run dev` = starts the backend and the Vite development server (frontend) -> [http://localhost:4100](http://localhost:4100) (frontend) & [http://localhost:4101](http://localhost:4101) (backend)
- `npm run dev:client` = starts the Vite development server (frontend). It reads `.env`, if there is one (see `.env.example`)
- `npm run dev:server` = starts the development server (backend)
- `npm run start` = starts the backend
- `npm run start:app` = frontend production build + starts the backend so that it also serves the frontend -> [http://localhost:4101](http://localhost:4101)
- `npm run dev:site` = starts the development server of the site around the game -> [http://localhost:4102](http://localhost:4102) (after `npm ci --prefix site`)
- `npm run build` = build of the game alone (frontend, production build, into `dist`), as the application for Windows and Mac and `start:app` use it. Without `API_URL` a build connects to no backend, and only what runs in the browser alone works in it (single player, the tutorial)
- `npm run build:web` = build of what is published: the site, with the game at `/play/` in it, into `dist-web` (after `npm ci --prefix site`). `node site/check.mjs` then checks its links, titles and pictures, and `npm --prefix site exec -- astro preview --port 4102` serves it
- `npm run clean` = removes `dist` and `dist-web`
- `npm run typecheck` = type check (frontend and backend)
- `npm run lint` / `npm run lint:fix` = lint (ESLint)
- `npm run format` / `npm run format:fix` = check format (Prettier)
- `npm run test` / `npm run test:watch` = run tests (Vitest)
- `npm run check:version` = check that the version of each game that the branch changes, the web game and the one in Godot, is newer than in `origin/main` (see `AGENTS.md`)

`.env` is read by the frontend only (`dev:client`). The backend takes its variables (see "Frontend and backend") from the environment. `start:app` and the examples with a variable before `npm` are written for a POSIX shell: on Windows run them in Git Bash or WSL, or set the variable first in PowerShell (`$env:MAX_ONLINE_ROOMS_PER_ADDRESS = "10"`).

## Testing

A change is ready when these four pass. The pre-commit hook (`.husky/pre-commit`) runs them all. The CI (`.github/workflows/ci.yml`) runs the tests of the sections that the change concerns, and in a pull request to `main` it also checks that each game that changes has a newer version than in `main` (`npm run check:version`):

```
npm run lint
npm run format
npm run typecheck
npm test
```

The tests are next to the code they test (`*.test.ts`, `*.test.tsx`). The tests of the server and of the frontend run against the real backend, started for the test by `startBackend` (`test/backend.ts`), not against a mock. The simulation is deterministic, so a test of a shot gives the same result every time. How a change is made, tested and released is in [AGENTS.md](AGENTS.md).

To try a hotseat game with phones, see "Trying it with phones" below. The screenshots of this README are taken by `tools/screenshots/take.mjs`, which plays the game in a headless Chromium against `npm run dev` (how to run it is at its top); run it again when the look of the game has changed. How fast the field is drawn is measured with `tools/perf` (see its README).

## Documentation

| File                                                 | What                                                                                                      |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [docs/PLAN.md](docs/PLAN.md)                         | What the game is and how it is built: the ways to play, the rules, the architecture, and what was decided |
| [docs/ONLINE.md](docs/ONLINE.md)                     | How online play is built, and its protections                                                             |
| [docs/PROTOCOL.md](docs/PROTOCOL.md)                 | The messages between the frontend and the backend                                                         |
| [docs/ORIGINAL.md](docs/ORIGINAL.md)                 | What was measured from the original game, and what is SCORCH's own                                        |
| [CHANGELOG.md](CHANGELOG.md)                         | What changed in each version                                                                              |
| [AGENTS.md](AGENTS.md)                               | The rules of the code, the checks, versions and pull requests, for people and coding agents alike         |
| [tools/original/README.md](tools/original/README.md) | The scripts that measured the original game                                                               |

## Structure

| Folder         | What                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `client`       | The frontend: React, built with Vite into a static site. The field is drawn on a canvas                                                    |
| `server`       | The backend: Express and a WebSocket API (`ws`) at `/ws`, a health check at `/health`. It is authoritative, the rooms are in memory        |
| `site`         | The site around the game at scorch.mobile: static pages (Astro, Markdown), a package of its own                                            |
| `shared`       | What both use: the messages of the WebSocket API, the weapons, the accessories, the economy and the simulation (`shared/sim`)              |
| `test`         | Helpers of the tests, e.g. `startBackend`, which runs the real backend for a test                                                          |
| `docs`         | The plan, the protocol, the notes about the original game, the logo and the screenshots                                                    |
| `CHANGELOG.md` | What changed in each version of the web game, which shows it on the page "What's new" (`#/changelog`)                                      |
| `desktop`      | The application for Windows and Mac: the build of the frontend in Electron, a package of its own with its own dependencies                 |
| `godot`        | A trial of a native game in Godot, which has a version of its own, is run by hand and is not released ([godot/README.md](godot/README.md)) |
| `tools`        | Scripts that are not part of the game: measuring the original game, making the icon and the preview picture, the screenshots               |

The game is at [scorch.mobile/play](https://scorch.mobile/play/), a page of its own in the static site at [scorch.mobile](https://scorch.mobile/). Both are in GitHub Pages, which cannot serve the same page for every path. That is why the view is in the hash of the address (`client/routes.ts`): `#/hotseat` (setting up a hotseat game), `#/screen/<room>` (its big screen), `#/join/<token>` (where its QR code leads), `#/controller/<room>` (a phone), `#/online` (the list of online games), `#/online/new` (setting up an online game), `#/play/<room>` (an online game), `#/watch/<code>` (watching a game), `#/solo`, `#/tutorial`, `#/settings` (the settings of the device), `#/changelog`, `#/reference` and `#/reference/<item>` (the weapons and the accessories, and what each does) and `#/symbols` (the icons of the weapons, not linked from anywhere). The privacy policy is a page of the site, `/privacy/`, as the consent message of the ads needs an address of its own for it; `#/privacy` leads there.

The site around the game (`site`) is made with [Astro](https://astro.build), as static pages that a search engine can read, which does not follow the hash of an address. It is a package of its own with its own `package.json`: the game does not need it, and the application for Windows and Mac has only the game.

- **What it tells is Markdown**: a page is `site/src/content/pages/<path>.md` (`/how-to-play/`, `/weapons/`, `/play-with-friends/`, `/computer-tanks/`, `/history/`, `/whats-new/`, `/download/`, `/about/`, `/privacy/`, and the articles with `guide: true`, which the foot of every page links to: `/aiming-in-the-wind/`, `/what-to-buy/`, `/measuring-scorched-earth/`), with its title and its description for a search engine at the top, and the questions of the front page are in `site/src/content/faq`. Links between the pages are relative (`../weapons/`), so that they work in the previews too. When the game changes in something the pages tell, they change with it.
- **What comes from the game is read by the build**: the list of the weapons (the words and the numbers of the reference of the game, `client/arsenal`) and the releases of `CHANGELOG.md`, so that the site cannot tell something else than the game.
- **The screen beside the weapons** (`client/weaponScreen`) shows the item that is level with it in use: the left tank fires it at the right one, or fires Baby Missiles at the shield that the right one has up. It runs the game itself, not films of it: the scenes of the reference (`client/arsenal/demo.ts`), with those that the site shows otherwise in `client/weaponScreen/scenes.ts`, so it follows the game when that changes. What draws it is a part of its own of about 220 kB compressed, which is loaded only when the screen is seen. It has no sound: the build of the site puts `client/weaponScreen/silence.ts` in the place of the sounds. In a narrow window, each item has a button that opens the screen in its place in the text. One who wants less motion gets a still, and without scripts the page has only its text.
- **The front page** (`site/src/pages/index.astro`) starts the game, and its field for the code of a game leads to `/play/#/join/<code>`. A link to a view from before the game moved to `/play/`, such as the QR code of an old picture (`/#/join/…`), and the game installed on the home screen of a phone go straight on to the game.
- **The picture and the silent video at the top of it** are made in Blender from the tanks of the game: `site/src/assets/hero.md` tells how.
- `client/pages/siteText.test.ts` checks the text, with the tests of the game, and `site/check.mjs` checks the built site.

In development the game (port 4100) and the site (port 4102) are apart, so the links between them lead nowhere there: to try them together, use `build:web`.

The single player game (`#/solo`) needs no backend: it runs the rules of the backend (`server/rooms.ts`) in the browser, against computer players (`client/solo`). Its view has the settings of a game and some of its own: the kind of each computer opponent, with the names of the original from Moron to Cyborg, and Unknown (a menu sets all of them at once), Computers Buy (off: the computer players keep their money) and Fast Computers (on: the round goes faster once only computers are left in it, two or more), and in a game of teams the team of the human and of each computer player. During a round, Reassign Players of the System Menu (F1) turns the tank of the player over to a computer and back, and changes the kind of a computer tank. The Pause button (or the Pause key) stops the game until the player continues. With the setting Free Market, where the prices of the shop follow the demand, the computer players pay the prices of the day as everyone does. It tells the rules which of its players are computers (`isComputer`), so Talking Tanks can be set to Computers there. That is why `server/rooms.ts` and what it imports must not use anything that only Node has.

The tutorial (`#/tutorial`, `client/tutorial`) is single player too: each mission is a game of the same rules against a computer tank that never fires (in the last mission a Moron that does), on a field the mission sets up through the `scene` option of the rules. Its missions, how each is judged from what the page is told, and which missions this device has done (kept in the storage of the browser) are in `client/tutorial`.

## The icon and the preview picture

The icon of the tab is in `client/public`, which Vite copies to the build as it is, and the picture that a shared link shows is in `site/public`.

- The logo of the game is drawn in the page as SVG (`client/components/LogoArt.tsx`), from the letters of Black Ops One as paths (`client/components/logoOutline.ts`). The site has two more, of the same letters: a flat one in two colours for the bar and the foot of its pages (`site/src/components/Logo.astro`), and one of steel traced in Blender over the picture at its top (`tools/hero/logo.py`).
- `client/public/favicon.svg` is the icon of the tab: the "S" of the logo made simple, with no filters, so that it reads at 16 pixels. `favicon.png` (32x32) is made of it.
- `apple-touch-icon.png` (180x180), `icon-192.png` and `icon-512.png` are the "S" of the logo itself. `site/public/preview.jpg` (1200x630) is the logo over the picture at the top of the site (`site/src/assets/hero.md`).
- After a change to the logo or the favicon, make the pictures again with `tools/pictures/make.tsx` (how to run it is at its top: it takes screenshots in a headless Chromium, because only a browser draws the filters of the logo) and commit them. The same script draws the logo as pictures of its own on a transparent background into `docs/logo`, for a white page and for a dark one: use these where the game is told of outside it (an ad network, a store page).

The picture and the address of a shared link (`og:image`, `og:url`) are always those of production, also in the preview of a pull request, and every link to the game shows the same: the view is in the hash of the address, which a server never sees.

## Trying it with phones

A hotseat game needs a screen and phones that reach the same frontend and backend. Before a release the game is tried on real phones, at least Safari on an iPhone and Chrome on an Android phone, both held upright and sideways, against a big screen: a hotseat game, an online game and single player.

- With `npm run dev`, open the frontend on the computer by its address in the local network, e.g. `http://192.168.1.20:4100`, not `localhost`: the QR code has the address the page was opened with. In development the frontend uses the backend on the same machine (port 4101), so the phones find it too.
- In the player testing mode (`PLAYER_TESTING_MODE`, on by default in development) there is a button "Open a test phone" under the QR code. It opens the address of the QR code in a bare window the size of a phone. Each such window is a player of its own, so a game with many players can be tried in one browser, together with real phones.
- Some features work only on an HTTPS page (or `localhost`): sharing the link of an online game (over plain HTTP its Copy falls back to the old copy of the browser, or selects the link to be copied by hand), casting, and keeping the screen of a phone awake during a game (over plain HTTP it dims and locks as usual). For those, use a tunnel such as ngrok, or a preview of a pull request. A phone vibrates on its turn on any page, where the browser can (not on an iPhone).
- The development server allows one online room for an address at a time, and every device in a local network comes from the same address there. For trying several online games at once, start it with a higher limit, e.g. `MAX_ONLINE_ROOMS_PER_ADDRESS=10 npm run dev`.
- The previews of pull requests use the production backend. A change in the protocol works in a preview only after the backend has been deployed from `main`.

## Casting the big screen to a TV

The big screen of a hotseat game can be shown on a TV with Chromecast or Google TV.

- Open the game in Chrome on a computer that is in the same network as the TV, and press Cast (in the lobby, in the shop or on the bar of a round). Chrome asks which device to cast to.
- The TV shows the game, and the computer becomes its remote control: start the game, remove players, the System Menu, the sound and New game are there, and Stop casting and the volume of the TV are in the bar at the top. The TV plays louder than a computer (TV); the volume can be turned down there to Desktop or Quiet, or up to Loud. The players join with their phones as before, by the QR code on the TV or on the computer.
- It works only from Chrome on a computer, and from an HTTPS page or `localhost`. Chrome on Android cannot cast a page and has no Cast button, and iPhones cannot cast a page at all.
- Chrome sends the page to the TV as a video, so a flight is not quite as smooth there as on the computer. Keep the computer on and the tab open while the game is cast; a reload of the tab finds the cast again.

## The application for Windows and Mac

The game is also an application of its own, with an installer for Windows and a disk image for Mac, for those who would rather not play in a browser ([scorch.mobile/download](https://scorch.mobile/download/)). It is the build of the frontend in a window of Electron (`desktop`), and plays with the same backend. The newest files are always at the same addresses:

- Windows: https://github.com/jussikinnula/scorch/releases/latest/download/SCORCH-Setup.exe
- Mac with Apple silicon: https://github.com/jussikinnula/scorch/releases/latest/download/SCORCH-Apple-silicon.dmg
- Mac with an Intel processor: https://github.com/jussikinnula/scorch/releases/latest/download/SCORCH-Intel.dmg

How it differs from the website:

- Its page is at `scorch://app/`, which the backend allows (`ALLOWED_ORIGINS`). The QR codes and the links of games have the address of the site, and every link out of the game opens in the browser (`client/desktop.ts`, `client/routes.ts`).
- How to play, History and Privacy are views of the application itself, over the front page as What's new is (`client/views/TextPage.tsx`). Their text is read from the Markdown of the site (`site/src/content/pages`, `client/pages/inApp.ts`), so it is written once.
- Music starts on in a fresh installation. Settings holds the sound controls and remembers the choices on this device. On the pages outside a game, Full screen is in the bottom right corner.
- The menu of the front page ends with Exit game, which closes the application.
- Esc opens Settings over the current view, including during a round. A second Esc returns to the same view. An open list or dialog takes Esc first. The Full screen button switches back to a window. The back button of a mouse does nothing during a game (`client/hooks/useStayInGame.ts`).
- It has no ads, counts nothing and reports no errors, as its build is given none of their variables, and it cannot cast.
- It looks for a new version in GitHub Releases when it starts and every hour (`desktop/updates.mjs`), downloads it, and installs it when the player restarts or closes the game. When the server has a newer protocol, the page says that an update is needed and looks for it every minute.

To try it, build the frontend and start it. An application that is not packaged does not look for updates.

```
API_URL=https://api.scorch.mobile npm run build
npm --prefix desktop ci
npm --prefix desktop start
```

With the frontend built in the same way, `npm --prefix desktop run package -- --win` (or `-- --mac`, on a Mac) makes the packages into `desktop/out`, not signed. This is how a change to `desktop/` is tried before it is merged.

`.github/workflows/release-desktop.yml` makes a release from every merge to `main` that raises the version of the web game (`package.json`). When several merges wait for their turn, only the newest is released. A pull request does not make packages. To try a change to the workflow itself, or to the Mac application without a Mac, start the workflow by hand for the branch (`gh workflow run release-desktop.yml --ref <branch>`): the packages are in the artifacts of the run, not signed. The Mac application is signed and notarized with these secrets of the repository, and nothing is released without them:

- `MAC_CERTIFICATE`: a Developer ID Application certificate with its key, exported from Keychain Access as a `.p12` file, in base64 (`base64 -i certificate.p12 | pbcopy`)
- `MAC_CERTIFICATE_PASSWORD`: the password that was given to the file
- `APPLE_API_KEY`: a team key of the App Store Connect API (Users and Access -> Integrations, with the Developer role), the text of its `.p8` file
- `APPLE_API_KEY_ID` and `APPLE_API_ISSUER`: the id of the key and the issuer id, from the same page

The Windows package is made on a computer of our own, a self-hosted runner of GitHub Actions with the labels `self-hosted`, `Windows` and `X64`. While it is off, set the variable `WINDOWS_RUNNER` of the repository to `["windows-latest"]` to use a computer of GitHub; otherwise the release waits for it. Only a workflow that is started by hand or from `main` may use the runner, never one of a pull request, as the repository is public.

The Windows application is signed with a certificate of Certum, whose key is in their cloud (SimplySign), and nothing is released without these secrets:

- `CERTUM_EMAIL`: the e-mail address of the SimplySign account
- `CERTUM_OTP`: what the QR code of the SimplySign account says (`otpauth://...`). The codes of the signing are made from it, so **who has it can sign as us**: it is kept in a password manager and nowhere else. If it leaks, make a new QR code in the service of Certum

It is signed by [ssign](https://github.com/Le-Syl21/ssign), a tool made by others, which the workflow builds from a commit that was read through. The name of the publisher is in `desktop/sign.mjs`. An installed application refuses an update of another publisher, so a new name has to be there in a release before the first one that is signed with it.

To try the signing on a Windows computer of your own, sign in with a code of the SimplySign application of the phone, and make the package within 20 minutes (in PowerShell, with the frontend built):

```
$env:SSIGN = "C:\path\to\ssign.exe"
$env:CERTUM_EMAIL = "the address of the account"
& $env:SSIGN --list-certs --token 123456
npm --prefix desktop run package -- --win
node desktop/check-signature.mjs desktop/out/SCORCH-Setup.exe desktop/out/win-unpacked/SCORCH.exe
```

Windows can still warn of a new version until enough players have installed it.

The native game in Godot is signed with the same secrets, by `.github/workflows/godot-packages.yml`, and is not released (see "Packages" in [godot/README.md](godot/README.md)).

## Frontend and backend

The frontend and the backend are deployed separately: the frontend is a static site in GitHub Pages ([scorch.mobile](https://scorch.mobile)) and the backend is a web service in [Render.com](https://render.com). The frontend keeps a connection to the WebSocket API open, and the light in the top right corner tells whether there is one.

| Variable              | Used by  | Meaning                                                                                                                                                                                                                                                                                                                   |
| --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_URL`             | frontend | The address of the backend, `https://api.scorch.mobile` in production. It is given when the frontend is built. Without it the frontend uses, in development, port 4101 of the machine the page came from.                                                                                                                 |
| `PLAYER_TESTING_MODE` | frontend | `true` puts the button "Open a test phone" under the QR code of a hotseat game, `false` leaves it out. It is given when the frontend is built. Without it the button is there in development and not in a build.                                                                                                          |
| `BASE_HREF`           | frontend | The path the site is served at, `/` by default. `build:web` sets it from `SITE_BASE`.                                                                                                                                                                                                                                     |
| `SITE_BASE`           | site     | The path that `build:web` makes the site for, `/` by default, with the game at `play/` under it. The previews of pull requests set it.                                                                                                                                                                                    |
| `COMMIT_SHA`          | frontend | The hash of the commit of the build, shown beside the light of the connection, after the version of the game. It is given in the previews of pull requests.                                                                                                                                                               |
| `ADSENSE_CLIENT`      | frontend | The publisher id of AdSense, `ca-pub-…`. With it a production build at the root of the site shows ads (see "Ads"); without it, and always in development and in the previews of pull requests, there are none.                                                                                                            |
| `ADSENSE_SLOT`        | frontend | The id of the ad unit of the banners. Without it there are no banners.                                                                                                                                                                                                                                                    |
| `ADS_INTERSTITIALS`   | frontend | `true` switches on the full-screen ads after the shop (H5 Games Ads of AdSense, which need an approval of their own).                                                                                                                                                                                                     |
| `UMAMI_WEBSITE_ID`    | frontend | The website id of [Umami Cloud](https://cloud.umami.is) that the game is counted in (`client/analytics.ts`). Only a production build at the root of the site counts: not development, and not the previews of pull requests. Without it nothing is counted.                                                               |
| `SENTRY_DSN`          | frontend | The DSN of the Sentry project `scorch-frontend` that the errors of the page are reported to (`client/errorReports.ts`). Only a production build at the root of the site reports.                                                                                                                                          |
| `SENTRY_AUTH_TOKEN`   | frontend | A token of Sentry that uploads the source maps of a production build, so that the reports point to the source. The maps are not published with the site.                                                                                                                                                                  |
| `SENTRY_DSN`          | backend  | The DSN of the Sentry project `scorch-server` that the errors and the metrics of the server are reported to (`server/errorReports.ts`, `server/metricReports.ts`). Without it nothing is reported.                                                                                                                        |
| `PORT`                | backend  | The port of the server, `4101` by default. Render.com sets it.                                                                                                                                                                                                                                                            |
| `ALLOWED_ORIGINS`     | backend  | The addresses that are allowed to use the API, separated with commas. Everything is allowed if it is not set.                                                                                                                                                                                                             |
| `SERVE_FRONTEND`      | backend  | `true` makes the backend also serve the built frontend from `dist`.                                                                                                                                                                                                                                                       |
| `TRUST_PROXY`         | backend  | `true` takes the address of a client from the `CF-Connecting-IP` header of a proxy, or without it from `X-Forwarded-For`, as Render.com is (`render.yaml` sets it). The limits per address go by it.                                                                                                                      |
| `MAX_ROOMS` …         | backend  | The limits of the server, with their defaults: `MAX_ROOMS` (200), `MAX_ONLINE_ROOMS` (50), `MAX_ROOMS_PER_ADDRESS` (5), `MAX_ONLINE_ROOMS_PER_ADDRESS` (1), `MAX_CONNECTIONS_PER_ADDRESS` (60), `MAX_NEW_CONNECTIONS_PER_ADDRESS` (120, in a minute), `MAX_CONNECTIONS` (2000) and `ONLINE_LOBBY_TIME` (300, in seconds). |
| `SENTRY_ENVIRONMENT`  | backend  | The environment the errors of the server are reported under in Sentry, `production` by default.                                                                                                                                                                                                                           |
| `ROBOTS_ALLOW_ALL`    | backend  | `true` lets search engines read the API (`/robots.txt`). Without it they are told to keep out.                                                                                                                                                                                                                            |

### The metrics of the backend

When `SENTRY_DSN` of the backend is set, it sends its numbers to Sentry once a minute, where they are under Metrics of the project `scorch-server`. They are only numbers: no addresses, names or codes of rooms.

| Metric                                              | What it tells                                                                                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `connections`, `players`, `spectators`              | How many are connected now, and how many of them play or watch. The rest are screens and pages that are in no game.                                       |
| `rooms.all`, `rooms`                                | All the rooms, and those that somebody is connected to, by `mode` and `phase`.                                                                            |
| `node.runtime.event_loop.delay.p50`, `.p99`, `.max` | How late the server is with everything it does, in seconds: the lag of the server.                                                                        |
| `tick.p50`, `.p99`, `.max`, `tick.slow`             | How long moving the shots of all the rooms took, in milliseconds, and how many times it took longer than the 50 ms there is for it. Only while shots fly. |
| `ping.p50`, `.p99`, `.max`                          | How long the clients took to answer a ping, in milliseconds: the network and the server together.                                                         |
| `node.runtime.mem.rss`, `.heap_used` …              | The memory. The plan of Render has a limit for `rss`.                                                                                                     |
| `node.runtime.cpu.utilization`                      | How much of one processor is used, 1 being all of it.                                                                                                     |
| `messages.sent`, `messages.received`, `bytes.…`     | The traffic in the minute.                                                                                                                                |
| `buffered.max`                                      | The most that waited in the memory for one slow connection.                                                                                               |
| `refused`, `disconnected`, `errors`                 | Connections refused, clients disconnected by the server and errors sent in the minute, by `reason`.                                                       |
| `server.started`                                    | A start of the server. One that no deploy explains is a crash.                                                                                            |

Before a deploy, `/health` of the backend ([api.scorch.mobile/health](https://api.scorch.mobile/health)) tells at once whether it would be in anyone's way: `{ "status": "ok", "clients": 5, "players": 2, "games": 1 }`. `clients` are all the connections, also the pages that are only open on the main menu, `players` those who are in a game or its lobby, and `games` the games that are being played. A deploy ends the games, so it is best made when `players` is 0. Single player does not use the backend.

The alerts are made by hand in Sentry. A start, until the load test of #579 tells better limits: `node.runtime.event_loop.delay.p99` over 0.05 for five minutes, `node.runtime.mem.rss` over 70 % of the memory of the plan for five minutes, and `server.started` more than twice in an hour.

### Deploys

Which sections a change concerns is told by `tools/sections.mjs`, and the workflows do only what those need:

| A change of                                | CI: besides lint, format and typecheck               | scorch.mobile and the previews | The backend | The application |
| ------------------------------------------ | ---------------------------------------------------- | ------------------------------ | ----------- | --------------- |
| `client`                                   | The web game, the site                               | Yes                            | –           | Yes             |
| `desktop`                                  | The web game                                         | –                              | –           | Yes             |
| `server/rooms.ts`, `shared`                | Everything                                           | Yes                            | Yes         | Yes             |
| The rest of `server`                       | The backend                                          | –                              | Yes         | –               |
| `godot`                                    | The game in Godot                                    | –                              | –           | –               |
| `site`, `docs/screenshots`, `CHANGELOG.md` | The site, and the web game for what it shows of them | Yes                            | –           | –               |
| Other docs                                 | –                                                    | –                              | –           | –               |

The application is released when the version of the web game is new, which a change of it has to raise.

- `.github/workflows/ci.yml` runs lint, format and typecheck for every pull request, the tests of the sections that it changes, and for a pull request to `main` `check:version`. The job `check` is always run and tells of them all, so it is the one to choose if `main` is to require a check.
- `.github/workflows/deploy-frontend.yml` builds the site and the web game of production from `main` and publishes them by GitHub Pages of this repository straight from the build (the environment `github-pages`), when either has changed since the commit that is live there. Starting the workflow by hand always publishes.
- `.github/workflows/deploy-preview.yml` builds the preview of each pull request that changes the site or the web game and pushes it to `pr-N/` of the repository `jussikinnula/scorch-previews`, whose own Pages publishes it at `https://previews.scorch.mobile/pr-N/`; it is removed when the pull request closes. A preview always has the test phones (`PLAYER_TESTING_MODE`). The workflow tells GitHub of each preview (the environment `preview`) and writes its link in a comment of the pull request.
- `.github/workflows/deploy-api.yml` deploys the backend to Render.com from `main`, when what the server runs has changed since the commit that is live there (`server` and `shared` without their tests, the dependencies, `tsconfig.server.json`, `.node-version` or `render.yaml`; see `tools/server-changed.mjs`). The version in `package.json` alone is not a change: it is that of the web game, and a deploy ends the games in progress. Starting the workflow by hand always deploys. It runs the type check and the tests first, waits until Render.com tells that the deploy is live, and then checks that `/health` of `API_URL` answers.

To set them up:

1. In Render.com, create a new Blueprint from this repository (`render.yaml`). It creates the web service `scorch-api`, with automatic deploys off.
2. In the settings of the GitHub repository (Secrets and variables -> Actions), add
   - the secret `RENDER_API_KEY`: an API key from the account settings of Render.com
   - the variable `RENDER_SERVICE_ID`: the id of the service (`srv-...`)
   - the variable `API_URL`: the address of the service, which the builds of the frontend are given and the deploy of the backend checks, `https://api.scorch.mobile` (a custom domain of the service in Render.com; at first the address Render gives it, `https://<name>.onrender.com`)
   - the variable `PLAYER_TESTING_MODE`: `true` to have the test phones in production
   - the secret `PREVIEW_PUBLISH_TOKEN`: a token that may push to `jussikinnula/scorch-previews` (contents: read and write)
   - the variable `UMAMI_WEBSITE_ID`: the website id of the site in Umami Cloud, to count how the game is played
   - the variables `ADSENSE_CLIENT`, `ADSENSE_SLOT` and `ADS_INTERSTITIALS` for the ads (see "Ads")
   - the variable `SENTRY_DSN` (the DSN of `scorch-frontend`) and the secret `SENTRY_AUTH_TOKEN`, for the reports of errors
     In Render.com, set `SENTRY_DSN` of the service to the DSN of `scorch-server`.
3. In the settings of the GitHub repository (Pages), choose GitHub Actions as the source, and `scorch.mobile` as the custom domain.
4. In `jussikinnula/scorch-previews`, publish Pages from the branch `main` with the custom domain `previews.scorch.mobile`. The root of its `main` has `CNAME`, `.nojekyll`, an `index.html` and a `robots.txt` that keeps the previews out of search engines.
5. Run the Deploy frontend workflow from the Actions tab (or push to `main`).

The frontend is deployed with the domain `scorch.mobile`, and the previews with `previews.scorch.mobile`. Both addresses are in `ALLOWED_ORIGINS` in `render.yaml`, with that of the application (`scorch://app`) and the name that the native game being made in Godot gives (`scorch://game`).

### Ads

The ads of AdSense pay for the backend, which is on the paid Starter plan of Render so that it never sleeps. They are only in the pauses of the game:

- a banner under the text of each page of text of the site (`/how-to-play/` and the others), never inside the text, and none on its front page or in the privacy policy;
- a banner on the front page of the game, on the pages where single player and online games are chosen, on the list of the missions of the tutorial, in the lobby of an online game and on the big screen of a hotseat game in its lobby and in the shop;
- a full-screen ad (H5 Games Ads) when a player with a device of their own, online or in single player, is done in the shop, at most after every third shop, and only before the player is told to be ready, so that it takes none of the time of the shop;
- never on a hotseat phone, never during a round and never over the field.

The ads are in a production build at the root of the site only: never in development or in the previews of pull requests (`client/ads/config.ts`). `site/public/ads.txt` and the `google-adsense-account` line of the pages tell AdSense whose the site is, and are in every build. The script of AdSense also brings the consent message of Google to those in the EU, the UK and Switzerland, as it is set up in the account (Privacy & messaging); "Privacy choices" on the front page opens it again. Everything the game does with ads goes through `client/ads/ads.ts` and the `AdBanner` component, and the pages of text get theirs from `site/src/components/Ad.astro`, so a later version without ads for those who pay (#176) has two places to switch them off.

To set them up:

1. In AdSense, add the site `scorch.mobile`, and once it is approved create a display ad unit for the banners and a European regulations message under Privacy & messaging.
2. Add the variables `ADSENSE_CLIENT` and `ADSENSE_SLOT` in GitHub. Only `deploy-frontend.yml`, the build of production, is given them.
3. When H5 Games Ads has been approved for the account, add `ADS_INTERSTITIALS` = `true`.
