# TNC 426 / 430 Simulator

**Svenska** · [English](#english) · Srpski: priručnik je u [docs/MANUAL.sr.md](docs/MANUAL.sr.md)

![Play: startsidan](docs/shots/play-landing.jpg)

En simulator för HEIDENHAIN Klartext-program på styrsystemen TNC 426 och TNC 430. Du skriver eller laddar ett program, kör det och ser verktyget ta bort material ur ämnet, tillsammans med de fel simulatorn hittar. Den är gjord för CNC-programmerare och elever som vill öva utan maskin.

Prova direkt i webbläsaren: [gigacook.github.io/tnc-sim](https://gigacook.github.io/tnc-sim/).

## Ladda ner

Allt finns under [Releases](https://github.com/gigacook/tnc-sim/releases/latest).

| Du har | Ta |
|---|---|
| Windows 10 eller 11 | `TNC-426-430-Simulator_<version>_x64-setup.exe`. Installationen frågar vad du vill ha: **Full** (Business, Play och simulatorfilen), **Business** eller **Play**. |
| Windows med winget | `winget install gigacook.TNCSimulator` (Full). Bara Play: `winget install gigacook.TNCSimulator --custom "/VARIANT=play"`. |
| Windows utan installation | `TNC-426-430-Simulator_<version>_windows-portable.zip`: packa upp och starta appen i sin mapp. |
| Mac | `TNC 426-430 Business_<version>_universal.dmg` och `TNC 5511 Play_<version>_universal.dmg` (Apple silicon och Intel). |
| iPhone eller iPad | Ingen app att installera, se nedan. |

**iPhone och iPad.** Det finns ingen app i App Store och ingen zip att installera på en iPhone. Simulatorn finns i stället som en enda HTML-fil, *simulatorfilen*: hela simulatorn i en fil, som körs i webbläsaren. Öppna [gigacook.github.io/tnc-sim](https://gigacook.github.io/tnc-sim/) i Safari, tryck på Dela och välj Lägg till på hemskärmen. Ikonen öppnar simulatorn i helskärm. Sidan hämtas från internet; utan nät fungerar den bara om Safari har den kvar sedan sist. På en dator fungerar filen helt utan internet: `..._single-file.zip` innehåller den.

Filerna är inte kodsignerade. Windows visar "Windows skyddade datorn" första gången: välj **Mer information** och **Kör ändå**. På en Mac: högerklicka på appen och välj **Öppna**. Jämför gärna filen med `SHA256SUMS.txt`.

![Installationen: startsidan med lampor och ljud](docs/shots/installer-landing.png)

Installationen har en egen startsida, lampor som blinkar och verkstadsljud; knapparna låter som en maskin. **LJUD PÅ** uppe till höger stänger av ljudet. Tyst installation: `... /S` (Full), `... /S /VARIANT=business` eller `... /S /VARIANT=play`. Mer i [docs/INSTALLER.md](docs/INSTALLER.md); att bygga på en Mac: [docs/BUILD-MAC.md](docs/BUILD-MAC.md).

![Installationen: välj Full, Business eller Play](docs/shots/installer-choose.png)

## Två utgåvor, samma simulator

| Utgåva | Vad du får |
|---|---|
| **Business** | Maskinvyn direkt: program till vänster, 3D-grafik till höger, inga omvägar. Ingen startsida, inget konto och ingen server behövs. |
| **Play** | En startsida, sedan en verkstad du går runt i själv. Där står två maskiner, en med TNC 426 och en med TNC 430. När du öppnar styrningen på en av dem får du samma simulator som i Business. Runt omkring finns underhåll (verktygsbyte, ström, olja), två figurer som tittar förbi och några påskägg. |

Båda utgåvorna kör samma program på samma sätt. Play lägger bara till verkstaden runt simulatorn.

![Business: programmet NAMEPLATE.H efter en hel körning i maskinvyn](docs/shots/business-workspace.png)

![Play: verkstaden med de två maskinerna](docs/shots/play-workshop.jpg)

## Kom igång med källkoden

Utan installation: öppna filen `index.html` i en webbläsare. Den fungerar utan internet och utan server.

Med utgåvorna (kräver Node.js):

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

Gränssnittet finns på svenska, engelska och serbiska; svenska är förvalt. Handboken tar upp installation, val av utgåva, styrsystemet och redigering, AI-nyckeln, verktyg, allt du gör i Play, utseende, inställningar, kortkommandon, vad som fungerar utan server, felsökning och vad som simuleras och inte.

## Status

En simulator för utbildning. Den är inte knuten till HEIDENHAIN och ska inte användas för att kontrollera program till riktiga maskiner. Fungerar i webbläsare på Windows, macOS och Linux; skrivbordsappen och servern är valfria. MIT-licens, se [LICENSE](LICENSE).

---

<a id="english"></a>

## English

A simulator for HEIDENHAIN Klartext programs on the TNC 426 and TNC 430 controls. You write or load a program, run it and watch the tool remove material from the blank, together with the errors the simulator finds. It is made for CNC programmers and students who want to practise without a machine. The picture at the top is the Play landing page.

Try it in the browser: [gigacook.github.io/tnc-sim](https://gigacook.github.io/tnc-sim/).

### Download

Everything is under [Releases](https://github.com/gigacook/tnc-sim/releases/latest).

| You have | Take |
|---|---|
| Windows 10 or 11 | `TNC-426-430-Simulator_<version>_x64-setup.exe`. The setup asks what you want: **Full** (Business, Play and the simulator file), **Business** or **Play**. |
| Windows with winget | `winget install gigacook.TNCSimulator` (Full). Play only: `winget install gigacook.TNCSimulator --custom "/VARIANT=play"`. |
| Windows, no install | `TNC-426-430-Simulator_<version>_windows-portable.zip`: unzip and start the app in its folder. |
| Mac | `TNC 426-430 Business_<version>_universal.dmg` and `TNC 5511 Play_<version>_universal.dmg` (Apple silicon and Intel). |
| iPhone or iPad | No app to install, see below. |

**iPhone and iPad.** There is no App Store app and no zip to install on an iPhone. Instead the simulator comes as one HTML file, the *single-file version*: the whole simulator in one file that runs in the browser. Open [gigacook.github.io/tnc-sim](https://gigacook.github.io/tnc-sim/) in Safari, tap Share and choose Add to Home Screen. The icon opens the simulator full-screen. The page loads from the internet; without a connection it only works if Safari still has it from last time. On a computer the file works fully offline: `..._single-file.zip` holds it.

The files are not code-signed. Windows shows "Windows protected your PC" the first time: choose **More info**, then **Run anyway**. On a Mac: right-click the app and choose **Open**. You can check a file against `SHA256SUMS.txt`.

The setup has its own landing page, blinking lamps and workshop sound; its buttons sound like a machine. **SOUND ON** at the top right turns the sound off. Silent install: `... /S` (Full), `... /S /VARIANT=business` or `... /S /VARIANT=play`. More in [docs/INSTALLER.md](docs/INSTALLER.md); building on a Mac: [docs/BUILD-MAC.md](docs/BUILD-MAC.md). The screenshots show the Swedish interface; the language is changed in the settings of both editions and with SV / EN / SR in the setup.

### Two editions, one simulator

| Edition | What you get |
|---|---|
| **Business** | The machine workspace at once: program on the left, 3D graphics on the right, nothing in between. No landing page, no account and no server needed. |
| **Play** | A landing page, then a workshop you walk around in yourself. Two machines stand there, one with a TNC 426 and one with a TNC 430. Opening the control on either gives you the same simulator as Business. Around it there is maintenance (tool change, power, oil), two characters who drop by, and a few Easter eggs. |

Both editions run the same programs the same way. Play only adds the workshop around the simulator.

### Get started from source

No install: open the file `index.html` in a browser. It works without internet and without a server.

With the editions (needs Node.js):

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

The interface comes in Swedish, English and Serbian; Swedish is the default. The manual covers installation, choosing an edition, the controller and editing, the AI key, tools, everything you do in Play, appearance, settings, keyboard shortcuts, what works without a server, troubleshooting, and what is and is not simulated.

### Status

An educational simulator. It is not affiliated with HEIDENHAIN and is not for verifying programs for real machines. Works in a browser on Windows, macOS and Linux; the desktop app and the server are optional. MIT licence, see [LICENSE](LICENSE).

made by gigacook — per libertatem claritas vincit
