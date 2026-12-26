// Compare both drivers on the same timing gates, in displayed milliseconds.
(() => {
  'use strict';
  const ms = t => Number.isFinite(t) && t > 0 ? Math.round(t * 1000) : null;
  const delta = (a,b) => a === null || b === null ? null : a - b;
  const best = values => {
    const timed = values.filter(Number.isFinite);
    return timed.length ? Math.min(...timed) : null;
  };

  function compare(cars,player) {
    const drivers = [player,1-player].map(seat => {
      const car = cars[seat];
      const laps = [0,1,2].map(i => {
        if (car.invalidLaps?.includes(i+1)) return [null,null,null,null];
        return [0,1,2].map(j => ms(car.splits[3*i+j])).concat(ms(car.lapTimes[i]));
      });
      return {seat,laps,total:ms(car.finish),fastest:best(laps.map(l => l[3]))};
    });
    const [you,rival] = drivers;
    const fastest = [0,1,2,3].map(j => best(drivers.flatMap(d => d.laps.map(l => l[j]))));
    const gaps = you.laps.map((lap,i) => lap.map((t,j) => delta(t,rival.laps[i][j])));
    // Even in a timed-out race, all three sector totals compare the same laps.
    const shared = gaps.filter(lap => lap.every(Number.isFinite));
    const sectors = [0,1,2].map(j => shared.reduce((n,lap) => n+lap[j],0));
    return {drivers,fastest,gaps,sectors,count:shared.length,gap:delta(you.total,rival.total)};
  }

  function render(panel,{cars,player,opponent,course,T,duration,onBack}) {
    const {drivers,fastest,gaps,sectors,count,gap} = compare(cars,player);
    const node = (parent,tag,cls,label) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (label !== undefined) el.textContent = label;
      parent.append(el);
      return el;
    };
    const seconds = value => (Math.abs(value)/1000).toFixed(3);
    const clock = value => value === null ? '—' : duration(value/1000);
    const tone = value => value < 0 ? 'raAhead' : value > 0 ? 'raBehind' : '';
    const diff = value => value === null ? '—' : value === 0 ? T('持平','Even')
      : (value < 0 ? '−' : '+') + seconds(value);
    const carNumber = (el,seat) => node(el,'span','raNumber '+(seat ? 'raBlue' : 'raRed'),seat ? '02' : '01');
    const names = [T('你','You'),opponent];

    panel.replaceChildren();
    panel.setAttribute('role','region');
    panel.setAttribute('aria-labelledby','analysisTitle');
    const top = node(panel,'div','raTop');
    const back = node(top,'button','',T('成绩','Results'));
    back.id = 'analysisBack';
    back.type = 'button';
    back.onclick = onBack;
    panel.onkeydown = e => {
      if (e.key==='Escape' && !e.repeat) {
        e.preventDefault();
        onBack();
      }
    };
    node(top,'h2','',T('赛后分析','Race analysis')).id = 'analysisTitle';
    node(top,'span','',course);

    const summary = node(panel,'div','raSummary');
    drivers.forEach(({seat,total,fastest},i) => {
      const side = node(summary,'div','raDriver');
      const id = node(side,'div','raIdentity');
      carNumber(id,seat);
      node(id,'strong','',names[i]);
      node(side,'b','raTime',total === null ? T('未完赛','DNF') : clock(total));
      node(side,'span','raBest',T('最快圈 ','Best lap ')+clock(fastest));
    });
    const margin = node(summary,'div','raMargin '+tone(gap));
    node(margin,'span','',gap === null ? T('完赛差距','Finish gap') : gap === 0 ? T('平局','Tie')
      : gap < 0 ? T('你领先','You led by') : T('你落后','You trailed by'));
    node(margin,'strong','',gap === null ? '—' : seconds(gap)+T(' 秒',' s'));

    const key = node(panel,'div','raKey');
    node(key,'b','',T('逐圈对比','Lap comparison'));
    node(key,'span','raPurple',T('全场最快','Race best'));
    node(key,'span','raAhead',T('− 你更快','− Faster'));
    node(key,'span','raBehind',T('+ 你更慢','+ Slower'));
    const table = node(panel,'table','raTable');
    table.setAttribute('aria-label',T('双方分段用时与单圈差距，差距以秒计','Both drivers’ sector times and your lap differences in seconds'));
    const header = table.createTHead().insertRow();
    for (const name of [T('圈','Lap'),T('车号','Kart'),'S1','S2','S3',T('圈速','Lap time'),T('单圈差距','Lap gap')])
      node(header,'th','',name).scope = 'col';
    gaps.forEach((lap,i) => {
      const group = table.createTBody();
      drivers.forEach(({seat,laps},k) => {
        const row = group.insertRow();
        if (!k) {
          const index = node(row,'th','raLap',i+1);
          index.rowSpan = 2;
          index.scope = 'rowgroup';
        }
        const id = node(row,'th');
        id.scope = 'row';
        id.setAttribute('aria-label',names[k]);
        carNumber(id,seat);
        laps[i].forEach((t,j) => {
          const label = t === null ? '—' : j === 3 ? clock(t) : seconds(t);
          const td = node(row,'td',j === 3 ? 'raLapTime' : '',label);
          if (t !== null && t === fastest[j]) {
            td.classList.add('raPurple');
            td.title = T('全场最快','Race best');
          }
        });
        if (!k) node(row,'td','raDiff '+tone(lap[3]),diff(lap[3])).rowSpan = 2;
      });
    });

    if (count) {
      const totals = node(panel,'div','raTotals');
      const label = node(totals,'div');
      node(label,'b','',T('累计分段差距','Sector gaps'));
      node(label,'span','',T('共同完成 '+count+' 圈',count+(count===1?' shared lap':' shared laps')));
      const max = Math.max(1,...sectors.map(Math.abs));
      sectors.forEach((d,j) => {
        const item = node(totals,'div',tone(d));
        node(item,'span','','S'+(j+1));
        node(item,'b','',diff(d));
        const bar = node(item,'i');
        bar.style.setProperty('--share',100*Math.abs(d)/max+'%');
      });
    }
    panel.scrollTop = 0;
    back.focus({preventScroll:true});
  }

  globalThis.KartAnalysis = {render,compare};
})();
