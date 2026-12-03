(() => {
  "use strict";

  // Catalog A (cm²) and reference sides (mm) from Calcul, PTM-only audit 2026-12-03.
  // Some rounded contributions differ from full P by 0.001 mm.
  const profiles = {
    "14С": { area: 21.5, full: 553.798, faces: { top: 80, right: 196.899, bottom: 80, left: 196.899 } },
    "18М": { area: 32.9, full: 671.122, faces: { top: 90, right: 245.561, bottom: 90, left: 245.561 } },
    "20С": { area: 35.6, full: 742.768, faces: { top: 100, right: 271.384, bottom: 100, left: 271.384 } },
    "20Са": { area: 39.6, full: 746.768, faces: { top: 102, right: 271.384, bottom: 102, left: 271.384 } },
    "22С": { area: 42.1, full: 818.031, faces: { top: 110, right: 299.016, bottom: 110, left: 299.016 } },
    "24М": { area: 48.7, full: 861.896, faces: { top: 110, right: 320.948, bottom: 110, left: 320.948 } },
    "27С": { area: 54.5, full: 959.031, faces: { top: 122, right: 357.516, bottom: 122, left: 357.516 } },
    "27Са": { area: 59.9, full: 963.031, faces: { top: 124, right: 357.516, bottom: 124, left: 357.516 } },
    "30М": { area: 64, full: 1051.442, faces: { top: 130, right: 395.721, bottom: 130, left: 395.721 } },
    "36М": { area: 73.8, full: 1167.971, faces: { top: 130, right: 453.986, bottom: 130, left: 453.986 } },
    "36С": { area: 90.9, full: 1193.768, faces: { top: 140, right: 456.884, bottom: 140, left: 456.884 } },
    "45М": { area: 98.8, full: 1417.807, faces: { top: 150, right: 558.903, bottom: 150, left: 558.903 } },
  };
  const sides = ["top", "right", "bottom", "left"];
  const number = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const panel = document.getElementById("ptm-mini");
  if (!panel) return;

  const select = panel.querySelector("select");
  const area = panel.querySelector("[data-ptm-area]");
  const value = panel.querySelector("[data-ptm-value]");
  const perimeter = panel.querySelector("[data-ptm-perimeter]");
  const status = panel.querySelector("[data-ptm-status]");
  const caption = panel.querySelector("[data-ptm-profile]");
  let active = new Set(sides);

  for (const profile of Object.keys(profiles)) select.add(new Option(profile, profile, profile === "18М", profile === "18М"));

  function render() {
    const profile = profiles[select.value];
    const p = active.size === sides.length ? profile.full : sides.reduce(
      (sum, side) => sum + (active.has(side) ? profile.faces[side] : 0), 0
    );
    const ptm = p ? profile.area * 100 / p : null;

    for (const side of sides) {
      const pressed = String(active.has(side));
      panel.querySelector('[data-ptm-toggle="' + side + '"]').setAttribute("aria-pressed", pressed);
      panel.querySelector('[data-ptm-line="' + side + '"]').dataset.active = pressed;
    }
    caption.textContent = "Двутавр " + select.value + " · схема не в масштабе";
    area.textContent = number.format(profile.area);
    perimeter.textContent = p ? number.format(p) : "—";
    value.textContent = ptm === null ? "—" : number.format(ptm);
    status.textContent = p
      ? "Стороны: " + active.size + " из 4. ПТМ: " + number.format(ptm) + " мм."
      : "Выберите хотя бы одну обогреваемую грань.";
  }

  panel.addEventListener("click", event => {
    const control = event.target.closest("[data-ptm-toggle], [data-ptm-hit]");
    if (!control) return;
    const side = control.dataset.ptmToggle || control.dataset.ptmHit;
    if (active.has(side)) active.delete(side);
    else active.add(side);
    render();
  });
  select.addEventListener("change", () => {
    active = new Set(sides);
    render();
  });
  render();
  panel.hidden = false;
})();
