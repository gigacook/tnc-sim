/* ==========================================================================
 * TNC 426 simulator  --  coolant-rules.js
 * Coolant right and wrong (P3 part 6c), as a rule table with a source on every row. Pure: node tests call it, the
 * browser plugin (coolant.js) and the zones (zones.js) read it. No three.js, no DOM.
 *
 * The five kinds (P3 part 6a): flood, through the tool, mist (a few ml of oil per hour), air, dry.
 *
 * The rule is Sandvik Coromant's (https://www.sandvik.coromant.com/en-us/knowledge/milling/dry-milling-or-with-cutting-fluid):
 * "Rough milling operations should always be run dry": milling is intermittent, the edge swings between hot (~1000 °C)
 * and cold, and cutting fluid makes the swing worse, so the edge cracks ("The hotter the cutting zone is, the more
 * unsuitable the use of cutting fluid becomes"). The exceptions, where cutting fluid should be used: finishing
 * stainless steel and aluminium (smearing), heat-resistant alloys at low cutting speed (lubricate and cool), cast iron
 * (dust) and thin walls (distortion). "If milling has to be performed wet, cutting fluid should be applied copiously."
 * Micro-lubrication is compressed air with "a few ml of oil per hour" that helps clear chips from deep cavities.
 * One row (fine dry titanium chips can burn) comes from a shop's guide, named as such (P3 part 4e).
 *
 * The answer feeds the zones of P3 part 4e: a NEVER FINE row turns the zone NEVER FINE with its reason, a row the
 * sources do not cover turns a FINE zone UNKNOWN and names what would settle it ("no data here"). Never a guess as a
 * fact: two numbers here are PLACEHOLDERS, not from any source, and every answer that leans on one says so:
 *   - where "low cutting speed" ends for a heat-resistant alloy (Sandvik gives no number): PH.hrsa below; between the
 *     two numbers the answer is UNKNOWN;
 *   - when a cut counts as finishing (Sandvik does not define it): ap <= 0.5 mm or ae <= 0.1 D (PH.finish). The card
 *     lets the user set rough or finish by hand instead.
 * Exposes TNC_COOLANT_RULES.
 * ========================================================================== */
var TNC_COOLANT_RULES = (function () {
  'use strict';

  var KINDS = ['flood', 'through', 'mist', 'air', 'dry'];
  var WET = { flood: 1, through: 1 };               // cutting fluid, copiously
  var AIRY = { mist: 1, air: 1 };                  // compressed air, with or without a few ml of oil per hour
  var GROUP = { aluminium: 'al', aerospace: 'al', brass: 'brass', steel: 'steel', ground: 'steel', stainless: 'stainless',
    'cast-iron': 'iron', cast: 'iron', titanium: 'ti', turbine: 'ni' };
  var HRSA = { ti: 1, ni: 1 };

  var SRC = {
    sandvik: { name: 'Sandvik Coromant, Dry milling or with cutting fluid', url: 'https://www.sandvik.coromant.com/en-us/knowledge/milling/dry-milling-or-with-cutting-fluid' },
    boze: { name: "Boze Metal, titanium chip control and fire prevention (a shop's guide, one source)", url: 'https://cnc.bozemetal.com/blog/titanium-chip-control-fire-prevention-cnc-machining/' }
  };
  /* PLACEHOLDERS (no source): see the header. vc in m/min: at or under lo counts as low speed, at or over hi as not low. */
  var PH = {
    hrsa: { ti: { lo: 45, hi: 90 }, ni: { lo: 25, hi: 50 } },
    finish: { ap: 0.5, ae: 0.1 }
  };

  /* The table. First match wins. when(c) reads c = {group, kind, op, thin, speed, switching}.
     zone: fine | never | unknown. src: the row's source (null = no source covers it: the answer is UNKNOWN). */
  var any = function () { return true; };
  var ROWS = [
    { id: 'material', zone: 'unknown', src: null, when: function (c) { return !c.group; },
      text: 'No coolant row for this material.', need: 'a sourced coolant row for this material' },
    { id: 'op', zone: 'unknown', src: null, when: function (c) { return !c.op; },
      text: 'Rough or finish is not known for this cut.', need: 'a measured cut (rough or finish)' },
    { id: 'switch', zone: 'never', src: 'sandvik', when: function (c) { return c.switching && c.op === 'rough'; },
      text: 'Coolant switched on and off in hot rough milling: the edge swings between hot (about 1000 °C) and cold and cracks.',
      quote: 'This causes the temperatures generated at the cutting edge to constantly fluctuate between various levels of hot (~1000°C) and cold.' },
    { id: 'thin-wet', zone: 'fine', src: 'sandvik', when: function (c) { return c.thin && WET[c.kind]; },
      text: 'Thin walls with plenty of cutting fluid: it keeps the part from distorting.',
      quote: 'Milling of thin-walled components – to prevent geometrical distortion' },
    { id: 'thin-dry', zone: 'never', src: 'sandvik', when: function (c) { return c.thin && c.kind === 'dry'; },
      text: 'Thin walls cut dry: the heat distorts the part. Cutting fluid should be used.',
      quote: 'Milling of thin-walled components – to prevent geometrical distortion' },
    { id: 'thin-airy', zone: 'unknown', src: null, when: function (c) { return c.thin && AIRY[c.kind]; },
      text: 'Thin walls with air or oil mist: the source asks for cutting fluid and says nothing of air or mist.',
      need: 'a source on air or oil mist for thin walls' },
    { id: 'iron-wet', zone: 'fine', src: 'sandvik', when: function (c) { return c.group === 'iron' && WET[c.kind]; },
      text: 'Cast iron with plenty of cutting fluid: it damps and flushes away the dust.',
      quote: 'Milling in cast iron – to dampen and flush away dust for environmental, health and component quality reasons' },
    { id: 'iron-dry', zone: 'never', src: 'sandvik', when: function (c) { return c.group === 'iron' && c.kind === 'dry'; },
      text: 'Cast iron cut dry: nothing damps or flushes away the dust (health, part quality).',
      quote: 'Milling in cast iron – to dampen and flush away dust for environmental, health and component quality reasons' },
    { id: 'iron-airy', zone: 'unknown', src: null, when: function (c) { return c.group === 'iron' && AIRY[c.kind]; },
      text: 'Cast iron with air or oil mist: the source asks for cutting fluid against the dust and says nothing of air or mist.',
      need: 'a source on air or oil mist against cast-iron dust' },
    { id: 'hrsa-speed', zone: 'unknown', src: null, when: function (c) { return HRSA[c.group] && !c.speed; },
      text: 'Heat-resistant alloy: the cutting speed is not known here.', need: 'the cutting speed' },
    { id: 'hrsa-band', zone: 'unknown', src: null, when: function (c) { return HRSA[c.group] && c.speed === 'band'; },
      text: "Heat-resistant alloy between low and high speed: the source names low speed but gives no number for it.",
      need: "where low cutting speed ends for this alloy (the source gives no number)" },
    { id: 'hrsa-low-wet', zone: 'fine', src: 'sandvik', ph: 'hrsa', when: function (c) { return HRSA[c.group] && c.speed === 'low' && WET[c.kind]; },
      text: 'Heat-resistant alloy at low speed with plenty of cutting fluid: it lubricates and cools the part.',
      quote: 'Milling of heat resistant alloys at low cutting speeds – to lubricate and to cool down the component' },
    { id: 'hrsa-low-dry', zone: 'never', src: 'sandvik', ph: 'hrsa', when: function (c) { return HRSA[c.group] && c.speed === 'low' && c.kind === 'dry'; },
      text: 'Heat-resistant alloy at low speed cut dry: nothing lubricates or cools the part.',
      quote: 'Milling of heat resistant alloys at low cutting speeds – to lubricate and to cool down the component' },
    { id: 'hrsa-low-airy', zone: 'unknown', src: null, ph: 'hrsa', when: function (c) { return HRSA[c.group] && c.speed === 'low' && AIRY[c.kind]; },
      text: 'Heat-resistant alloy at low speed with air or oil mist: the source asks for cutting fluid and says nothing of air or mist.',
      need: 'a source on air or oil mist for heat-resistant alloys at low speed' },
    { id: 'ti-fines', zone: 'never', src: 'boze', when: function (c) { return c.group === 'ti' && c.op === 'finish' && (c.kind === 'dry' || c.kind === 'air'); },
      text: 'Titanium finished dry: the fine chips can catch fire.',
      quote: 'If the chip is small enough and hot enough, the surface oxidizes rapidly in an exothermic reaction — the chip burns.' },
    { id: 'finish-wet', zone: 'fine', src: 'sandvik', when: function (c) { return c.op === 'finish' && (c.group === 'stainless' || c.group === 'al') && WET[c.kind]; },
      text: 'Finishing stainless or aluminium with plenty of cutting fluid: it stops metal smearing into the surface.',
      quote: 'Finishing of stainless steel and aluminium – to prevent smearing of metal particles into the surface texture' },
    { id: 'finish-smear', zone: 'never', src: 'sandvik', when: function (c) { return c.op === 'finish' && (c.group === 'stainless' || c.group === 'al') && c.kind === 'dry'; },
      text: 'Finishing stainless or aluminium dry: metal particles smear into the surface.',
      quote: 'Finishing of stainless steel and aluminium – to prevent smearing of metal particles into the surface texture' },
    { id: 'finish-airy', zone: 'unknown', src: null, when: function (c) { return c.op === 'finish' && (c.group === 'stainless' || c.group === 'al') && AIRY[c.kind]; },
      text: 'Finishing stainless or aluminium with air or oil mist: the source asks for cutting fluid and says nothing of air or mist.',
      need: 'a source on air or oil mist against smearing' },
    { id: 'rough-wet', zone: 'never', src: 'sandvik', when: function (c) { return c.op === 'rough' && WET[c.kind]; },
      text: 'Rough milling with cutting fluid: the edge swings between hot and cold and cracks. Rough milling runs dry.',
      quote: 'Rough milling operations should always be run dry.' },
    { id: 'rough-dry', zone: 'fine', src: 'sandvik', when: function (c) { return c.op === 'rough' && c.kind === 'dry'; },
      text: 'Rough milling dry: the edge lasts longest.',
      quote: 'Dry milling extends the life of the cutting edge.' },
    { id: 'rough-airy', zone: 'fine', src: 'sandvik', when: function (c) { return c.op === 'rough' && AIRY[c.kind]; },
      text: 'Rough milling with air or oil mist (a few ml of oil per hour): it runs as dry, the air helps clear the chips.',
      quote: 'Micro-lubrication systems i.e. compressed air with a small amount of special oil, can be applied to assist chip evacuation' },
    { id: 'finish-dry', zone: 'fine', src: 'sandvik', when: function (c) { return c.op === 'finish' && (c.kind === 'dry' || AIRY[c.kind]); },
      text: 'Finishing dry: dry milling extends the life of the edge.',
      quote: 'Dry milling extends the life of the cutting edge.' },
    { id: 'finish-fluid', zone: 'unknown', src: 'sandvik', when: function (c) { return c.op === 'finish' && WET[c.kind]; },
      text: 'Finishing with cutting fluid: it costs less tool life than in roughing; the source does not say how much.',
      need: 'how much tool life cutting fluid costs in finishing (the source says less than in roughing)',
      quote: 'In finishing operations, the application of cutting fluid will not reduce the tool life as much as in roughing' },
    { id: 'none', zone: 'unknown', src: null, when: any, text: 'No coolant row covers this.', need: 'a sourced coolant row for this cut' }
  ];

  function group(material) { return GROUP[material] || null; }
  /* rough or finish from the measured cut {d, ae, ap}: PLACEHOLDER rule (PH.finish), not from a source */
  function op(m) {
    if (!m || !(m.ap > 0) || !(m.d > 0)) return null;
    return (m.ap <= PH.finish.ap || (m.ae > 0 && m.ae <= PH.finish.ae * m.d)) ? 'finish' : 'rough';
  }
  /* low speed for a heat-resistant alloy: PLACEHOLDER numbers (PH.hrsa) */
  function speed(g, vc) {
    if (!HRSA[g]) return 'n/a';
    if (vc == null || !isFinite(vc) || vc <= 0) return null;
    var p = PH.hrsa[g]; return vc <= p.lo ? 'low' : vc >= p.hi ? 'high' : 'band';
  }

  /* o = {material, kind, op ('rough'|'finish'|null), thin, switching, vc (m/min) or speed} -> the verdict */
  function verdict(o) {
    o = o || {};
    var g = group(o.material), kind = KINDS.indexOf(o.kind) >= 0 ? o.kind : 'dry';
    var c = { group: g, kind: kind, op: o.op || null, thin: !!o.thin, switching: !!o.switching,
      speed: o.speed !== undefined ? o.speed : speed(g, o.vc) };
    var i, r;
    for (i = 0; i < ROWS.length; i++) if (ROWS[i].when(c)) { r = ROWS[i]; break; }
    var ph = [];
    if (r.ph === 'hrsa' || r.id === 'hrsa-band') ph.push('hrsa');
    if (o.opAuto && c.op) ph.push('finish');
    return { zone: r.zone, id: r.id, text: r.text, need: r.need || null, quote: r.quote || null,
      src: r.src ? SRC[r.src] : null, placeholders: ph, kind: kind, group: g, op: c.op, speed: c.speed };
  }

  /* fold the coolant verdict into the engine's zone answer (P3 part 4e): NEVER FINE wins, a FINE zone the coolant rows
     do not cover turns UNKNOWN. A stall or a snapped tool stays as it is. Returns a new object; r is not changed. */
  function fold(r, v) {
    if (!r || !v) return r;
    var out = {}, k;
    for (k in r) if (Object.prototype.hasOwnProperty.call(r, k)) out[k] = r[k];
    out.checks = (r.checks || []).slice();
    out.checks.push({ what: 'coolant', state: v.zone === 'never' ? 'over' : v.zone === 'fine' ? 'ok' : 'unknown', why: v.id, need: v.need });
    out.coolant = v;
    if (v.zone === 'never') out.zone = 'never';
    else if (v.zone === 'unknown' && out.zone === 'fine') out.zone = 'unknown';
    return out;
  }

  /* the plain line (English is the key; sv and sr below) */
  var KIND = { flood: 'Flood', through: 'Through the tool', mist: 'Oil mist', air: 'Air', dry: 'Dry' };
  var TX = {
    sv: {
      'Flood': 'Flödning', 'Through the tool': 'Genom verktyget', 'Oil mist': 'Oljedimma', 'Air': 'Luft', 'Dry': 'Torrt',
      'Source': 'Källa', 'placeholder': 'platshållare, inte från en källa',
      'No coolant row for this material.': 'Ingen kylrad för det här materialet.',
      'Rough or finish is not known for this cut.': 'Grov eller finbearbetning är okänt för det här skäret.',
      'Coolant switched on and off in hot rough milling: the edge swings between hot (about 1000 °C) and cold and cracks.': 'Kylvätska av och på i het grovfräsning: eggen svänger mellan het (cirka 1000 °C) och kall och spricker.',
      'Thin walls with plenty of cutting fluid: it keeps the part from distorting.': 'Tunna väggar med rikligt med skärvätska: den hindrar detaljen från att slå sig.',
      'Thin walls cut dry: the heat distorts the part. Cutting fluid should be used.': 'Tunna väggar torrt: värmen slår detaljen. Skärvätska bör användas.',
      'Thin walls with air or oil mist: the source asks for cutting fluid and says nothing of air or mist.': 'Tunna väggar med luft eller oljedimma: källan kräver skärvätska och säger inget om luft eller dimma.',
      'Cast iron with plenty of cutting fluid: it damps and flushes away the dust.': 'Gjutjärn med rikligt med skärvätska: den dämpar och spolar bort dammet.',
      'Cast iron cut dry: nothing damps or flushes away the dust (health, part quality).': 'Gjutjärn torrt: inget dämpar eller spolar bort dammet (hälsa, detaljkvalitet).',
      'Cast iron with air or oil mist: the source asks for cutting fluid against the dust and says nothing of air or mist.': 'Gjutjärn med luft eller oljedimma: källan kräver skärvätska mot dammet och säger inget om luft eller dimma.',
      'Heat-resistant alloy: the cutting speed is not known here.': 'Värmebeständig legering: skärhastigheten är okänd här.',
      'Heat-resistant alloy between low and high speed: the source names low speed but gives no number for it.': 'Värmebeständig legering mellan låg och hög hastighet: källan nämner låg hastighet men ger inget tal.',
      'Heat-resistant alloy at low speed with plenty of cutting fluid: it lubricates and cools the part.': 'Värmebeständig legering i låg hastighet med rikligt med skärvätska: den smörjer och kyler detaljen.',
      'Heat-resistant alloy at low speed cut dry: nothing lubricates or cools the part.': 'Värmebeständig legering i låg hastighet torrt: inget smörjer eller kyler detaljen.',
      'Heat-resistant alloy at low speed with air or oil mist: the source asks for cutting fluid and says nothing of air or mist.': 'Värmebeständig legering i låg hastighet med luft eller oljedimma: källan kräver skärvätska och säger inget om luft eller dimma.',
      'Titanium finished dry: the fine chips can catch fire.': 'Titan finbearbetat torrt: de fina spånorna kan börja brinna.',
      'Finishing stainless or aluminium with plenty of cutting fluid: it stops metal smearing into the surface.': 'Finbearbetning av rostfritt eller aluminium med rikligt med skärvätska: den hindrar metall från att smetas in i ytan.',
      'Finishing stainless or aluminium dry: metal particles smear into the surface.': 'Finbearbetning av rostfritt eller aluminium torrt: metallpartiklar smetas in i ytan.',
      'Finishing stainless or aluminium with air or oil mist: the source asks for cutting fluid and says nothing of air or mist.': 'Finbearbetning av rostfritt eller aluminium med luft eller oljedimma: källan kräver skärvätska och säger inget om luft eller dimma.',
      'Rough milling with cutting fluid: the edge swings between hot and cold and cracks. Rough milling runs dry.': 'Grovfräsning med skärvätska: eggen svänger mellan het och kall och spricker. Grovfräsning går torrt.',
      'Rough milling dry: the edge lasts longest.': 'Grovfräsning torrt: eggen håller längst.',
      'Rough milling with air or oil mist (a few ml of oil per hour): it runs as dry, the air helps clear the chips.': 'Grovfräsning med luft eller oljedimma (några ml olja i timmen): går som torrt, luften hjälper till att få bort spånorna.',
      'Finishing dry: dry milling extends the life of the edge.': 'Finbearbetning torrt: torrfräsning förlänger eggens livslängd.',
      'Finishing with cutting fluid: it costs less tool life than in roughing; the source does not say how much.': 'Finbearbetning med skärvätska: kostar mindre verktygsliv än vid grovbearbetning; källan säger inte hur mycket.',
      'No coolant row covers this.': 'Ingen kylrad täcker detta.'
    },
    sr: {
      'Flood': 'Obilno hlađenje', 'Through the tool': 'Kroz alat', 'Oil mist': 'Uljna magla', 'Air': 'Vazduh', 'Dry': 'Suvo',
      'Source': 'Izvor', 'placeholder': 'privremena vrednost, nije iz izvora',
      'Rough milling with cutting fluid: the edge swings between hot and cold and cracks. Rough milling runs dry.': 'Grubo glodanje sa tečnošću: sečivo se smenjuje između vrućeg i hladnog i puca. Grubo glodanje ide suvo.',
      'Rough milling dry: the edge lasts longest.': 'Grubo glodanje suvo: sečivo traje najduže.',
      'Coolant switched on and off in hot rough milling: the edge swings between hot (about 1000 °C) and cold and cracks.': 'Hlađenje uključeno i isključeno u vrućem grubom glodanju: sečivo se smenjuje između vrućeg (oko 1000 °C) i hladnog i puca.',
      'Finishing stainless or aluminium dry: metal particles smear into the surface.': 'Fino glodanje nerđajućeg čelika ili aluminijuma suvo: čestice metala se razmazuju u površinu.',
      'Cast iron cut dry: nothing damps or flushes away the dust (health, part quality).': 'Liveno gvožđe suvo: ništa ne vezuje i ne ispira prašinu (zdravlje, kvalitet dela).'
    }
  };
  function tr(s, lang) { var t = TX[lang]; return t && t[s] ? t[s] : s; }
  /* v -> "Flood: <the row's text> Source: <name>." plus the placeholder note when the answer leans on one */
  function say(v, lang) {
    if (!v) return '';
    var s = tr(KIND[v.kind] || v.kind, lang) + ': ' + tr(v.text, lang);
    if (v.src) s += ' ' + tr('Source', lang) + ': ' + v.src.name + '.';
    if (v.placeholders && v.placeholders.length) s += ' (' + v.placeholders.map(function (p) { return p === 'hrsa' ? 'low speed ≤ ' + (PH.hrsa[v.group] ? PH.hrsa[v.group].lo : '?') + ' m/min' : 'rough or finish by a rule of thumb (finish: ap ≤ ' + PH.finish.ap + ' mm or ae ≤ ' + PH.finish.ae + ' D)'; }).join('; ') + ': ' + tr('placeholder', lang) + ')';
    return s;
  }

  return { KINDS: KINDS, ROWS: ROWS, SRC: SRC, PH: PH, WET: WET, AIRY: AIRY, group: group, op: op, speed: speed, verdict: verdict, fold: fold, say: say, kindName: function (k, lang) { return tr(KIND[k] || k, lang); } };
})();
if (typeof module !== 'undefined') module.exports = TNC_COOLANT_RULES;
