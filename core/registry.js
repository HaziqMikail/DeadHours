// core/registry.js — global character + map registry for DEAD HOURS v3
// Loaded first. Each map/character file calls:
//   REGISTRY.chars.walker = { build, clips, stats }
//   REGISTRY.maps.map1    = { ... }
// No ES modules — plain global object.

(function () {
  'use strict';

  if (!window.REGISTRY) {
    window.REGISTRY = {
      chars: {},   // character factories keyed by id
      maps:  {},   // map definitions keyed by id
    };
  }

}());
