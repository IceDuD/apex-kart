'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../assets/analysis.js');
const {compare} = globalThis.KartAnalysis;

const red = {finish:66.5,lapTimes:[24,21,21.5],splits:[10,7,7, 7,7,7, 7.5,7,7]};
const blue = {finish:65.875,lapTimes:[23,22.125,20.75],splits:[9,7,7, 7,7.125,8, 7,7,6.75]};

test('analysis follows the local seat and measures gain from the driver’s perspective', () => {
  const a = compare([red,blue],1);
  assert.deepEqual(a.drivers.map(d => d.seat),[1,0]);
  assert.deepEqual(a.drivers.map(d => d.fastest),[20750,21000]);
  assert.deepEqual(a.fastest,[7000,7000,6750,20750]);
  assert.equal(a.gap,-625);
  assert.deepEqual(a.gaps[1],[0,125,1000,1125]);
  assert.equal(a.count,3);
  assert.deepEqual(a.sectors,[-1500,125,750]);
  assert.deepEqual(compare([red,blue],0).sectors,[1500,-125,-750]);
});

test('partial sectors remain visible, with no fabricated lap time or finish gap', () => {
  const partial = {finish:null,lapTimes:[23],splits:[9,7,7, 7,6.5]};
  const a = compare([red,partial],0);
  assert.equal(a.gap,null);
  assert.equal(a.count,1);
  assert.deepEqual(a.drivers[1].laps[1],[7000,6500,null,null]);
  assert.deepEqual(a.gaps[1],[0,500,null,null]);
  assert.deepEqual(a.sectors,[1000,0,0]);
  const empty = compare([red,{finish:null,lapTimes:[],splits:[]}],1);
  assert.equal(empty.count,0);
  assert.equal(empty.drivers[0].fastest,null);
  assert.equal(empty.gap,null);
});

test('analysis uses the displayed millisecond for ties and filters invalid laps', () => {
  const a = compare([red,{...red,finish:66.5001,invalidLaps:[2]}],0);
  assert.equal(a.gap,0);
  assert.deepEqual(a.gaps[0],[0,0,0,0]);
  assert.deepEqual(a.gaps[1],[null,null,null,null]);
  assert.equal(a.count,2);
  assert.equal(a.drivers[1].fastest,21500);
});
