# PPT-Maker

[繁體中文](README.md) | **English**

**Compile SVG slide previews into native PowerPoint objects while preserving each slide’s layout and visual details.**

PPT-Maker has the AI design each slide on a 1920×1080 SVG canvas. Once you approve the preview, the compiler turns text, shapes, and vector paths into individual PowerPoint objects, preserving their placement, colors, and gradient fills. Open the `.pptx` to select objects individually, edit text, change fills, or move elements.

<!-- TODO: add a screenshot of an object being selected in PowerPoint, to show the output is editable -->

## Examples

Every image below is the finished deck opened in PowerPoint, not the design file.

### Taiwan: bilingual, with illustrations and maps
![Taiwan example deck](docs/images/example_taiwan.jpg)

### Zero-Carbon City Grid: complex charts
Sankey, combo, sunburst, radar and hex heatmap charts, all as editable native objects.
![Zero-Carbon City Grid example deck](docs/images/example_diagrams.jpg)

### Pour-Over Coffee 101: a clean everyday deck
![Pour-Over Coffee example deck](docs/images/example_coffee.jpg)

### Print-style illustrations: risograph, ink wash, woodcut, pop art, paper cut
![Print-style illustration example deck](docs/images/example_print_styles.jpg)

## Features

- **Natively editable**: the output is PowerPoint shapes, text boxes and pictures, not pasted screenshots.
- **You approve before it builds**: the AI stops twice and waits for you: once for the outline and style, once for the finished slides. It won't move on until you say so.
- **Automatic design checks**: previews flag text that overflows or overlaps, text that is too small, and colors outside the palette. The AI fixes these before showing you anything.
- **Less "made by AI" look**: the AI follows [docs/ANTI_AI_FLAVOR.md](docs/ANTI_AI_FLAVOR.md) for titles, copy, layouts and colors, avoiding tell-tale defaults such as three icon cards on every slide, purple-blue gradients and a "Thank you" closing slide. Previews also flag buzzwords, mainland-China terms in Traditional Chinese, half-width punctuation and thank-you-only closing slides.
- **Uses your company template**: drop in a PPTX template and the AI picks up its colors and fonts.
- **Rendered comparison**: each compiled slide is rendered and compared with the design, so problems that only appear after conversion get caught. Windows with PowerPoint uses PowerPoint; other platforms use LibreOffice and Poppler when installed.

## Installation

Requires [Node.js](https://nodejs.org/) 18 or later.

1. Put this repo where your AI agent loads skills from. For Claude Code, that is your personal skills folder:
   ```bash
   git clone https://github.com/ezhong392-cpu/ppt-maker.git ~/.claude/skills/ppt-maker
   ```
2. Install the dependencies and the Chromium build used for previews and compilation:
   ```bash
   cd ~/.claude/skills/ppt-maker
   npm install
   npx playwright install chromium
   ```
3. (Optional) Rendered comparison screenshots need Windows with PowerPoint installed. Compilation works on other platforms; that step is just skipped.

## Usage

Tell the AI what presentation you want and which folder the project should live in, for example:

> Make an 8-slide deck presenting our team's three projects from this year, for senior management. Put it in `D:/slides/team_review/`.

The AI then works through these steps:

1. **Agree on outline and style**: the AI first asks about the style you want, brand colors or a reference template, then lays out the outline and each slide's layout in text. If you'd rather see rough sketches of every slide first, say "show me wireframes first".
   > 🛑 Checkpoint 1: you approve or edit the outline.
2. **Design the slides**: the AI draws each slide in `slides/`, runs the design checks, and shows you the previews. Ask for as many rounds of changes as you like (colors, positions, wording).
   > 🛑 Checkpoint 2: you approve the final designs.
3. **Compile to PPTX**: produces `outputs/presentation.pptx`.

If you have a company template, put the `.pptx` in the project's `templates/` folder. Photos you want in the deck go in `user_images/`. The AI only reads these two folders and never changes the files in them.

## Project folder

```text
your-project/
├── templates/      ← (optional) company or brand PPTX template
├── user_images/    ← (optional) photos to use in the deck
├── wireframes/     ← global spec (palette, fonts, outline) and wireframes
├── slides/         ← final design SVG for each slide
└── outputs/
    ├── previews/          ← design previews
    ├── presentation.pptx  ← the finished deck
    └── audits/            ← slides as rendered by PowerPoint or LibreOffice
```

## Commands

The AI normally runs these for you, but you can run them yourself:

| Command | What it does |
| --- | --- |
| `node engine.js --preview <project>` | Renders wireframes and slides to preview images and runs the design checks |
| `node engine.js --lint <project>` | Runs the design checks only |
| `node engine.js --compile <project>` | Compiles to `outputs/presentation.pptx` |
| `node engine.js --motion-preview <project>` | Plays the animations and presses the buttons in PowerPoint, then saves a video and frame-by-frame sheets for review (Windows with PowerPoint only) |
| `node engine.js --analyze-template <project>` | Reads the template in `templates/` and generates the palette and font spec |
| `node engine.js --add-slide <project> <layout> [page]` | Copies a slide skeleton from one of the 7 built-in reference layouts |
| `node engine.js --list-user-images <project>` | Lists the photos available in `user_images/` |

## Limitations

- **No AI-generated images**: icons and decoration are drawn by the AI directly in SVG. Photos have to come from you.
- **Some SVG effects are not supported**: masks, patterns and non-shadow filters (such as blur) can't become editable PowerPoint objects; shadows are limited to `<feDropShadow>` / CSS `drop-shadow()`, and `<clipPath>` is limited to images and single-convex shapes with solid or linear-gradient fills. See [docs/SVG_SAFE_SUBSET.md](docs/SVG_SAFE_SUBSET.md) for the full list.
- **Fonts are not embedded**: the PPTX only stores font names. On a computer without the same fonts installed, PowerPoint substitutes others.
- **Rendered comparison needs PowerPoint or LibreOffice**: LibreOffice renders differently from PowerPoint, so gradient strokes, gradient text and outlined text may show as solid; check the final file in PowerPoint. With neither installed, open the PPTX and check it yourself.

## Documentation

The skill's instructions and docs are written in Traditional Chinese. AI agents read them fine and will still talk to you in your own language.

- [SKILL.md](SKILL.md): entry point for the AI
- [docs/](docs/): the workflow, design rules, page layouts and icon guide the AI follows
- [docs/dev/](docs/dev/): OOXML reference for maintaining the converter

## License

[PolyForm Shield 1.0.0](LICENSE). In plain terms:

- ✅ Free to use for personal work, learning, modification, and making presentations internally at your company.
- ✅ You may share or modify it, as long as you keep this license and the required notice.
- ❌ You cannot use it to provide a competing product or external service (whether modified or unmodified, free or paid — such as hosting an online slide generator or bundling it into a slide product).
- Presentations you make with it are yours and are not covered by this license.
- For commercial integration or hosted service licensing, please contact the author.
