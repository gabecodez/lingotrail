# LingoTrail

LingoTrail offers 48 language courses for English speakers, with 1,464 interactive lessons organized from A1 to C2. Choose any starting level, listen to examples, answer questions and earn XP. Spanish and French each include 42 lessons. The other 46 courses each have 30.

- Explore 494 readings and illustrated stories, 198 study guides, and optional writing tasks.
- Compare dictionary terms across courses, open examples in their lessons, and study bookmarks as flashcards.
- Practice 2,962 verb prompts across the catalog with filters, accepted variants and missed-answer retries.
- Resume each course independently through **Progress → My courses**.

[Play in your browser](https://lingotrail.net/) · [Download test builds from GitHub Actions](https://github.com/gabecodez/lingotrail/actions/workflows/build.yml) · [Contribute](CONTRIBUTING.md)

The public web app saves progress in the current browser. Android and iOS save progress on the device and can run lessons offline. Pronunciation depends on the voices available on the device. Progress is independent across browsers, installations, and the self-hosted edition.

## Documentation

- [Learner guide](docs/using-lingotrail.md) covers lessons, stories, vocabulary, and saved progress.
- [Development guide](docs/development.md) covers the project structure, course content, progress rules, and the self-hosted API.
- [Deployment guide](docs/deployment.md) covers GitHub Pages, Docker, data backups, and mobile builds.

## Web and mobile builds

Use Node.js 22.21.1 or later. `.node-version` lists the version used in CI.

```sh
npm ci
npm run dev:static   # Preview the public web and mobile experience
npm run build:static # Write a deployable site to dist-static/
```

| Target | Build |
| --- | --- |
| Android | Install [Android Studio](https://capacitorjs.com/docs/v8/getting-started/environment-setup), JDK 21 and Android SDK 36. Run `npm run sync:android`, then run `./gradlew assembleDebug` from `android/` (`gradlew.bat` on Windows). The APK is in `android/app/build/outputs/apk/debug/`. |
| iOS | On a Mac with Xcode 26, run `npm run sync:ios` and open `ios/App/App.xcodeproj`. Select the `App` scheme and run on an iOS simulator. |

Successful workflow runs upload an Android debug APK and an iOS simulator app. Test the iOS build by unzipping it and running `xcrun simctl install booted App.app` with a simulator open. Physical iOS devices require a signed build. Google Play and App Store distribution require store accounts and release signing.

## Self-host from source

```sh
npm ci
npm run build
npm start
```

Open [http://localhost:5173](http://localhost:5173). For local development, run `npm run dev`.

## Run with Docker Compose

```sh
docker compose up --build -d
```

Open the same address. Compose keeps SQLite data in the `learning-data` volume across container restarts and rebuilds.

See [self-hosting configuration and backups](docs/deployment.md#self-hosted-web-app) for HTTPS, SQLite storage, and troubleshooting.

## Artwork and sound

Pip and Roux are drawn in Canvas in `src/characters.js`. The app plays synthesized sound cues for answers and lesson completion. Learners can mute effects from Settings. Celebration motion follows the device’s reduced-motion preference.

## Course credits

Learning paths, readings, study guides, dictionary entries and verb data are adapted from [LangCentral contributors](https://github.com/gabecodez/langcentral/tree/c717d05f6ea5034415f47a3e65f3f4ab995c17c6/content) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). LingoTrail adds interactive exercises, level navigation and progress tracking. See [sources and flag credits](public/credits.html) and the [flag license](public/flags/LICENSE.txt).
