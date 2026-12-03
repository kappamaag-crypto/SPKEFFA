(() => {
  "use strict";

  const labels = {
    i: "Двутавр", u: "Швеллер", angle: "Уголок", rhs: "Профильная труба",
    pipe: "Круглая труба", solid: "Круглая сталь"
  };
  // Schematic paths only. Lengths are supplied by the catalog, never measured from SVG.
  const outlines = {
    i: ["M37 19H173V39H118V127H173V147H37V127H92V39H37Z", [
      "M37 19H173", "M173 21V39H118V127H173V145",
      "M37 147H173", "M37 21V39H92V127H37V145"]],
    u: ["M52 24H158V45H77V121H158V142H52Z", [
      "M52 24H158", "M158 26V45H77V121H158V140", "M52 142H158", "M52 26V140"]],
    angle: ["M52 24H77V117H158V142H52Z", [
      "M52 24H77 M77 117H158", "M77 26V115 M158 119V140", "M52 142H158", "M52 26V140"]],
    rhs: ["M60 26H150Q160 26 160 36V130Q160 140 150 140H60Q50 140 50 130V36Q50 26 60 26Z M67 42H143V124H67Z", [
      "M59 26H151", "M152 26Q160 27 160 36V130Q160 139 152 140",
      "M59 140H151", "M58 26Q50 27 50 36V130Q50 139 58 140"]],
    pipe: ["M105 23A60 60 0 1 1 104.99 23Z M105 43A40 40 0 1 1 104.99 43Z", [
      "M105 23A60 60 0 1 1 104.99 23Z"]],
    solid: ["M105 23A60 60 0 1 1 104.99 23Z", ["M105 23A60 60 0 1 1 104.99 23Z"]]
  };
  const names = { top: "Верхняя", right: "Правая", bottom: "Нижняя", left: "Левая", outer: "Весь наружный контур" };
  const faces = ["top", "right", "bottom", "left"];
  const number = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const sort = new Intl.Collator("ru", { numeric: true });
  const normalize = value => value.toLocaleLowerCase("ru").replace(/\s/g,"").replace(/[×х]/g,"x");
  const panel = document.getElementById("ptm-mini");
  if (!panel) return;
  const find = id => panel.querySelector("[data-ptm-" + id + "]");
  const type = find("type"), standard = find("standard"), mark = find("size"), search = find("search");
  const area = find("area"), value = find("value"), perimeter = find("perimeter"), status = find("status");
  const manual = find("manual"), reference = find("reference"), silhouette = find("silhouette"), paths = find("paths");
  const controls = panel.querySelector(".ptm-controls");
  const layout = panel.querySelector(".ptm-layout");
  const loadStatus = find("load");
  let catalog, profiles = [], active, current, refInUse = false;

  function options(select, values, preferred, text = x => x) {
    select.replaceChildren(...values.map(x => new Option(text(x), x, false, x === preferred)));
    select.disabled = !values.length;
    if (!values.length) select.add(new Option("Нет совпадений", ""));
  }
  function selectType(preferred) {
    options(standard, Object.keys(catalog.types[type.value]).sort(sort.compare), preferred);
    search.value = "";
  }
  function selectSize(preferred) {
    profiles = catalog.types[type.value][standard.value].filter(([name]) => normalize(name).includes(normalize(search.value)));
    options(mark, profiles.map(x => x[0]), preferred);
    selectProfile();
  }
  function keys() {
    return current?.[3]?.length === 4 ? faces : current?.[3]?.length === 1 ? ["outer"] : [];
  }
  function selectProfile() {
    current = profiles.find(row => row[0] === mark.value);
    const [outline, segments] = outlines[type.value];
    silhouette.setAttribute("d", outline);
    silhouette.dataset.shape = type.value;
    const available = keys();
    active = new Set(available);
    manual.value = "";
    refInUse = false;
    manual.closest(".ptm-manual").hidden = !current || available.length > 0;
    reference.hidden = !current?.[2] || available.length > 0;
    if (!reference.hidden) reference.textContent = "Весь справочный P: " + number.format(current[2]) + " мм";
    paths.replaceChildren();
    controls.replaceChildren();
    available.forEach((side, i) => {
      for (const kind of ["hit", "line"]) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("class", "ptm-" + kind);
        path.setAttribute("data-ptm-" + kind, side);
        path.setAttribute("d", segments[i]);
        paths.append(path);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.ptmToggle = side;
      button.textContent = names[side];
      button.setAttribute("aria-label", names[side] + (side === "outer" ? "" : " грань"));
      controls.append(button);
    });
    controls.hidden = !available.length;
    render();
  }
  function render() {
    let a = null, p = null;
    const available = keys();
    const manualP = manual.valueAsNumber;
    if (current) {
      a = current[1];
      if (available.length) {
        p = active.size === available.length ? current[2] : available.reduce(
          (sum, side, i) => sum + (active.has(side) ? current[3][i] : 0), 0);
      } else if (Number.isFinite(manualP) && manualP > 0) p = manualP;
    }
    const ptm = p ? a * 100 / p : null;
    for (const side of available) {
      const pressed = String(active.has(side));
      controls.querySelector('[data-ptm-toggle="' + side + '"]').setAttribute("aria-pressed", pressed);
      paths.querySelector('[data-ptm-line="' + side + '"]').dataset.active = pressed;
    }
    area.textContent = a === null ? "—" : number.format(a);
    perimeter.textContent = p ? number.format(p) : "—";
    value.textContent = ptm === null ? "—" : number.format(ptm);
    status.textContent = !current ? "Типоразмер не найден."
      : !available.length ? (p ? (refInUse ? "Справочный периметр." : "Периметр введён вручную.") : "Нет разбивки по граням. Введите P по чертежу.")
      : !p ? "Отметьте обогреваемый контур."
      : (current[4] ? "Справочный контур. " : "") + (available.length === 1 ? "Обогрев по всему контуру." : "Грани: " + active.size + " из 4.");
  }

  panel.addEventListener("click", event => {
    const control = event.target.closest("[data-ptm-toggle], [data-ptm-hit]");
    if (!control) return;
    const side = control.dataset.ptmToggle || control.dataset.ptmHit;
    if (active.has(side)) active.delete(side);
    else active.add(side);
    render();
  });
  type.addEventListener("change", () => { selectType(); selectSize(); });
  standard.addEventListener("change", () => { search.value = ""; selectSize(); });
  mark.addEventListener("change", selectProfile);
  search.addEventListener("input", () => selectSize(mark.value));
  manual.addEventListener("input", () => { refInUse = false; render(); });
  reference.addEventListener("click", () => { manual.value = current[2]; refInUse = true; render(); });

  fetch("/data/ptm-mini-catalog.json?v=2").then(response => {
    if (!response.ok) throw new Error("Catalogue unavailable");
    return response.json();
  }).then(data => {
    catalog = data;
    options(type, Object.keys(labels).filter(x => Object.hasOwn(catalog.types,x)), "i", x => labels[x]);
    selectType("ГОСТ 19425-74");
    selectSize("18М");
    layout.hidden = false;
    loadStatus.hidden = true;
  }).catch(() => {
    loadStatus.textContent = "Не удалось загрузить сортамент. Обновите страницу.";
  });
})();
