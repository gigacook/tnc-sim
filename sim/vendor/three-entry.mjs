/* Vendor bundle: three.js + the addons the simulator uses + three.quarks, exposed as the
   classic globals window.THREE and window.QUARKS so every module stays a plain script.
   Built by build.py with esbuild (root node_modules, `npm ci`) into .libcache/three-vendor-<ver>-<hash>.js.

   Only the parts that are used go into the page (153 kB less script than all of both libraries). build.py writes
   the lists in place of __NAMES__ and __QUARKS__: every THREE.<Name> that the simulator's own code (sim/, the
   modules of the page) writes and three.js exports, and every QUARKS.<Name> (in sim/fx.js also Q.<Name>, its
   short name there) that three.quarks exports. So the rule for that code is: three.js is always called THREE (as
   the global, as a parameter, as a field) and a part is always written THREE.<Name>. build.py refuses THREE[...]
   and THREE under another name, because a part reached that way would be undefined when no other line names it. */
import { __NAMES__ } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { __QUARKS__ } from 'three.quarks';

const THREE = { __NAMES__, OrbitControls, RoomEnvironment, EffectComposer, RenderPass, ShaderPass, OutputPass, FXAAShader };
/* r128 behaviour for colours: hex and vertex colours are used as given, not converted from sRGB.
   Keeps the existing look; modules may opt in to colour management later. */
THREE.ColorManagement.enabled = false;
window.THREE = THREE;
window.QUARKS = { __QUARKS__ };
