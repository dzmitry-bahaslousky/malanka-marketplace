// Inline the silent renderer of a locally built Animate piece. The surrounding demo owns
// the controls and the still picture, so the page works even if scripts never run.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Script } from "node:vm";

export function inlineMotion(html, folder) {
  const tags = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi;
  return html.replace(tags, (tag) => {
    const match = tag.match(/^<script data-ve-motion="([^"]+)"><\/script>$/);
    if (!match) return tag;
    const file = match[1];
    const piece = readFileSync(resolve(folder, file), "utf8");
    const scripts = [...piece.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
    if (scripts.length !== 1 || !scripts[0][1].includes("window.renderFrame = renderFrame;")) {
      throw new Error(`motion ${file}: expected one silent Animate renderer ending with kit/morph.js`);
    }
    // Animate's slab method is unrelated to Array.at(), which the Safari check flags.
    const code = scripts[0][1].replace("front, at, w, d, h", "front, pointAt: at, w, d, h")
      .replace("S.at(u, flipV", "S.pointAt(u, flipV");
    const script = `(function () {
      const demo = document.currentScript.closest("[data-demo]");
      const window = {};
      ${code}
      playMotion(demo, renderFrame, FPS, NFRAMES);
      ${playMotion}
    })();`;
    new Script(script, { filename: file });
    return `<script>\n${script}\n</script>`;
  });
}

// This function runs inside each demo. Keep the renderer and its clock local to that demo.
function playMotion(demo, draw, fps, count) {
  const canvas = demo.querySelector("canvas");
  const controls = demo.querySelector("[data-controls]");
  const slider = controls.querySelector("input");
  const button = controls.querySelector("button");
  const caption = demo.querySelector("[data-caption]");
  const cues = [...demo.querySelectorAll("[data-frame]")];
  const last = count - 1;
  let frame = 0, timer, hold = 0;
  function show(n) {
    frame = n;
    draw(n / fps, canvas);
    slider.value = n;
    let active = cues[0];
    for (const cue of cues) if (Number(cue.dataset.frame) <= n) active = cue;
    if (caption.textContent !== active.textContent) caption.textContent = active.textContent;
    slider.setAttribute("aria-valuetext", active.textContent);
  }
  function pause() {
    clearInterval(timer);
    timer = null;
    button.textContent = button.dataset.resume;
  }
  function play() {
    button.textContent = button.dataset.pause;
    hold = 0;
    timer = setInterval(() => {
      if (frame === last && hold++ < fps * 1.5) return;
      if (frame === last) hold = 0;
      show(frame === last ? 0 : frame + 1);
    }, 1000 / fps);
  }
  slider.max = last;
  slider.oninput = () => { pause(); show(Number(slider.value)); };
  button.onclick = () => {
    if (timer) return pause();
    if (frame === last) show(0);
    play();
  };
  show(0);
  canvas.hidden = false;
  demo.querySelector("[data-still]").hidden = true;
  controls.hidden = false;
  play();
}
