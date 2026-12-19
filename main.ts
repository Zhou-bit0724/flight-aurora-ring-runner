// Aurora Ring Runner — make.fun entry program (Node 22, standard library only).
//
// The game is the static site in game/ beside this file: game/index.html plus
// plain JavaScript and CSS, no build step, no library, no network request.
// This program hands the entry in: it copies game/ and screenshots/ to the
// grader's /output directory (or $MAKEFUN_OUTPUT_DIR when run locally) and
// writes dossier.json there with the vendored make.fun library, under the
// scorer's caps. Run it locally with:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// then inspect out/dossier.json; serve the game itself with any static file
// server rooted at game/, for example:  python3 -m http.server -d game 8080

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's caps: text_max_bytes shapes the dossier text; the rest refuse
// an entry the scorer would refuse (over 4 screenshots or one over 256 KiB,
// over 993 entries under game/, over 48 MiB of game files, a game path over
// 1000 bytes), so a local run fails exactly where grading would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, "game"), join(out, "game"), { recursive: true });
  mkdirSync(join(out, "screenshots"), { recursive: true });
  const shots = join(here, "screenshots");
  if (existsSync(shots)) cpSync(shots, join(out, "screenshots"), { recursive: true });
}

copyEntry();
try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(`Aurora Ring Runner: wrote ${join(out, "dossier.json")} (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Aurora Ring Runner: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
