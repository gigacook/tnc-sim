# Content, design and brand: all rights reserved

Copyright (c) 2026 gigacook, the owner of this repository. All rights reserved.

This repository has two licences.

| What | Licence |
|---|---|
| The source code: the engine, the simulator, the web app, the server, the desktop shell, the build scripts and the tests | MIT, see [LICENSE](LICENSE) |
| Everything listed in this file: the brand, the visual design, the written content, the media and the paid material | This file. Not MIT. |
| Libraries and assets made by others | Their own licences, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) |

Where a file holds both code and content (a job file is a script that carries a story and a drawing; the built
`index.html` inlines all of it), the code in it is MIT and the content in it is covered here.

## 1. What this file covers

**Brand.** The names this product and its editions are sold under, the gigacook name and signature, logos, app
icons and favicons: `assets/`, `desktop/src-tauri/icons/`, `web/public/`.

**Visual design.** The look of the product as a whole: the colour and type system (`web/src/kit-tnc/brand.css`,
`web/src/kit-tnc/brand-scoped.css`, the palettes in `sim/look.js`), the page and screen layouts, illustrations
and drawings. Single CSS rules and ordinary interface patterns are code and stay MIT; reusing the look to
present another product is what this covers.

**Written content.**
- the manuals: `docs/MANUAL.md`, `docs/MANUAL.en.md`, `docs/MANUAL.sr.md`
- the lessons: the texts in `sim/lessons.js`
- the jobs: the stories, drawings, orders and debriefs in `sim/jobs/`
- the Play edition: `web/src/play/` and `site/pack.json`
- the course and site pages: the texts in `web/src/kit-tnc/`, `site/`, and the pages built from them under `docs/`
  (`docs/klartext/`, `docs/en/`, `docs/shop/`, `docs/material/`, `docs/calc/`, `docs/cert/`, `docs/sales/` and the
  other page folders)

**Media.** Screenshots, pictures, video and sound made for this project: `docs/hero/`, `docs/shots/`, `media/`.

**Paid material.** Anything delivered only to paying customers, now or later: paid course material, certificates,
paid job and Play content, and personal codes.

Not covered here, so MIT: the interface texts and their translations (`sim/i18n.js`), the sample NC programs
(`examples/`, `sim/programs.js`, `tests/`), and all code.

## 2. What you may do without asking

- Read it, and run or build this project unchanged, to learn, to teach a class, or to evaluate it.
- Fork the repository on GitHub, as GitHub's terms allow for a public repository.
- Quote short passages or show screenshots when you write about the project, with a link to it.
- Use, change and sell the MIT code. If you publish a changed version, put your own name, design and content on it.

## 3. What needs written permission first

- Selling, renting or sublicensing anything this file covers.
- Publishing or hosting it, changed or unchanged, outside a GitHub fork: the manuals, lessons, jobs, Play content,
  course pages or media.
- Making translations or adaptations of the written content for publication.
- Using the names, logos or the look for another product or service, or in a way that suggests the owner stands
  behind it.
- Removing or changing this file or the copyright notices in a copy you pass on.

Ask through an issue on the repository.

## 4. Earlier versions

Versions published before 2026-12-30 carried only the MIT licence. Whatever rights that gave for those versions
stay as they were. This file applies to this version and to everything published after it.

## 5. Other people's rights

"HEIDENHAIN" and "TNC" are trademarks of DR. JOHANNES HEIDENHAIN GmbH. This project is not affiliated with
HEIDENHAIN and claims no right in those names.

## 6. No warranty

Everything this file covers is provided as it is, without warranty of any kind. The owner is not liable for any
claim or damage that comes from using it.
