# TNC 426 / 430 Simulator

**Svenska** · [English](#english) · Srpski: priručnik je u [docs/MANUAL.sr.md](docs/MANUAL.sr.md)

Prova direkt: [gigacook.github.io/tnc-sim](https://gigacook.github.io/tnc-sim/) frågar först vilken ingång du vill ha:
**simulatorn** (`/sim/`, hela simulatorn i en enda fil som fungerar utan internet) eller **verkstaden** (`/shop/`,
utgåvan Play där du går runt bland maskinerna).

En simulator i webbläsaren för HEIDENHAIN Klartext-program på styrsystemen TNC 426 och TNC 430.
Du skriver eller laddar ett program, kör det och ser verktyget ta bort material ur ämnet, tillsammans med de fel simulatorn hittar.
Den är gjord för CNC-programmerare och elever som vill öva utan maskin.

![Business: programmet NAMEPLATE.H efter en hel körning i maskinvyn](docs/shots/business-workspace.png)

## Två utgåvor, samma simulator

| Utgåva | Vad du får |
|---|---|
| **Business** | Maskinvyn direkt: program till vänster, 3D-grafik till höger, inga omvägar. Ingen startsida, inget konto och ingen server behövs. |
| **Play** | En startsida, sedan en verkstad du går runt i själv. Där står två maskiner, en med TNC 426 och en med TNC 430. När du öppnar styrningen på en av dem får du samma simulator som i Business. Runt omkring finns underhåll (verktygsbyte, ström, olja), två figurer som tittar förbi och några påskägg. |

Båda utgåvorna kör samma program på samma sätt. Play lägger bara till verkstaden runt simulatorn.

![Play: verkstaden med de två maskinerna](docs/shots/play-workshop.jpg)

![Play: startsidan](docs/shots/play-landing.jpg)

## Kom igång

Utan installation: öppna filen `index.html` i en webbläsare. Den fungerar utan internet och utan server.

Windows-appen: hämta `tnc-sim_<version>_x64-setup.exe` från [senaste utgåvan](https://github.com/gigacook/tnc-sim/releases/latest) och kör den.
Första sidan frågar vilken utgåva du vill ha:
**Full** (programbiblioteket med versioner, verktyg, delning och AI), **Business** eller **Play**.
Bara den valda installeras; kör installationen igen för att byta.
Installationsfilen är inte signerad, så Windows SmartScreen varnar.
Samma sak med winget, när paketet är godkänt där (winget installerar Full):

```sh
winget install gigacook.TNC426Simulator
```

Med utgåvorna från källkoden (kräver Node.js):

```sh
npm ci
npm --prefix web ci
npm run dev:business
```

Kommandot skriver ut en adress, normalt `http://127.0.0.1:5426/`. Öppna den i webbläsaren. Byt sista raden mot `npm run dev:play` för Play.

## Mer att se

![Guidad inmatning av ett polärt block med decimalkomma](docs/shots/business-polar-dialog.png)

Blocket `LP PR+57 PA+157,5 R0 F MAX` byggs med en fråga i taget.

![Verktygstabellen](docs/shots/business-tool-table.png)

Verktygstabellen håller längd och radie för varje verktyg, som `TOOL.T` på styrsystemet.

![Play: stationslistan mitt i ett verktygsbyte](docs/shots/play-tool-change.jpg)

I Play byter du verktyg steg för steg, i 3D eller i stationslistan.

![Fliken AI i dialogen Nytt program, innan någon nyckel är sparad](docs/shots/business-ai-nokey.png)

Fliken AI skriver ett program från en beskrivning. Den kräver servern eller skrivbordsappen; OpenRouter-nyckeln lagras där och aldrig i webbläsaren.

## Handbok

- [docs/MANUAL.md](docs/MANUAL.md): handboken på svenska.
- [docs/MANUAL.en.md](docs/MANUAL.en.md): samma handbok på engelska.
- [docs/MANUAL.sr.md](docs/MANUAL.sr.md): samma handbok på serbiska (latinska bokstäver).

Gränssnittet finns på svenska, engelska och serbiska; svenska är förvalt.
Handboken tar upp installation, val av utgåva, styrsystemet och redigering, AI-nyckeln, verktyg, allt du gör i Play,
utseende, inställningar, kortkommandon, vad som fungerar utan server, felsökning och vad som simuleras och inte.

## Status

En simulator för utbildning. Den är inte knuten till HEIDENHAIN och ska inte användas för att kontrollera program till riktiga maskiner.
Fungerar i webbläsare på Windows, macOS och Linux; skrivbordsappen och servern är valfria.
Koden har MIT-licens, se [LICENSE](LICENSE). Varumärke, design, texter (handböcker, lektioner, jobb, Play), bilder och betalt material är inte MIT: se [LICENSE-CONTENT.md](LICENSE-CONTENT.md).

---

<a id="english"></a>

## English

Try it now: [gigacook.github.io/tnc-sim](https://gigacook.github.io/tnc-sim/) first asks which way in you want: the
**simulator** (`/sim/`, the whole simulator in one file that works offline) or the **live shop** (`/shop/`, the Play
edition where you walk among the machines).
`python build.py && npm run build:site` rebuilds the site in `docs/`.

A browser simulator for HEIDENHAIN Klartext programs on the TNC 426 and TNC 430 controls.
You write or load a program, run it and watch the tool remove material from the blank, together with the errors the simulator finds.
It is made for CNC programmers and students who want to practise without a machine.

### Two editions, one simulator

| Edition | What you get |
|---|---|
| **Business** | The machine workspace at once: program on the left, 3D graphics on the right, nothing in between. No landing page, no account and no server needed. |
| **Play** | A landing page, then a workshop you walk around in yourself. Two machines stand there, one with a TNC 426 and one with a TNC 430. Opening the control on either gives you the same simulator as Business. Around it there is maintenance (tool change, power, oil), two characters who drop by, and a few Easter eggs. |

Both editions run the same programs the same way.
Play only adds the workshop around the simulator.
The screenshots above show the Swedish interface; the language is changed in the settings of both editions.

### Get started

No install: open the file `index.html` in a browser. It works without internet and without a server.

The Windows app: download `tnc-sim_<version>_x64-setup.exe` from the [latest release](https://github.com/gigacook/tnc-sim/releases/latest) and run it.
Its first page asks which edition you want:
**Full** (the program library with versions, tools, sharing and AI), **Business** or **Play**.
Only the chosen one is installed; run the installer again to change.
The installer is unsigned, so Windows SmartScreen warns.
The same with winget, once the package is accepted there (winget installs Full):

```sh
winget install gigacook.TNC426Simulator
```

The edition page plays a machine sound, uses a machine font and blinks.
The tick box on the page turns that off, so does `setup.exe /FX=off`;
`setup.exe /S /EDITION=play` installs without the page.
To build an installer without an effect, set its switch to `false` in `desktop/installer/config.json`.

With the editions from source (needs Node.js):

```sh
npm ci
npm --prefix web ci
npm run dev:business
```

The command prints an address, normally `http://127.0.0.1:5426/`. Open it in the browser. Replace the last line with `npm run dev:play` for Play.

### Manual

- [docs/MANUAL.en.md](docs/MANUAL.en.md): the manual in English.
- [docs/MANUAL.md](docs/MANUAL.md): the same manual in Swedish.
- [docs/MANUAL.sr.md](docs/MANUAL.sr.md): the same manual in Serbian (Latin script).

The interface comes in Swedish, English and Serbian;
Swedish is the default. The manual covers installation, choosing an edition, the controller and editing, the AI key,
tools, everything you do in Play, appearance, settings, keyboard shortcuts, what works without a server,
troubleshooting, and what is and is not simulated.

### Status

An educational simulator. It is not affiliated with HEIDENHAIN and is not for verifying programs for real machines.
Works in a browser on Windows, macOS and Linux; the desktop app and the server are optional.
The code is MIT, see [LICENSE](LICENSE). The brand, the design, the written content (manuals, lessons, jobs, Play), the media and the paid material are not MIT: see [LICENSE-CONTENT.md](LICENSE-CONTENT.md).

### Releasing a new version

1. `npm run release -- --bump 0.2.0` writes the version into `package.json` (the one source) and the desktop files that follow it.
2. Commit and push, then run the **Release** workflow on GitHub (Actions → Release → Run workflow), or push the tag `v0.2.0`.
3. The workflow builds the Windows installer (one file with the three editions), installs each edition once to check it
   (`desktop/installer/smoke.mjs`), runs `node scripts/release.mjs` and uploads the zip, `SHA256SUMS.txt` and the winget
   manifests; on a tag it makes a **draft** release.
4. Locally, `npm run release` writes the same into `dist/release/<version>/` and `packaging/winget/manifests/`; `npm run release:check` only checks, `--dry-run` lists what it would write.
5. Put the installer's SHA-256 from the draft's `SHA256SUMS.txt` into the tracked manifest (`npm run release -- --installer <the downloaded setup.exe>`
   does it), check it with `winget validate --manifest packaging\winget\manifests\g\gigacook\TNC426Simulator\<version>`,
   commit.
6. Publish the draft release, then send the manifests folder as a pull request to `microsoft/winget-pkgs`.

The pictures in this README are retaken with `npm run shots:docs` (`scripts/docs-shots.mjs`) after `python build.py`, `npm run build:business` and `npm run build:play`.

Still needs the owner: a code-signing certificate (the installer is unsigned, so Windows SmartScreen warns); the Mac
build needs a Mac (and an Apple certificate to sign it); the winget submission is a pull request to
`microsoft/winget-pkgs` that the owner sends.

made by gigacook — per libertatem claritas vincit

## The gigacook kit

`web/src/kit/` is a generated copy of the gigacook product kit (accounts, pay, friction, cert, footer, sales, seo); `web/src/kit-tnc/` wires it into the site and the shop.
Do not edit it: `node "$HOME/gigacook/core/tools/sync-kit.mjs" .` rewrites it (`--check` says whether it is current).
