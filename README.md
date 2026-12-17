# Vocabularytree

**Word Expansion** is a local-first English vocabulary studio. Explore word families as a knowledge graph, browse definitions offline, save personal vocabulary, and review it with flashcards and quizzes.

The app runs in your browser. Your personal vocabulary, bookmarks, learning progress, search history, and graph layouts are stored in that browser's IndexedDB; they are not uploaded to this repository or an application server. Use **Settings → Backup Now** to download a backup, and keep that file somewhere safe.

## Features

- Interactive word-family graph with Graph, Tree, and List views
- Offline dictionary lookup from bundled A–Z data shards
- CEFR folders, word-family browsing, and a searchable personal vocabulary
- Bookmarks, search history, SM-2 flashcards, and vocabulary quizzes
- JSON backup and restore with schema, checksum, and record-count validation
- Progressive Web App support, including offline caching after the app has loaded
- Responsive layout for mobile, tablet, and desktop

## Run locally

Requirements: Node.js 22 or later and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To verify the project:

```sh
npm run typecheck
npm test
npm run build
```

To preview the production build locally, run `npm run preview`.

## Deploy to GitHub Pages

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs type checking and tests, builds the app with the repository-specific base path, then deploys `dist/` to GitHub Pages on pushes to `main`.

In the repository's **Settings → Pages**, select **GitHub Actions** as the build and deployment source. After the workflow succeeds, the site is available at:

<https://muaxzinn.github.io/vocabularytree/>

To build locally for this repository:

```sh
VITE_BASE_PATH=/vocabularytree/ npm run build
```

The configured base path is also used for the PWA manifest and bundled dictionary data.

## Dictionary data and permissions

The bundled dictionary includes the Wordset-derived offline dictionary and the Oxford 3000/5000 vocabulary pack. The repository owner has obtained permission for the Oxford-derived material included here. Sources, required notices, and the Wordset/WordNet license information are documented in [`DATA-SOURCES.md`](DATA-SOURCES.md).

## Data and privacy

App data is kept in the current browser profile on the current device. It is not automatically synchronized between browsers or devices. Clearing browser site data can erase it; download and retain backups regularly. If online lookup is enabled, the queried word is sent to the dictionary and Datamuse services used by the app.

## Project licensing

The application source code does not currently have a separate open-source license. Dictionary datasets have their own source-specific terms; see [`DATA-SOURCES.md`](DATA-SOURCES.md). Public visibility of the repository does not grant an additional license to reuse the application code or third-party data.
