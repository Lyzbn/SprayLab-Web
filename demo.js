// Public example. All settings and coefficients below are invented for the UI.
// This module has no training step, model file, or experimental data source.
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const controls = [
    ['电流', 'Current', 'A', 300, 700, 10],
    ['氩气流量', 'Argon flow', 'L/min', 20, 60, 1],
    ['氢气流量', 'Hydrogen flow', 'L/min', 2, 14, .5],
    ['喷距', 'Stand-off', 'mm', 80, 180, 5],
    ['送粉量', 'Powder feed', 'g/min', 10, 50, 1]
  ];
  const presets = [[500,40,8,130,30], [640,46,10,115,34], [550,36,7,165,23]];
  const units = ['°C','m/s'];
  function simulate([current,argon,hydrogen,distance,feed]) {
    const i=(current-500)/200, a=(argon-40)/20, h=(hydrogen-8)/6;
    const d=(distance-130)/50, f=(feed-30)/20;
    return [
      2350 + 215*i - 165*d + 80*h - 45*f - 35*a - 65*i*i - 55*d*d + 60*i*d + 20*i*h,
      235 + 48*i - 53*d + 40*a + 12*h - 18*f - 14*i*i - 15*d*d + 14*i*d
    ];
  }
  let values=presets[0].slice(), reference=values.slice(), dim=3, metric=0;
  let en=!navigator.language.toLowerCase().startsWith('zh'), expanded=false, timeout;
  const t=(zh,english)=>en?english:zh;
  const plot=createSprayPlot($('#plot'), (current,distance)=>{
    values[0]=current;
    values[3]=distance;
    render();
  }, displayPoint);

  function displayPoint(current=null,distance=null) {
    const point=values.slice();
    const hovering=current!==null;
    if (hovering) {point[0]=current;point[3]=distance;}
    const [T,V]=simulate(point);
    $('#probe-label').textContent=hovering?t('探测点','Probe'):t('当前点','Selected');
    $('#coordinates').textContent=point[0]+' A  ·  '+point[3]+' mm';
    $('#outputs').textContent=T.toFixed(1)+' °C  ·  '+V.toFixed(1)+' m/s';
  }
  function say(message) {
    clearTimeout(timeout);
    $('#message').textContent=message;
    timeout=setTimeout(()=>$('#message').textContent='',2200);
  }
  function setHelp(button,label) {
    button.title=label;
    button.setAttribute('aria-label',label);
  }
  const inputs=controls.map(([zh,english,unit,min,max,step],index)=>{
    const row=document.createElement('div');
    row.className='knob';
    row.innerHTML=`
      <div class="row">
        <label for="slider${index}" id="name${index}" data-en="${english}">${zh}</label>
        <span class="num"><input type="number" aria-labelledby="name${index} unit${index}" id="num${index}"><span id="unit${index}">${unit}</span></span>
      </div>
      <input type="range" id="slider${index}" aria-labelledby="name${index} unit${index}">
      <div class="row ends"><span>${min}</span><span>${max}</span></div>`;
    $('#knobs').append(row);
    const slider=row.querySelector('[type=range]'), number=row.querySelector('[type=number]');
    for(const field of [slider,number]) Object.assign(field,{min,max,step});
    slider.oninput=()=>{
      values[index]=slider.valueAsNumber;
      render();
    };
    function commit() {
      if(Number.isFinite(number.valueAsNumber)) {
        const snapped=min+step*Math.round((number.valueAsNumber-min)/step);
        values[index]=Math.max(min,Math.min(max,snapped));
      }
      render();
    }
    number.onchange=commit;
    number.onkeydown=e=>{
      if(e.key==='Escape') number.value=values[index];
      if(e.key==='Enter' || e.key==='Escape') number.blur();
    };
    return value=>{
      slider.value=number.value=value;
      slider.style.setProperty('--pos',100*(value-min)/(max-min)+'%');
      slider.setAttribute('aria-valuetext',value+' '+unit);
    };
  });
  const translations=all('[data-en]').map(node=>[node,node.textContent,node.dataset.en]);
  function language() {
    document.documentElement.lang=en?'en':'zh-CN';
    for(const [node,zh,english] of translations) node.textContent=t(zh,english);
    document.title='SprayLab · '+$('.subtitle').textContent;
    $('#language span').textContent=t('English','中文');
    setHelp($('#export-csv'),t('导出模拟数据 CSV','Export synthetic data as CSV'));
    setHelp($('#camera'),t('重置视角','Reset view'));
    document.querySelector('.readings').setAttribute('aria-label',t('选择图中显示的指标','Select the plotted quantity'));
    $('#message').textContent='';
  }
  function render() {
    inputs.forEach((update,i)=>update(values[i]));
    all('[data-case]').forEach((b,index)=>b.setAttribute('aria-pressed',presets[index].every((x,i)=>x===values[i])));
    const results=simulate(values), baseline=simulate(reference);
    all('[data-metric]').forEach((b,i)=>{
      b.setAttribute('aria-pressed',i===metric);
      b.querySelector('b').textContent=results[i].toFixed(1);
      const delta=Number((results[i]-baseline[i]).toFixed(1));
      b.querySelector('strong').textContent=(delta>0?'+':'')+delta.toFixed(1)+' '+units[i];
      b.title=t('对照值 ','Reference ')+baseline[i].toFixed(1)+' '+units[i];
    });
    all('[data-dim]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.dim===dim));
    $('#plot-title').textContent=metric?t('速度响应图','Speed response'):t('温度响应图','Temperature response');
    $('#camera').disabled=dim===2;
    $('#enlarge use').setAttribute('href',expanded?'#close':'#expand');
    setHelp($('#enlarge'),expanded?t('退出大图','Close large view'):t('放大图表','Enlarge plot'));
    $('#hint').textContent=(dim===3?t('拖动旋转，点击曲面选点。','Drag to rotate. Select a point on the surface. '):t('点击图中任意位置选点。','Select a point on the map. '))+
      t('选点会同时更新电流和喷距。点击上方数值可切换指标。','This updates current and stand-off. Select a reading to change the plot.');
    displayPoint();
    plot.update({values:values.slice(),dim,metric,en,simulate});
  }
  function expand(value) {
    expanded=value;
    document.body.classList.toggle('expanded',expanded);
    for(const el of all('header, .inputs, .readings, footer')) el.inert=expanded;
    render();
    $('#enlarge').focus({preventScroll:true});
  }
  $('#language').onclick=()=>{en=!en;language();render();};
  all('[data-case]').forEach(b=>b.onclick=()=>{values=presets[b.dataset.case].slice();render();});
  all('[data-dim]').forEach(b=>b.onclick=()=>{dim=+b.dataset.dim;render();});
  all('[data-metric]').forEach(b=>b.onclick=()=>{metric=+b.dataset.metric;render();});
  $('#camera').onclick=()=>{plot.resetView();displayPoint();};
  $('#enlarge').onclick=()=>expand(!expanded);
  document.addEventListener('keydown',e=>{if(expanded && e.key==='Escape') expand(false);});
  $('#pin').onclick=()=>{
    reference=values.slice();
    render();
    say(t('已更新对照值','Reference updated'));
  };
  $('#reset-all').onclick=()=>{
    values=presets[0].slice();
    reference=values.slice();
    plot.resetView();
    render();
    say(t('已重置参数和对照值','Settings and reference reset'));
  };
  $('#export-csv').onclick=()=>{
    const row=(name,point)=>['synthetic_demo',name,...point,...simulate(point).map(x=>x.toFixed(1))];
    const rows=[
      ['data_type','setting','current_A','argon_L_min','hydrogen_L_min','stand_off_mm','feed_g_min','temperature_C','speed_m_s'],
      row('reference',reference),row('current',values)
    ];
    const csv=rows.map(r=>r.join(',')).join('\r\n')+'\r\n';
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    link.download='SprayLab-synthetic-demo.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),15000);
  };
  language();
  render();
})();
