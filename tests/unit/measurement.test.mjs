import test from 'node:test';
import assert from 'node:assert/strict';
import {inchSutaFromMm,mmFromInchSuta,measurementNumber,inchSutaDisplay} from '../../src/lib/measurement.ts';
test('inch/suta uses eight suta per inch, supports fractions, zero and overflow carry',()=>{
 assert.equal(mmFromInchSuta(1,0),25.4);assert.equal(mmFromInchSuta(0,1),3.175);assert.equal(mmFromInchSuta(10,4),266.7);assert.equal(mmFromInchSuta(0,.5),1.5875);assert.equal(mmFromInchSuta(10,8),279.4);assert.deepEqual(inchSutaDisplay(mmFromInchSuta(10,8)),{inch:'11',suta:'0'});assert.deepEqual(inchSutaDisplay(0),{inch:'0',suta:'0'});
 for(const value of [0,.001,3.175,6,18,800,901,1219,2438,10000]){const p=inchSutaFromMm(value);assert.ok(p);assert.ok(p.suta>=0&&p.suta<8);assert.ok(Math.abs(mmFromInchSuta(p.inch,p.suta)-value)<1e-9);}
});
test('invalid measurements do not silently clamp or become zero',()=>{
 for(const value of [-1,NaN,Infinity,-Infinity])assert.equal(inchSutaFromMm(value),null);
 for(const args of [[-1,0],[0,-1],[NaN,0],[1,Infinity]])assert.ok(Number.isNaN(mmFromInchSuta(...args)));
 for(const raw of ['',' ','-1','1e3','Infinity','NaN','1,2,3','12junk'])assert.ok(Number.isNaN(measurementNumber(raw)));
 assert.equal(measurementNumber('0'),0);assert.equal(measurementNumber('.5'),.5);assert.equal(measurementNumber('1,5'),1.5);
});
import {formatMeasurement,parseLength,lengthText,formatArea,isMeasurementUnit,MEASUREMENT_UNITS,feetInches} from '../../src/lib/measurement.ts';
test('every display unit formats and round-trips through its own editable text',()=>{
 assert.equal(formatMeasurement(2400,'mm'),'2400 mm');assert.equal(formatMeasurement(2400,'cm'),'240 cm');assert.equal(formatMeasurement(2400,'m'),'2.4 m');
 assert.equal(formatMeasurement(254,'inch'),'10 in');assert.equal(formatMeasurement(3581.4,'ft'),'11′ 9″');assert.equal(feetInches(3594.1),'11′ 9½″');
 assert.equal(formatMeasurement(266.7,'in'),'10 in 4 suta');
 for(const unit of MEASUREMENT_UNITS)for(const mm of [0,50.8,900,2438,10800]){const back=parseLength(lengthText(mm,unit),unit);assert.ok(Math.abs(back-mm)<(unit==='ft'?1.6:0.5),`${unit} ${mm} → ${lengthText(mm,unit)} → ${back}`);}
});
test('typed lengths accept the display unit or an explicit suffix, and reject junk',()=>{
 assert.equal(parseLength('90','cm'),900);assert.equal(parseLength('2.4','m'),2400);assert.equal(parseLength('2.4m','mm'),2400);
 assert.equal(parseLength('36"','mm'),914.4);assert.equal(parseLength("11' 6\"",'m'),3505.2);assert.equal(parseLength('3ft 2in','cm'),965.2);
 assert.equal(parseLength('11 6','ft'),3505.2);assert.equal(parseLength('10 4','in'),266.7);assert.equal(parseLength('7','ft'),2133.6);
 assert.equal(parseLength('1,5','m'),1500);
 for(const raw of ['','abc','1e3','2 m m','-5'])assert.ok(Number.isNaN(parseLength(raw,'mm')),raw);
 assert.equal(parseLength('-250','mm',true),-250);
 assert.ok(isMeasurementUnit('cm')&&!isMeasurementUnit('yd'));
 assert.equal(formatArea(10,'m'),'10 m²');assert.equal(formatArea(10.644,'m'),'10.64 m²');assert.equal(formatArea(10,'ft'),'108 ft²');
});
