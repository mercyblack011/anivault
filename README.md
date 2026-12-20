<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
    <img src="docs/logo-light.png" alt="AniVault" width="360">
  </picture>
</p>

<p align="center">An anime watchlist for Windows, Android and the web, with sync between them.</p>

![The library on Windows](docs/library.jpg)

AniVault keeps track of what you want to watch, what you are watching, what you have downloaded and what you have finished. A series is one card, and every season has its own status. The library is saved on the device first, so it opens without internet. An account is optional and keeps your devices the same.

## What it does

**Library**
- Four statuses, each with its own colour: Want to watch, Watching, Downloaded, Completed
- One card per series, with a strip that shows the status of every saved season
- Your own lists. New releases and Masterpiece are there from the start
- Filter by status, list or type, sort, and select several titles at once
- Undo after every change

**Seasons**
- Save a whole series once and choose a status for each season, or Not wanted
- Change one season later from the Details page
- Seasons, parts, films and specials in release order, with episode counts

**Details**
- Release date, episodes, length, studio, genres, story and the languages it is voiced in
- IMDb rating and AniList score
- Next episode and how many are out, for shows still airing
- Episode counter

**Up next and Trending**
- Up next holds the next season of each series. Drag to change the order or the priority: Must watch, Soon, Someday
- Trending shows the ten most active anime of the week, with how far each one moved

**Accounts**
- Sign up with an email and password to sync Windows, Android and the web
- Changes on two devices are merged title by title. The newest change wins

## Screenshots

| Details | Trending |
|---|---|
| ![Details panel](docs/details.jpg) | ![Trending this week](docs/trending.jpg) |

| Library | A status for each season | One save for a series |
|---|---|---|
| ![Library on a phone](docs/phone-library.jpg) | ![Season menu on a phone](docs/phone-seasons.jpg) | ![Save sheet on a phone](docs/phone-save.jpg) |

| Up next | My lists | Trending |
|---|---|---|
| ![Up next on a phone](docs/phone-upnext.jpg) | ![My lists on a phone](docs/phone-lists.jpg) | ![Trending on a phone](docs/phone-trending.jpg) |

Dark theme follows the system, or can be set in Settings.

![The library in the dark theme](docs/library-dark.jpg)

## Install

Get the files from the [Releases page](../../releases).

| Device | File | Note |
|---|---|---|
| Windows 10 or 11, 64-bit | `AniVault-Setup-1.4.1.exe` | The app is not code signed, so Windows may show a SmartScreen warning |
| Android | `AniVault-1.4.1.apk` | Allow installs from your browser or file manager when Android asks |
| Browser | [anivalut.free.nf](https://anivalut.free.nf) | Nothing to install |

A new version installs over the old one and keeps the library.

## How it is built

One web app in React and TypeScript, built with Vite. Electron wraps it for Windows and Capacitor for Android. The sync server is a single PHP file with MySQL.

| Folder | What is inside |
|---|---|
| `src/` | The app. `model.ts` holds the logic and has the tests, `store.ts` the saved state, `api.ts` the AniList and OMDb requests, `sync.ts` the account |
| `electron/` | The Windows window, file storage and the link to the server |
| `android/` | The Android project and its plugin for the server |
| `server/` | The sync server in PHP |
| `design/` | The UI kit as a PDF and its source. The rules are in [DESIGN.md](DESIGN.md) |
| `scripts/` | Make the website files, upload them, refresh the IMDb table |
| `docs/` | The pictures on this page |

### Run it

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Run in a browser while editing |
| `npm run desktop` | Build and open the Windows app |
| `npm run dist:windows` | Make the installer and the portable exe in `release/` |
| `npm run android:sync` | Build and copy into the `android/` project |
| `npm run site` | Make `release/site/`, the files for the website and server |
| `npm test` | Run the logic tests |
| `npm run update:imdb` | Refresh the AniList to IMDb id table |

### Build the APK

You need the Android SDK and Java 21 or newer.

1. Run `npm run android:sync`.
2. Raise `versionCode` in `android/app/build.gradle`.
3. Put your signing key in `android/keystore/`, with its details in `key.properties`.
4. Run `gradlew.bat assembleRelease` inside `android/`.

Keep a backup of the key. Without it, phones refuse updates.

### Host the website and server

1. Copy `server/api/config.example.php` to `server/api/config.php` and fill in the MySQL details.
2. Run `npm run site`.
3. Upload everything inside `release/site/` to the web root. The tables are made on the first request.

`python scripts/upload-site.py` does step 3 over encrypted FTP for an InfinityFree account. It reads the user name and password from `private/hosting-user.txt` and `private/hosting-password.txt`.

Free InfinityFree hosting only answers real browsers, so the apps send account requests through a hidden page of the site. To move to another host, change the address in `electron/main.cjs` and the Android plugin `SitePlugin.java`.

These are private and never in this repository: `server/api/config.php`, `private/` and `android/keystore/`.

## Where the library is saved

On Windows it is `%APPDATA%\AniVault\library.json`, with the previous version beside it as `library.json.bak`. Which titles belong to one series is worked out from AniList on each device and is not synced.

## Data

- [AniList](https://anilist.co): facts, pictures, scores, voice languages and weekly activity
- [OMDb](https://www.omdbapi.com): IMDb ratings, CC BY-NC 4.0
- [Fribb/anime-lists](https://github.com/Fribb/anime-lists): matching AniList and IMDb ids

Anime titles and artwork belong to their owners. AniVault does not stream or download anime.
