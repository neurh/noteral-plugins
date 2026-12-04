import { Plugin, register } from "@noteral/sdk";

const TYPE = "tally";

/**
 * The card view. It fills the card's box (the canvas owns the size), reads
 * `noteral.props` and saves with `noteral.setData`, one undo step per click.
 */
const CARD_HTML = `<style>
  body { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 8px; background: var(--bg-raised); user-select: none; }
  .label { max-width: 100%; border: 0; background: transparent; color: var(--text-muted); font: inherit; font-size: 12px; text-align: center; text-overflow: ellipsis; }
  .label:focus { outline: none; color: var(--text); }
  .value { font-size: clamp(20px, 22vmin, 64px); font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--text); }
  .row { display: flex; gap: 6px; }
  .row button { min-width: 32px; }
  body.is-readonly .row { visibility: hidden; }
</style>
<input class="label" id="label" aria-label="Label" spellcheck="false" />
<div class="value" id="value" aria-live="polite"></div>
<div class="row">
  <button id="minus" aria-label="Decrease">−</button>
  <button id="plus" aria-label="Increase">+</button>
</div>
<script>
  const $ = (id) => document.getElementById(id);
  const data = () => Object.assign({ label: "Count", value: 0, step: 1 }, noteral.props.data || {});
  function draw() {
    const d = data();
    if (document.activeElement !== $("label")) $("label").value = d.label;
    $("value").textContent = String(d.value);
    $("label").readOnly = !noteral.props.editable;
    document.body.classList.toggle("is-readonly", !noteral.props.editable);
  }
  function save(patch) {
    if (!noteral.props.editable) return;
    noteral.setData(Object.assign(data(), patch));
    draw();
  }
  $("plus").onclick = () => save({ value: data().value + data().step });
  $("minus").onclick = () => save({ value: data().value - data().step });
  $("label").onchange = () => save({ label: $("label").value.trim() || "Count" });
  $("label").onkeydown = (event) => { if (event.key === "Enter") $("label").blur(); };
  noteral.onProps(draw);
  draw();
</script>`;

class TallyCard extends Plugin {
  async onload() {
    await this.app.canvas.registerCardType({
      type: TYPE,
      title: "Tally",
      description: "A label and a number with + and − buttons.",
      icon: "plus",
      width: 200,
      height: 140,
      defaultData: { label: "Count", value: 0, step: 1 },
      html: CARD_HTML,
    });

    this.addCommand({
      id: "add-tally",
      title: "Tally Card: add a tally to the canvas",
      run: async () => {
        await this.app.canvas.addCards({ cards: [{ type: "custom", cardType: TYPE }], select: true });
      },
    });
  }
}

register(TallyCard);
