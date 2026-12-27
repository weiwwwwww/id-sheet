import {test} from 'node:test';
import assert from 'node:assert/strict';
import {changedSpan, initialView} from '../src/highlight.mjs';

test('skip equal values and incomplete pairs', () => {
  for (const [a,b] of [['42','42'],['',''],['','Q'],['E',''],['1',undefined]]) {
    assert.equal(changedSpan(a,b),null);
  }
});

test('pinpoint the different span, with no number conversion', () => {
  for (const [a,b,x,y] of [
    ['000421','421','000',''], ['000421','0421','00',''], ['000','0','00',''],
    ['672941835064281957','672941835064281000','957','000'],
    ['034A12','034Z12','A','Z'], ['03-04','03-05','4','5'],
    ['A\\B','A/B','\\','/'], ['A<&>B','A<&!>B','','!'],
    ['001 ','001',' ',''], [' 001','001',' ',''],
    ['A明细B','A清单B','明细','清单'],
    ['lot-👨🏽‍🚒1','lot-👨🏾‍🚒1','👨🏽‍🚒','👨🏾‍🚒'],
    ['Pe\u0301','Pe\u0302','e\u0301','e\u0302'],
    ['9'.repeat(32000)+'8','9'.repeat(32000)+'1','8','1'],
  ]) {
    const [left,right]=changedSpan(a,b);
    assert.equal(left.changed,x);
    assert.equal(right.changed,y);
    assert.equal(left.before,right.before);
    assert.equal(left.after,right.after);
    assert.equal(left.before+left.changed+left.after,a);
    assert.equal(right.before+right.changed+right.after,b);
  }
});

test('without grapheme support, never display half a non-ASCII cluster', () => {
  const original=Intl.Segmenter;
  try {
    Intl.Segmenter=undefined;
    const parts=changedSpan('A👨‍🚀B','A👩‍🚀B');
    assert.equal(parts[0].changed,'A👨‍🚀B');
    assert.equal(parts[1].changed,'A👩‍🚀B');
    assert.equal(changedSpan('AZ','AX')[0].changed,'Z');
  } finally { Intl.Segmenter=original; }
});

test('only known fragments choose the launch view', () => {
  for(const [hash,locale,zh,checking] of [
    ['','en-US',false,false],['','zh-TW',true,false],['#zh','fr',true,false],
    ['#en/compare','zh-CN',false,true],['#zh/compare','en',true,true],
    ['#compare','zh-CN',true,true],['#zh/compare?stray','en',false,false],
    ['#en/compare/more','zh',true,false],['#%3Ctest%3E','en',false,false]
  ]) assert.deepEqual(initialView(hash,locale),{zh,checking});
});
