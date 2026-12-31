/* ============================================================
   TNC_SEND — send in a program or a machine: the text of the two GitHub forms (.github/ISSUE_TEMPLATE/program.yml and
   machine.yml), filled in from what is on the control. The page has no server: nothing leaves it until the operator presses the
   button, and then a new tab opens on GitHub with the form, where the last word is their own Submit.
   Comment lines and the program's name often hold a customer or a part, so they are left out unless the operator says otherwise.
   No DOM (tests/send.js runs it in Node); the buttons are drawn by ui.js (Settings, Machine and tools).
   ============================================================ */
var TNC_SEND = (function () {
  'use strict';
  var URL_ = 'https://github.com/gigacook/tnc-sim/issues/new', MAX = 7000;   // GitHub refuses an address over about 8,000 characters

  /* a program without its comments, structure lines and name. The text after ";" on a cycle parameter (Q200=2 ;SET-UP CLEARANCE)
     is the control's own and stays when it is only capitals the control writes. */
  function clean(text) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (l) {
      var body = l.replace(/^\s*\d+\s+/, ''), m = /^\s*(BEGIN|END)\s+PGM\s+(.+?)\s+(MM|INCH)\s*$/i.exec(body);
      if (/^\s*(;|\*)/.test(body)) return;
      if (m) l = l.replace(m[2], 'PROGRAM');
      else if (!/^\s*Q\d+\s*=.*;[A-Z0-9 .,\/()&-]*$/.test(body)) l = l.replace(/\s*;.*$/, '');
      out.push(l);
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function form(template, fields) {
    return URL_ + '?template=' + template + Object.keys(fields).map(function (k) { return fields[k] ? '&' + k + '=' + encodeURIComponent(fields[k]) : ''; }).join('');
  }
  function toolLines(tools) {
    return (tools || []).map(function (t) { return 'T' + t.t + '  ' + (t.name || '') + '  L ' + t.l + '  R ' + t.r; }).join('\n');
  }
  /* o: { text, control, tools, keep } -> { url, file } ; file: the text to save when it is too long for an address */
  function program(o) {
    var text = o.keep ? String(o.text || '') : clean(o.text), used = {};
    text.replace(/TOOL\s+CALL\s+(\d+)/gi, function (m, n) { used[n] = 1; return m; });
    var f = { control: o.control, tools: toolLines((o.tools || []).filter(function (t) { return used[t.t]; })), program: text }, url = form('program.yml', f);
    if (url.length <= MAX) return { url: url, file: null, text: text };
    f.program = ''; f.tools = f.tools.slice(0, 1500);
    return { url: form('program.yml', f), file: text, text: text };
  }
  /* o: { control, cfg (a machine of machines.js, or null), tools } */
  function machine(o) {
    var c = o.cfg || {}, lim = c.limits || {}, rap = c.rapid || {};
    var f = { control: o.control, tools: toolLines(o.tools).slice(0, 3000),
      axes: Object.keys(lim).map(function (a) { return a + ' ' + lim[a][0] + ' to ' + lim[a][1] + (rap[a.toLowerCase()] ? ', ' + rap[a.toLowerCase()] : ''); }).join('\n') };
    return { url: form('machine.yml', f), file: null };
  }
  return { clean: clean, program: program, machine: machine, MAX: MAX };
})();
if (typeof module !== 'undefined') module.exports = TNC_SEND;
