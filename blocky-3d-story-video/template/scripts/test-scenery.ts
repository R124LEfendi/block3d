import assert from "node:assert/strict";
import {shotSpec} from "../src/schema/shots";
import {vfx} from "../src/engine/vfx";
const valid = (params: object) => shotSpec.shape.vfx.safeParse([{type:"scenery", ...params}]).success;
assert(vfx.has("scenery"));
assert(valid({place:"street", school:true, wet:true, offset:123}));
assert(valid({place:"laundry", freeze:true}));
for (const bad of [{}, {place:"laundry",traffic:true}, {place:"street",freeze:true},
  {place:"street",school:true,shop:true}, {place:"street",offset:-1}, {place:"street",rain:true}]) {
  assert(!valid(bad), JSON.stringify(bad));
}
assert(shotSpec.shape.vfx.safeParse([{type:"rain",other:1}]).success);
console.log("OK · scenery registration and options, legacy VFX");
