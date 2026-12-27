// A driver is data only. Both karts observe the same pre-step state and
// return ordinary controls; all timing, contact and button edges stay in Sim.
(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Sim = node ? require('./sim.js') : globalThis.Sim;
  const fileLimit = 1024 * 1024;
  const filename = driver => driver.author + '-' + driver.model + '.kartai.json';
  const supports = (driver,sim) => driver.rules === sim.rules &&
    driver.tracks.some(t => t.id === sim.id && t.recordId === sim.recordId);
  function fail(path,zh='格式有误',en='Invalid value',values) {
    const prefix=path ? path + ' · ' : '';
    const format=text=>values ? text.replace(/\{(\w+)\}/g,(_,key)=>values[key]) : text;
    const message=globalThis.kartT ? globalThis.kartT(zh,en,values) : format(zh);
    const error=Error(prefix+message);
    if (node) error.englishMessage=prefix+format(en);
    throw error;
  }

  // Driver's right is positive; the simulation's world angle increases to
  // the left. Read only requested sensors, never pass the car to a policy.
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
  const aim = d => (sim,c) => {
    const p = sim.at(c.progress+d);
    return wrap(c.angle - Math.atan2(p.x-c.x,p.z-c.z));
  };
  const turn = d => (sim,c) => wrap(sim.at(c.progress).angle-sim.at(c.progress+d).angle);
  const sensors = {
    track:s=>s.id, lap:(s,c)=>c.lap, progress:(s,c)=>c.progress,
    s:(s,c)=>{
      const distance=c.progress%s.length;
      return distance<0 ? distance+s.length : distance;
    },
    length:s=>s.length, width:s=>s.width,
    speed:(s,c)=>Math.hypot(c.vx,c.vz), offset:(s,c)=>c.offset, stuck:(s,c)=>c.stuck,
    heading:(s,c)=>wrap(s.at(c.progress).angle-c.angle),
    steer:(s,c)=>c.steer, drift:(s,c)=>c.drift,
    aim8:aim(8), aim18:aim(18), aim36:aim(36), aim60:aim(60),
    turn12:turn(12), turn24:turn(24), turn48:turn(48), bend24:(s,c)=>Math.abs(sensors.turn24(s,c)),
    strip:(s,c)=>Number(s.inBoostLane(c.progress,c.offset)), stripSide:s=>s.shortcut?.side??0,
    charge:(s,c)=>c.charge, boost:(s,c)=>c.boost, gold:(s,c)=>c.gold,
    draft:(s,c)=>c.draft, slip:(s,c)=>c.slip, draftLock:(s,c)=>c.draftLock, phased:(s,c)=>c.phased,
    rival:(s,c,r)=>Number(!!r), gap:(s,c,r)=>r ? r.progress-c.progress : 0,
    nearGap:(s,c,r)=>{
      const gap = sensors.gap(s,c,r);
      return gap - s.length*Math.floor(gap/s.length + .5);
    },
    rivalOffset:(s,c,r)=>r ? r.offset : 0, rivalSpeed:(s,c,r)=>r ? sensors.speed(s,r) : 0,
    rivalStrip:(s,c,r)=>r ? sensors.strip(s,r) : 0, rivalPhased:(s,c,r)=>Number(!!r && r.phased>0)
  };

  // JSON.parse keeps only the last occurrence of a key. Count all member
  // separators in the valid source, then compare with the closed schema.
  // This catches escaped aliases such as "w" and "\u0077" at any depth.
  function memberCount(text) {
    let count=0, quoted=false;
    for (let i=0;i<text.length;i++) {
      if (text[i]==='"') quoted=!quoted;
      else if (quoted && text[i]==='\\') i++;
      else if (!quoted && text[i]===':') count++;
    }
    return count;
  }
  function list(a,min,max,path) {
    if (!Array.isArray(a)) fail(path,'需要数组','Expected an array');
    if (a.length<min || a.length>max) {
      const n = min===max ? min : min+'–'+max;
      fail(path,'应有 {n} 项，实际 {actual} 项','Expected {n} items, got {actual}',{n,actual:a.length});
    }
  }
  function scalar(n,path) {
    if (!Number.isFinite(n) || Math.abs(n)>100000)
      fail(path,'需为 ±100000 以内的有限数','Expected a finite number within ±100000');
  }
  function sensor(name,path) {
    if (typeof name!=='string' || !Object.hasOwn(sensors,name))
      fail(path,'无法识别的观测名','Unknown observation');
  }
  function parse(text,file) {
    if (typeof text!=='string') fail('JSON');
    if (text.length>fileLimit || (text.length>fileLimit/3 && new TextEncoder().encode(text).length>fileLimit))
      fail('','车手文件不能超过 1 MiB','Driver file exceeds 1 MiB');
    let d, members=0, params=0;
    try { d=JSON.parse(text.charCodeAt(0)===0xfeff ? text.slice(1) : text); }
    catch { fail('','无法读取 JSON 车手文件','Invalid JSON driver file'); }
    function object(value,path,keys) {
      if (!value || typeof value!=='object' || Array.isArray(value)) fail(path);
      for (const k of keys) if (!Object.hasOwn(value,k))
        fail(path ? path+'.'+k : k,'缺少必填项','Required field missing');
      if (Object.keys(value).length!==keys.length)
        fail(path,'包含额外字段','Unexpected field');
      members+=keys.length;
    }
    object(d,'',['format','version','name','author','model','revision','rules','tracks','inputs','plans']);
    if (d.format!=='apex-kart-driver' || d.version!==1)
      fail('','不支持此车手文件版本','Unsupported driver format or version');
    if (typeof d.author!=='string' || !/^[\p{L}\p{Nd}_-]{1,16}$/u.test(d.author))
      fail('author','昵称限 1–16 个字，可用中英文、数字、下划线或短横线','Use 1–16 letters, digits, underscores or hyphens');
    if (typeof d.model!=='string' || !/^[\p{L}\p{Nd} ._+()-]{1,48}$/u.test(d.model) || d.model.trim()!==d.model)
      fail('model','模型名限 1–48 个字，首尾不可有空格','Use 1–48 valid model characters without outer spaces');
    if (d.name!==d.author+'-'+d.model)
      fail('name','车手名应为 {name}','Expected {name}',{name:d.author+'-'+d.model});
    if (file!==undefined && file!==filename(d))
      fail('','请将文件命名为 {file}','Name the file {file}',{file:filename(d)});
    if (!Number.isInteger(d.revision) || d.revision<1 || d.revision>2147483647) fail('revision');
    if (d.rules!==Sim.rules) fail('rules','比赛规则版本不匹配','Incompatible racing rules');
    list(d.tracks,1,4,'tracks');
    const ids=new Set();
    d.tracks.forEach((track,i)=>{
      const path='tracks['+i+']';
      object(track,path,['id','recordId']);
      if (!Number.isInteger(track.id) || track.id<0 || track.id>3 || ids.has(track.id))
        fail(path+'.id','赛道编号无效或重复','Invalid or duplicate track');
      ids.add(track.id);
      if (track.recordId!==Sim.forTrack(track.id).recordId)
        fail(path+'.recordId','赛道版本不匹配','Incompatible track version');
    });
    list(d.inputs,1,Object.keys(sensors).length,'inputs');
    d.inputs.forEach((name,i)=>sensor(name,'inputs['+i+']'));
    if (new Set(d.inputs).size!==d.inputs.length) fail('inputs','观测名不能重复','Duplicate observation');
    list(d.plans,1,16,'plans');
    d.plans.forEach((plan,i)=>{
      const path='plans['+i+']';
      object(plan,path,['when','layers']);
      const fallback=i===d.plans.length-1;
      list(plan.when,fallback?0:1,fallback?0:8,path+'.when');
      plan.when.forEach((condition,k)=>{
        const p=path+'.when['+k+']';
        list(condition,3,3,p);
        const [name,lo,hi]=condition;
        sensor(name,p); scalar(lo,p); scalar(hi,p);
        if (lo>hi) fail(p,'条件下限超过上限','Inverted range');
      });
      list(plan.layers,1,4,path+'.layers');
      let columns=d.inputs.length;
      plan.layers.forEach((layer,j)=>{
        const p=path+'.layers['+j+']', output=j===plan.layers.length-1;
        object(layer,p,['w','b']);
        const {w,b}=layer;
        list(w,output?6:1,output?6:64,p+'.w');
        list(b,w.length,w.length,p+'.b');
        params+=w.length*(columns+1);
        if (params>32768) fail(p,'参数总数超过 32768','More than 32768 parameters');
        w.forEach((row,k)=>{
          const field=p+'.w['+k+']';
          list(row,columns,columns,field);
          for (const n of row) scalar(n,field);
          scalar(b[k],p+'.b['+k+']');
        });
        columns=w.length;
      });
    });
    if (memberCount(text)!==members) fail('JSON','文件含重复字段','Duplicate field');
    return d;
  }

  function input(driver,sim,state,index) {
    if (!supports(driver,sim)) fail('tracks','该车手不支持此赛道','Unsupported circuit');
    const c=state.cars[index], other=state.cars[1-index];
    const rival=other?.finish===null ? other : null;
    const read=name=>{
      const value=sensors[name](sim,c,rival);
      if (!Number.isFinite(value)) fail(name,'观测值无效','Non-finite observation');
      return value;
    };
    const plan=driver.plans.find(p=>p.when.every(([name,lo,hi])=>{
      const value=read(name);
      return value>=lo && value<=hi;
    }));
    let x=driver.inputs.map(read);
    for (let j=0;j<plan.layers.length;j++) {
      const {w,b}=plan.layers[j], next=new Array(w.length);
      for (let i=0;i<w.length;i++) {
        const row=w[i];
        let value=b[i];
        for (let k=0;k<x.length;k++) value+=row[k]*x[k];
        if (!Number.isFinite(value)) fail('layers','车手输出无效','Non-finite driver output');
        next[i]=j===plan.layers.length-1 ? value : Math.max(0,value);
      }
      x=next;
    }
    return {steer:Math.min(1,Math.max(-1,x[0])), gas:x[1]>0, brake:x[2]>0,
      drift:x[3]>0, boost:x[4]>0, reset:x[5]>0};
  }
  const api={parse,filename,supports,input,fileLimit};
  globalThis.KartDrivers=api;
  if (node) module.exports=api;
})();
