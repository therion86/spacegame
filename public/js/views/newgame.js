// Neues Spiel: Zivilisation konfigurieren und Heimatplanet frei wählen.
import { api } from '../core/api.js';
import { h, clear, toast } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { num, signedPct, kelvinToC } from '../core/format.js';
import { navigate, state } from '../core/router.js';
import { flagSvg, flagSymbols, icon } from '../ui/icons.js';
import { GalaxyMap, SectorMap } from '../render/maps.js';
import { SystemView } from '../ui/systemView.js';
import { PlanetView } from '../render/planet.js';
import { planetFacts, depositsBlock, habitabilityBlock, speciesNotes } from '../ui/planetInfo.js';

const PALETTE = ['#9fc8ff', '#5cc8e8', '#2ecc71', '#a678ff', '#d4a017', '#c0392b', '#e67e22', '#e8eef6', '#1b2631', '#b08d57', '#7a4b1c', '#11151c', '#d7dbe4', '#ff6f91', '#4aa3ff', '#7fd6a8'];

function stepsBar(active) {
  const names = ['Zivilisation', 'Galaxie', 'Sektor', 'Sonnensystem', 'Heimatplanet'];
  return h('div', { class: 'steps' }, names.map((n, i) => h('div', { class: 'step' + (i === active ? ' active' : i < active ? ' done' : '') }, `${i + 1} ${n}`)));
}

export async function renderNewGame(root) {
  const meta = state.meta;
  const speciesIds = Object.keys(meta.species);
  const form = {
    name: 'Neues Imperium', empire_name: '', species_id: speciesIds[0], ai_difficulty: 'normal', speed: 1, seed: '',
    color_primary: meta.species[speciesIds[0]].colors.primary, color_secondary: meta.species[speciesIds[0]].colors.secondary,
    flag: { symbol: 'star', pattern: 'solid' },
  };

  const detail = h('div', { class: 'panel' });
  const flagBox = h('div', { class: 'flag-preview' });
  const speciesGrid = h('div', { class: 'species-grid' });
  const updateFlag = () => { flagBox.innerHTML = flagSvg(form.flag, form.color_primary, form.color_secondary); };

  const renderDetail = () => {
    const s = meta.species[form.species_id];
    detail.replaceChildren(
      h('div', { class: 'panel-head' }, 'Spezies'),
      h('div', { class: 'panel-body stack' },
        h('div', { class: 'h2', style: { color: s.colors.primary } }, s.name),
        h('div', { class: 'dim' }, s.summary),
        h('div', { class: 'lore' }, s.lore),
        h('div', { class: 'label' }, 'Modifikatoren'),
        h('div', { class: 'mods' }, Object.entries(s.modifiers).map(([k, v]) => h('span', { class: 'mod' + ((v < 0) !== ['energy_demand', 'fleet_upkeep', 'ship_cost', 'food_need', 'trade_fees'].includes(k) ? ' neg' : '') }, `${t('modifiers.' + k)} ${k === 'food_need' && v <= -1 ? 'entfällt' : signedPct(v)}`))),
        h('div', { class: 'label' }, 'Bevorzugte Welten'),
        h('div', { class: 'dim', style: { fontSize: '0.86rem' } }, Object.entries(s.habitability).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${t('planetTypes.' + k)} ${v} %`).join(' · ')),
        h('div', { class: 'faint', style: { fontSize: '0.82rem' } }, `Temperatur ${kelvinToC(s.temperature_range[0])}–${kelvinToC(s.temperature_range[1])} °C · Gravitation ${s.gravity_range[0]}–${s.gravity_range[1]} g`),
        h('div', { class: 'label' }, 'Designsprache'), h('div', { class: 'dim', style: { fontSize: '0.86rem' } }, s.design),
        h('div', { class: 'label' }, 'Besonderheiten (spätere Phasen)'),
        h('div', { class: 'faint', style: { fontSize: '0.82rem' } }, `Gebäude: ${s.special_buildings.join(', ')}`),
        h('div', { class: 'faint', style: { fontSize: '0.82rem' } }, `Schiffe: ${s.special_ships.join(', ')}`),
        h('div', { class: 'faint', style: { fontSize: '0.82rem' } }, `Stationsmodule: ${s.special_modules.join(', ')}`),
        h('div', { class: 'faint', style: { fontSize: '0.82rem' } }, `Diplomatie: ${s.diplomacy}`)));
  };

  const renderSpecies = () => {
    speciesGrid.replaceChildren(...speciesIds.map((id) => {
      const s = meta.species[id];
      return h('div', {
        class: 'species-card' + (form.species_id === id ? ' selected' : ''), style: { '--sp': s.colors.primary },
        onclick: () => {
          form.species_id = id;
          form.color_primary = s.colors.primary;
          form.color_secondary = s.colors.secondary;
          renderSpecies(); renderDetail(); updateFlag(); renderSwatches();
        },
      },
      h('div', { class: 'sp-emblem', html: `<svg viewBox="0 0 100 100" fill="${s.colors.primary}">${Object.values(flagSymbols)[speciesIds.indexOf(id) % 10]}</svg>` }),
      h('div', { class: 'sp-name', style: { color: s.colors.primary } }, s.name),
      h('div', { class: 'sp-summary' }, s.summary),
      h('div', { class: 'mods' }, Object.entries(s.modifiers).slice(0, 4).map(([k, v]) => h('span', { class: 'mod' + ((v < 0) !== ['energy_demand', 'fleet_upkeep', 'ship_cost', 'food_need', 'trade_fees'].includes(k) ? ' neg' : '') }, `${t('modifiers.' + k)} ${k === 'food_need' && v <= -1 ? 'entfällt' : signedPct(v)}`))));
    }));
  };

  const sw1 = h('div', { class: 'swatches' });
  const sw2 = h('div', { class: 'swatches' });
  const renderSwatches = () => {
    const mk = (target, key) => target.replaceChildren(...PALETTE.map((c) => h('button', { class: form[key] === c ? 'sel' : '', style: { background: c }, title: c, onclick: () => { form[key] = c; renderSwatches(); updateFlag(); } })));
    mk(sw1, 'color_primary');
    mk(sw2, 'color_secondary');
  };

  const seg = (options, key, labelFn) => {
    const el = h('div', { class: 'seg' });
    const draw = () => el.replaceChildren(...options.map((o) => h('button', { class: form[key] === o ? 'sel' : '', onclick: () => { form[key] = o; draw(); } }, labelFn(o))));
    draw();
    return el;
  };
  const input = (key, attrs = {}) => h('input', { class: 'input', value: form[key], oninput: (e) => { form[key] = e.target.value; }, ...attrs });
  const symbolSel = h('select', { class: 'input', onchange: (e) => { form.flag.symbol = e.target.value; updateFlag(); } }, meta.flag_symbols.map((s) => h('option', { value: s }, s)));
  const patternSel = h('select', { class: 'input', onchange: (e) => { form.flag.pattern = e.target.value; updateFlag(); } }, meta.flag_patterns.map((s) => h('option', { value: s }, s)));
  const seedInput = input('seed', { placeholder: 'leer = zufällig, Zahl oder Text' });

  const submit = h('button', { class: 'btn primary' }, 'Universum erzeugen', h('span', { class: 'icon', html: icon('galaxy') }));
  submit.addEventListener('click', async () => {
    submit.disabled = true;
    try {
      const { world } = await api.createWorld({ ...form, speed: Number(form.speed) });
      navigate(`#/setup/${world.id}`);
    } catch (e) {
      toast('Eingabe prüfen', e.message, 'error');
      submit.disabled = false;
    }
  });

  root.append(h('div', { class: 'wizard' },
    h('div', { class: 'wizard-head' }, h('button', { class: 'btn ghost small', onclick: () => navigate('#/') }, h('span', { class: 'icon', html: icon('back') }), 'Menü'), stepsBar(0)),
    h('div', { class: 'wizard-body' },
      h('div', { class: 'setup-form' },
        h('div', { class: 'stack', style: { gap: '18px', alignContent: 'start' } },
          h('div', { class: 'grid2' },
            h('label', { class: 'field' }, h('span', {}, 'Spielstand'), input('name', { maxlength: 40 })),
            h('label', { class: 'field' }, h('span', {}, 'Name des Imperiums'), input('empire_name', { maxlength: 40, placeholder: 'z. B. Union von Kepler' }))),
          h('div', { class: 'label' }, 'Spezies wählen'),
          speciesGrid,
          h('div', { class: 'grid2' },
            h('div', { class: 'stack' },
              h('div', { class: 'label' }, 'Flagge & Imperiumsfarben'),
              h('div', { class: 'row', style: { alignItems: 'flex-start' } }, flagBox,
                h('div', { class: 'stack', style: { flex: 1 } }, h('label', { class: 'field' }, h('span', {}, 'Symbol'), symbolSel), h('label', { class: 'field' }, h('span', {}, 'Muster'), patternSel))),
              h('div', { class: 'faint' }, 'Primärfarbe'), sw1, h('div', { class: 'faint' }, 'Sekundärfarbe'), sw2),
            h('div', { class: 'stack' },
              h('label', { class: 'field' }, h('span', {}, 'KI-Schwierigkeit'), seg(meta.ai_difficulties, 'ai_difficulty', (d) => t('difficulty.' + d))),
              h('div', { class: 'faint', style: { fontSize: '0.8rem' } }, 'KI-Imperien folgen in Phase 4; die Einstellung wird bereits gespeichert.'),
              h('label', { class: 'field' }, h('span', {}, 'Spielgeschwindigkeit'), seg(meta.speeds, 'speed', (s) => s + 'x')),
              h('div', { class: 'faint', style: { fontSize: '0.8rem' } }, '1x = Echtzeit. Die Welt läuft serverseitig weiter, auch wenn der Browser geschlossen ist.'),
              h('label', { class: 'field' }, h('span', {}, 'Universums-Seed'), h('div', { class: 'row' }, seedInput,
                h('button', { class: 'btn small', onclick: () => { form.seed = String(Math.floor(Math.random() * 2147483646) + 1); seedInput.value = form.seed; } }, 'Zufall')))))),
        detail)),
    h('div', { class: 'wizard-foot' }, h('div', { class: 'faint' }, 'Gleicher Seed erzeugt stets dasselbe Universum.'), submit)));

  renderSpecies(); renderDetail(); renderSwatches(); updateFlag();
  return { dispose() {} };
}

// --------------------------------------------------------------------------------------------
// Heimatplanetenwahl (Welt im Status "setup")

export async function renderSetup(root, worldId) {
  const { world } = await api.world(worldId);
  if (world.status !== 'setup') { navigate(`#/w/${worldId}/overview`); return { dispose() {} }; }
  const meta = state.meta;
  const species = meta.species[world.empire.species_id];
  const st = { galaxy: 1, sector: null, system: null, body: null, galaxies: [], step: 1 };

  const steps = h('div', {});
  const list = h('div', { class: 'explorer-list' });
  const main = h('div', { class: 'explorer-main' });
  const side = h('div', { class: 'explorer-side' });
  const hud = h('div', { class: 'map-hud' });
  const ctrl = h('div', { class: 'map-controls' });
  const legend = h('div', { class: 'map-legend' });
  let galaxyMap = null, sectorMap = null, systemView = null, preview = null;

  const disposeMain = () => {
    galaxyMap?.dispose(); sectorMap?.dispose(); systemView?.dispose();
    galaxyMap = sectorMap = systemView = null;
    main.replaceChildren(hud, ctrl, legend);
  };
  const setStep = (n) => { st.step = n; steps.replaceChildren(stepsBar(n)); };

  const randomStart = h('button', { class: 'btn small', onclick: async () => {
    randomStart.disabled = true;
    try {
      const g = await api.galaxy(worldId, st.galaxy);
      const candidates = g.counts.map((c, i) => [c, i]).filter(([c]) => c >= 6).map(([, i]) => i);
      for (let tries = 0; tries < 20 && candidates.length; tries++) {
        const sec = candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0];
        const s = await api.sector(worldId, st.galaxy, sec);
        const sys = s.systems.filter((x) => x.suitable_count > 0);
        if (sys.length) {
          await openSector(sec, s);
          await openSystem(sys[0].coord);
          return;
        }
      }
      toast('Keine geeignete Welt gefunden', 'Bitte manuell weitersuchen oder eine andere Galaxie wählen.', 'error');
    } finally { randomStart.disabled = false; }
  } }, 'Geeigneten Startplatz vorschlagen');

  const renderSideIntro = () => {
    preview?.dispose(); preview = null;
    side.replaceChildren(h('div', { class: 'panel-head' }, 'Fernerkundung'), h('div', { class: 'panel-body stack' },
      h('div', { class: 'dim' }, `Wählen Sie frei einen unbesiedelten Planeten als Heimatwelt der ${species.name}.`),
      h('div', { class: 'faint', style: { fontSize: '0.84rem' } }, `Voraussetzung: Bewohnbarkeit ≥ ${meta.homeworld_min_habitability} % und mindestens ${meta.homeworld_min_fields} Gebäudefelder. Grün markierte Systeme enthalten geeignete Welten.`),
      h('div', { class: 'faint', style: { fontSize: '0.84rem' } }, 'Vor der Gründung steht eine vollständige Fernerkundung zur Verfügung. Danach gilt der Nebel des Krieges.'),
      randomStart));
  };

  // ---- Galaxien
  const openGalaxyList = async () => {
    setStep(1);
    if (!st.galaxies.length) st.galaxies = (await api.galaxies(worldId)).galaxies;
    list.replaceChildren(h('div', { class: 'panel-head' }, `Universum · Seed ${world.seed}`), ...st.galaxies.map((g) => h('div', {
      class: 'list-item' + (g.index === st.galaxy ? ' selected' : ''), onclick: () => { st.galaxy = g.index; openGalaxyList(); openGalaxy(); },
    }, h('div', { class: 'li-title' }, g.name), h('div', { class: 'mono faint' }, g.coord), h('div', { class: 'li-sub' }, `${t('galaxyTypes.' + g.type)} · ca. ${num(g.estimated_systems)} Systeme`))));
  };
  const openGalaxy = async () => {
    setStep(1);
    disposeMain();
    const data = await api.galaxy(worldId, st.galaxy);
    hud.replaceChildren(h('div', { class: 'h2' }, data.galaxy.name), h('div', { class: 'dim' }, `${t('galaxyTypes.' + data.galaxy.type)} · ${data.grid} × ${data.grid} Sektoren · 1 Sektor ≈ ${data.ly_per_sector} Lj`));
    ctrl.replaceChildren();
    legend.replaceChildren(h('span', {}, 'Mausrad: Zoom · Ziehen: Verschieben · Klick: Sektor öffnen'));
    galaxyMap = new GalaxyMap(main, { onSelect: (sec) => openSector(sec) });
    galaxyMap.set(data, st.sector);
    renderSideIntro();
  };

  // ---- Sektor
  const openSector = async (sec, preloaded = null) => {
    setStep(2);
    st.sector = sec;
    const s = preloaded || await api.sector(worldId, st.galaxy, sec);
    disposeMain();
    hud.replaceChildren(h('div', { class: 'h2' }, s.coord), h('div', { class: 'dim' }, `${s.systems.length} Sternsysteme · Dichte ${Math.round(s.density * 100)} %`));
    ctrl.replaceChildren(h('button', { class: 'btn small', onclick: () => openGalaxy() }, h('span', { class: 'icon', html: icon('back') }), 'Galaxie'));
    legend.replaceChildren(h('span', {}, h('i', { style: { border: '1.5px solid #5fd39a' } }), 'geeignete Welten'), h('span', {}, h('i', { style: { border: '1px solid #d9b45a' } }), 'besiedelt'));
    sectorMap = new SectorMap(main, { onSelect: (sys) => openSystem(sys.coord) });
    sectorMap.set(s);
    const sorted = [...s.systems].sort((a, b) => (b.suitable_count || 0) - (a.suitable_count || 0));
    list.replaceChildren(h('div', { class: 'panel-head' }, h('span', {}, s.coord), h('button', { class: 'btn small ghost', onclick: () => { openGalaxyList(); openGalaxy(); } }, 'Zurück')),
      ...sorted.map((x) => h('div', { class: 'list-item', onclick: () => openSystem(x.coord) },
        h('div', { class: 'li-title' }, x.name), h('div', { class: x.suitable_count ? 'ok' : 'faint' }, x.suitable_count ? `${x.suitable_count} geeignet` : '–'),
        h('div', { class: 'li-sub' }, `${t('starClasses.' + x.star.class)} · ${x.planet_count} Körper${x.binary ? ' · Doppelstern' : ''}${x.nebula ? ' · Nebel' : ''}`))));
    renderSideIntro();
  };

  // ---- System
  const openSystem = async (coord) => {
    setStep(3);
    st.system = await api.system(worldId, coord);
    disposeMain();
    const sys = st.system;
    hud.replaceChildren(h('div', { class: 'h2' }, sys.name), h('div', { class: 'dim' }, `${sys.coord} · ${t('starClasses.' + sys.star.class)}${sys.companion ? ' + Begleitstern' : ''}`));
    ctrl.replaceChildren(h('button', { class: 'btn small', onclick: () => openSector(st.sector ?? Number(coord.split('/')[1].slice(4))) }, h('span', { class: 'icon', html: icon('back') }), 'Sektor'));
    legend.replaceChildren(h('span', {}, h('i', { style: { background: '#5fd39a' } }), 'als Heimatwelt geeignet'), h('span', {}, `Nachbarn: ${sys.neighbours.slice(0, 3).map((n) => `${n.name} ${n.distance_ly} Lj`).join(' · ')}`));
    systemView = new SystemView(main, { onSelect: (b) => openBody(b) });
    systemView.set(sys);
    list.replaceChildren(h('div', { class: 'panel-head' }, h('span', {}, 'Himmelskörper'), h('button', { class: 'btn small ghost', onclick: () => openSector(st.sector) }, 'Zurück')),
      ...sys.bodies.map((b, i) => h('div', { class: 'list-item', onclick: () => { systemView.select(b.coord); openBody(b); } },
        h('div', { class: 'li-title' }, `P-${String(i + 1).padStart(2, '0')} ${t('planetTypes.' + b.type)}`),
        h('div', { class: b.homeworld_eligible ? 'ok' : 'faint' }, b.habitability ? `${b.habitability.score} %` : '–'),
        h('div', { class: 'li-sub' }, `${b.temperature != null ? kelvinToC(b.temperature) + ' °C' : ''}${b.fields ? ' · ' + b.fields + ' Felder' : ''}${b.owner ? ' · besiedelt' : ''}`))));
    const best = sys.bodies.find((b) => b.homeworld_eligible);
    if (best) { systemView.select(best.coord); openBody(best); } else renderSideIntro();
  };

  // ---- Planet
  const openBody = (b) => {
    setStep(4);
    st.body = b;
    preview?.dispose();
    const pv = h('div', { class: 'planet-preview' });
    const nameInput = h('input', { class: 'input', maxlength: 40, value: `Neu-${(st.system?.name || 'Terra').split(' ')[0]}` });
    const foundBtn = h('button', { class: 'btn primary', disabled: !b.homeworld_eligible }, 'Zivilisation hier gründen');
    foundBtn.addEventListener('click', async () => {
      foundBtn.disabled = true;
      try {
        const r = await api.found(worldId, b.coord, nameInput.value);
        toast('Zivilisation gegründet', `${world.empire.name} beginnt auf ${b.coord}.`, 'ok');
        navigate(`#/w/${worldId}/overview/${r.colony_id}`);
      } catch (e) {
        toast('Gründung nicht möglich', e.message, 'error');
        foundBtn.disabled = false;
      }
    });
    const notes = speciesNotes(b, species);
    side.replaceChildren(
      pv,
      h('div', { class: 'panel-body stack' },
        h('div', { class: 'row between' }, h('div', { class: 'h2' }, t('planetTypes.' + b.type)), h('span', { class: 'mono faint' }, b.coord)),
        b.colonizable ? [h('div', { class: 'label' }, `Bewohnbarkeit für ${species.short}`), habitabilityBlock(b.habitability)] : h('div', { class: 'warn' }, 'Nicht besiedelbar (spätere Nutzung über Stationen und Forschung).'),
        notes.length ? h('div', { class: 'stack', style: { gap: '4px' } }, notes.map(([c, n]) => h('div', { class: c, style: { fontSize: '0.84rem' } }, '• ' + n))) : null,
        planetFacts(b),
        h('div', { class: 'label' }, 'Rohstoffvorkommen'),
        depositsBlock(b.deposits, meta.resources),
        h('div', { class: 'label' }, 'Strategische Lage'),
        h('div', { class: 'dim', style: { fontSize: '0.84rem' } }, st.system.neighbours.map((n) => `${n.name} (${n.distance_ly} Lj, ${n.star_class})`).join(' · ') || 'Isoliert'),
        b.owner ? h('div', { class: 'warn' }, `Bereits besiedelt von ${b.owner.empire_name}`) : null,
        h('div', { class: 'sep' }),
        h('label', { class: 'field' }, h('span', {}, 'Name der Heimatkolonie'), nameInput),
        foundBtn,
        !b.homeworld_eligible ? h('div', { class: 'faint', style: { fontSize: '0.8rem' } }, `Als Heimatwelt ungeeignet (Bewohnbarkeit ≥ ${meta.homeworld_min_habitability} % und ≥ ${meta.homeworld_min_fields} Felder nötig).`) : h('div', { class: 'faint', style: { fontSize: '0.8rem' } }, 'Der erste besiedelte Planet wird zum dauerhaft geschützten Heimatplaneten.')));
    if (b.type !== 'asteroid_belt') {
      preview = new PlanetView(pv, { fill: 0.86 });
      preview.setPlanet(b);
      preview.start();
    }
  };

  root.append(h('div', { class: 'wizard' },
    h('div', { class: 'wizard-head' }, h('button', { class: 'btn ghost small', onclick: () => navigate('#/') }, h('span', { class: 'icon', html: icon('back') }), 'Menü'), steps,
      h('div', { class: 'faint', style: { marginLeft: 'auto' } }, `${world.empire.name} · ${species.name}`)),
    h('div', { class: 'wizard-body' }, h('div', { class: 'explorer' }, list, main, side)),
    h('div', { class: 'wizard-foot' }, h('div', { class: 'faint' }, 'Universum → Galaxie → Sektor → Sonnensystem → Himmelskörper'), h('div', { class: 'faint' }, `Generator v${world.generator_version}`))));

  await openGalaxyList();
  await openGalaxy();
  return {
    dispose() {
      galaxyMap?.dispose(); sectorMap?.dispose(); systemView?.dispose(); preview?.dispose();
    },
  };
}
