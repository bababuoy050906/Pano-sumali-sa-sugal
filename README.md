# A Little Christmas Letter — 3D Billiards Edition

A mobile-first interactive Christmas greeting built with plain HTML, CSS, JavaScript and Three.js. It uses the five supplied GLB models in `assets/models/`; they are not replaced with substitute models.

## Repository tree

```text
christmas-billiards-letter/
├── .nojekyll
├── README.md
├── index.html
├── content.js
├── css/
│   └── styles.css
├── js/
│   └── main.js
└── assets/
    ├── models/
    │   ├── table_corner.glb
    │   ├── speaker.glb
    │   ├── globe_house.glb
    │   ├── globe_bungalow.glb
    │   └── candy_cue.glb
    └── images/
        └── README.txt
```

## Publish on GitHub Pages

1. On GitHub, create a new **public** repository, for example `christmas-letter`.
2. Unzip this project on your computer. Open the repository folder and upload its contents (the files and folders inside it, not the ZIP itself) to the repository's root.
3. Commit the upload to the `main` branch.
4. Open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
5. Wait for GitHub Pages to publish. Open the URL shown in the Pages panel. The site uses relative paths, so it can live at a normal project URL.

## Test locally

Three.js loads the GLB files with browser module requests, so do not open `index.html` directly as a `file://` URL. From the project folder run one of these:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000` in a browser. Stop the server with `Ctrl+C`.

## Edit the text and music

Open **`content.js`**. All visitor-facing text is collected in that file. Replace each `[paste your message here]` with your own words. The two globe letters each have a title and paragraphs. The final note, ending message, and six card messages are also there. To add or remove cards, add or remove objects in `CONTENT.cards`.

Set `musicUrl` to your YouTube URL, replacing `[paste youtube link of music here]`. Normal watch URLs, `youtu.be` short links, Shorts URLs and embed URLs are accepted. Playback begins only after the visitor taps the play button. If the URL is blank/invalid or YouTube reports a playback error, the visitor can continue without music. The embedded player stays mounted while the story progresses.

## Add your own card images

Put images in `assets/images/` and name them in order: `card-1.jpg`, `card-2.jpg`, etc. Each card object's `image` field in `content.js` points to its matching file. If an image is missing, the card displays a patterned placeholder instead.

## Controls and interaction

- Front card: tap **Open your gift**.
- Speaker scene: tap **Play music** (or continue without music), then **Next**.
- Each globe: tap the globe in the 3D view to reveal its letter.
- Shot: drag horizontally over the 3D view to adjust the cue direction. The aim indicator turns green when the deterministic line-up is within the forgiving acceptance window; **Hit the ball** remains disabled outside it.
- Open every message card to unlock the final **Next** button.
- Use **Play again** to restart the experience.

## Technical notes and limitations

- Three.js is pinned to `0.160.1` through jsDelivr; no bundler or build step is required.
- The table model was inspected from the supplied GLB: felt is at Y=0, the pocket is at the origin, and the felt extends toward +X and -Z. The speaker's authored rail placement is preserved. The cue GLB's actual exported long axis is +Y. The globes are 57 mm wide and centered at their origins.
- The shot is intentionally deterministic rather than a general pool simulation: the bungalow follows the selected aim segment, and the house globe follows the straight pocket line shown in the preview. Only a narrow, forgiving aim window allows the shot. It is a stylized interaction, not a physically complete billiards solver.
- The YouTube IFrame API and Google Fonts require an internet connection. GitHub Pages must be served over HTTPS for the embedded player.
- The included GLBs came from the supplied ZIP. The source README notes that the original Blender scripts have not been rerun and that these GLBs omit bevels.
- Automated file checks can verify syntax and paths, but a full visual browser test on a physical iPhone and a live YouTube playback test are still required before sharing widely.
