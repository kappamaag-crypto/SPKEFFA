(() => {
  "use strict";

  const labels = {
    i: "Двутавр", u: "Швеллер", angle: "Уголок", rhs: "Профильная труба",
    pipe: "Круглая труба", solid: "Круглая сталь", plate: "Лист / полоса", custom: "Произвольное сечение"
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
    solid: ["M105 23A60 60 0 1 1 104.99 23Z", ["M105 23A60 60 0 1 1 104.99 23Z"]],
    plate: ["M36 72H174V94H36Z", ["M36 72H174", "M36 94H174"]]
  };
  const names = { top: "Верхняя", right: "Правая", bottom: "Нижняя", left: "Левая", outer: "Весь наружный контур" };
  const faces = ["top", "right", "bottom", "left"];
  const configs = {
    i: ["h","b","tw","tf","r"], u: ["h","b","tw","tf","r","r2"],
    angle: ["h","b","t","r","r2"], rhs: ["h","b","t","r"],
    pipe: ["d","t"], solid: ["d"], plate: ["thickness","sheetWidth"], custom: ["area","perimeter"]
  };
  const fieldLabels = {
    h: "Высота h, мм", b: "Ширина b, мм", tw: "Толщина стенки tw, мм", tf: "Толщина полки tf, мм",
    t: "Толщина t, мм", d: "Наружный диаметр d, мм", r: "Радиус R, мм", r2: "Радиус кромки r, мм",
    thickness: "Толщина листа, мм", sheetWidth: "Ширина листа или полосы, мм", area: "Площадь сечения, см²", perimeter: "Обогреваемый периметр, мм"
  };
  const number = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const sort = new Intl.Collator("ru", { numeric: true });
  const PROFILE_SEARCH_EQUIVALENTS = {
    а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o',
    р: 'p', с: 'c', т: 't', у: 'y', х: 'x', '×': 'x'
  };
  function normalizeProfileSearch(value) {
    return value.toLocaleLowerCase('ru').replace(/\s/g, '').replace(
      /[авекмнорстух×]/g, character => PROFILE_SEARCH_EQUIVALENTS[character]
    );
  }
  const panel = document.getElementById("ptm-mini");
  const geometry = globalThis.ptmMiniGeometry;
  if (!panel || !geometry) return;
  const find = id => panel.querySelector("[data-ptm-" + id + "]");
  const type = find("type"), standard = find("standard"), mark = find("size"), search = find("search");
  const area = find("area"), value = find("value"), perimeter = find("perimeter"), status = find("status");
  const perMeter = find("s-per-meter"), perTonne = find("s-per-tonne");
  const manual = find("manual"), reference = find("reference"), silhouette = find("silhouette"), paths = find("paths");
  const controls = panel.querySelector(".ptm-controls"), layout = panel.querySelector(".ptm-layout");
  const diagram = panel.querySelector(".ptm-sketch"), loadStatus = find("load"), mode = find("mode"), fields = find("fields");
  let catalog, profiles = [], active, current, refInUse = false, byDimensions = false;

  function options(select, values, preferred, text = x => x) {
    select.replaceChildren(...values.map(x => new Option(text(x), x, false, x === preferred)));
    select.disabled = !values.length;
    if (!values.length) select.add(new Option("Нет совпадений", ""));
  }
  function selectType() {
    const shape = type.value;
    const special = shape === "plate" || shape === "custom";
    const fromCatalog = !special && !byDimensions && !!catalog?.types[shape];
    mode.hidden = special || !catalog;
    mode.textContent = fromCatalog ? "Ручной ввод" : "Выбрать из сортамента";
    for (const element of [standard,mark,search]) element.closest("label").hidden = !fromCatalog;
    fields.hidden = fromCatalog;
    area.closest("dl > div").hidden = shape === "plate";
    perimeter.closest("dl > div").hidden = shape === "plate";
    layout.dataset.mode = special ? shape : (fromCatalog ? "catalog" : "dimensions");
    search.value = "";
    if (fromCatalog) {
      options(standard, Object.keys(catalog.types[shape]).sort(sort.compare), shape === "i" ? "ГОСТ 19425-74" : "");
      selectSize(shape === "i" ? "18М" : "");
    } else {
      fields.replaceChildren();
      for (const key of configs[shape]) {
        const label = document.createElement("label");
        label.textContent = key === "b" && (shape === "u" || shape === "i") ? "Ширина полки b, мм" : fieldLabels[key];
        const input = document.createElement("input");
        input.type = "number";
        input.step = "any";
        input.min = "0";
        input.inputMode = "decimal";
        input.dataset.dim = key;
        label.append(input);
        fields.append(label);
      }
      const help = document.createElement("p");
      help.className = "ptm-hint";
      if (shape === "plate") help.textContent = "Отметьте широкие плоскости. Для S/1 м укажите ширину. Торцы не учитываются.";
      else if (shape === "custom") help.textContent = "Возьмите площадь сечения и обогреваемый периметр из чертежа.";
      else if (configs[shape].includes("r")) help.textContent = "Для острых углов укажите радиус 0. Для сечения с уклоном полок введите A и P в «Произвольном сечении».";
      if (shape !== "plate") help.textContent += (help.textContent ? " " : "") + "Масса для стали: плотность 7 850 кг/м³.";
      fields.append(help);
      current = null;
      selectProfile();
    }
  }

  function selectSize(preferred) {
    const term = normalizeProfileSearch(search.value);
    profiles = catalog.types[type.value][standard.value].filter(([name]) => normalizeProfileSearch(name).includes(term));
    options(mark, profiles.map(x => x[0]), preferred);
    current = profiles.find(row => row[0] === mark.value);
    selectProfile();
  }
  function keys() {
    if (layout.dataset.mode === "plate") return ["top", "bottom"];
    if (layout.dataset.mode === "dimensions") return ["pipe","solid"].includes(type.value) ? ["outer"] : faces;
    return current?.[3]?.length === 4 ? faces : current?.[3]?.length === 1 ? ["outer"] : [];
  }
  function selectProfile() {
    const shape = type.value, available = keys();
    diagram.hidden = !outlines[shape];
    const [outline, segments] = outlines[shape] || ["",[]];
    silhouette.setAttribute("d", outline);
    silhouette.dataset.shape = shape;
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
      button.setAttribute("aria-label", names[side] + (side === "outer" ? "" : shape === "plate" ? " плоскость" : " грань"));
      controls.append(button);
    });
    controls.hidden = !available.length;
    render();
  }

  function updateFullLink() {
    const link = find("full");
    const shape = type.value, catalogMode = layout.dataset.mode === "catalog";
    const params = new URLSearchParams({ ptm: "1", mode: catalogMode ? "catalog" : "dimensions", type: shape });
    link.href = "/ptm/";
    if (catalogMode) {
      if (!current) return;
      params.set("gost", standard.value);
      params.set("profile", current[0]);
      const p = manual.valueAsNumber;
      if (!keys().length && Number.isFinite(p) && p > 0) params.set("manualP", p);
    } else {
      const fieldNames = { r: "radiusR", r2: "radiusR2", thickness: "t", area: "areaA", perimeter: "periP" };
      for (const input of fields.querySelectorAll("input")) {
        const key = input.dataset.dim;
        // The full app only uses thickness and selected broad faces for a sheet.
        if (key === "sheetWidth") continue;
        const n = input.valueAsNumber;
        if (!Number.isFinite(n) || n < 0 || (n === 0 && key !== "r" && key !== "r2")) return;
        const value = key === "area" ? n * 100 : n; // cm² → mm²
        if (!Number.isFinite(value) || value > 1e9) return;
        params.set(fieldNames[key] || key, value);
      }
    }
    if (keys().length) params.set("faces", [...active].join(","));
    link.href = "/ptm/#" + params;
  }

  function render() {
    let a = null, p = null, ptm = null, message = "", sheetAreas = null;
    const available = keys(), shape = type.value;
    const calcP = (full, parts) => active.size === available.length ? full :
      available.reduce((sum, side, i) => sum + (active.has(side) ? parts[i] : 0), 0);
    const contour = () => !active.size ? "Отметьте обогреваемый контур."
      : available.length === 1 ? "Обогрев по всему контуру." : "Грани: " + active.size + " из 4.";
    if (layout.dataset.mode !== "catalog") {
      const dims = Object.fromEntries([...fields.querySelectorAll("input")].map(x => [x.dataset.dim,x.valueAsNumber]));
      if (shape === "plate") {
        ptm = geometry.sheet(dims.thickness,active.size);
        sheetAreas = geometry.sheetSurface(dims.thickness,dims.sheetWidth,active.size);
        message = ptm !== null ? "Обогреваемые плоскости: " + active.size + " из 2." :
          active.size ? "Укажите толщину листа больше нуля." : "Отметьте хотя бы одну плоскость.";
      } else if (shape === "custom") {
        a = dims.area > 0 ? dims.area : null;
        p = dims.perimeter > 0 ? dims.perimeter : null;
        ptm = geometry.custom(a,p);
        message = ptm === null ? "Для расчёта нужны A и P больше нуля." : "Расчёт по введённым A и P.";
      } else {
        const g = geometry.dimensions(shape,dims);
        if (g) { a = g.area; p = calcP(g.full,g.parts); ptm = geometry.custom(a,p); }
        message = g ? contour() : Object.values(dims).some(Number.isNaN) ?
          "Введите все размеры сечения." : "Проверьте размеры и радиусы: такой контур не строится.";
      }
    } else if (current) {
      a = current[1];
      if (available.length) {
        p = calcP(current[2],current[3]);
        message = (current[4] && p ? "Справочный контур. " : "") + contour();
      } else if (manual.valueAsNumber > 0) {
        p = manual.valueAsNumber;
        message = refInUse ? "Справочный периметр." : "Периметр введён вручную.";
      } else message = "Нет разбивки по граням. Введите P по чертежу.";
      ptm = geometry.custom(a,p);
    } else message = "Типоразмер не найден.";
    for (const side of available) {
      const pressed = String(active.has(side));
      controls.querySelector('[data-ptm-toggle="' + side + '"]').setAttribute("aria-pressed", pressed);
      paths.querySelector('[data-ptm-line="' + side + '"]').dataset.active = pressed;
    }
    area.textContent = a === null ? "—" : number.format(a);
    perimeter.textContent = p ? number.format(p) : "—";
    value.textContent = ptm === null ? "—" : number.format(ptm);
    const kgPerMeter = current ? current[5] : geometry.steelLinearMass(a);
    const [sMeter, sTonne] = sheetAreas || geometry.paintedSurface(p, kgPerMeter);
    perMeter.textContent = sMeter === null ? "—" : number.format(sMeter);
    perTonne.textContent = sTonne === null ? "—" : number.format(sTonne);
    status.textContent = message;
    updateFullLink();
  }

  panel.addEventListener("click", event => {
    const control = event.target.closest("[data-ptm-toggle], [data-ptm-hit]");
    if (!control) return;
    const side = control.dataset.ptmToggle || control.dataset.ptmHit;
    if (active.has(side)) active.delete(side);
    else active.add(side);
    render();
  });
  type.addEventListener("change", selectType);
  mode.addEventListener("click", () => { byDimensions = !byDimensions; selectType(); });
  standard.addEventListener("change", () => { search.value = ""; selectSize(); });
  mark.addEventListener("change", () => {
    current = profiles.find(row => row[0] === mark.value);
    selectProfile();
  });
  search.addEventListener("input", () => selectSize(mark.value));
  fields.addEventListener("input", render);
  manual.addEventListener("input", () => { refInUse = false; render(); });
  reference.addEventListener("click", () => { manual.value = current[2]; refInUse = true; render(); });

  function initialize() {
    options(type, Object.keys(labels), "i", x => labels[x]);
    selectType();
    layout.hidden = false;
  }
  fetch("/data/ptm-mini-catalog.json?v=3").then(response => {
    if (!response.ok) throw new Error("Catalogue unavailable");
    return response.json();
  }).then(data => {
    if (!data.types) throw new Error("Invalid catalogue");
    catalog = data;
    initialize();
    loadStatus.hidden = true;
  }).catch(() => {
    catalog = null;
    byDimensions = true;
    initialize();
    loadStatus.textContent = "Сортамент недоступен. Ручной ввод работает.";
  });
})();
