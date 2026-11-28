// Progressive SVG charts from static, approved aggregate tables. Nulls break paths.
(() => {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svgNode = (tag, attributes, text) => {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function enhance(figure) {
    const table = figure.querySelector('table');
    const rows = [...table.tBodies[0].rows];
    const headers = [...table.tHead.rows[0].cells].slice(2).map(cell => cell.textContent);
    const series = rows.map(row => [...row.cells].slice(2).map(cell => cell.hasAttribute('data-value') ? Number(cell.dataset.value) : null));
    const values = series.flat().filter(value => value !== null);
    if (!values.length) return;
    const plot = figure.querySelector('.training-plot');
    const svg = svgNode('svg', { 'aria-hidden': 'true', focusable: 'false' });
    plot.append(svg);
    let drawnWidth = 0;
    function draw() {
      const width = Math.round(plot.clientWidth);
      if (!width || width === drawnWidth) return;
      drawnWidth = width;
      svg.setAttribute('viewBox', `0 0 ${Math.max(280, width)} 280`);
      svg.replaceChildren();
    const maximum = Math.max(1, ...values) * 1.08;
    const x = i => 65 + (rows.length > 1 ? i / (rows.length - 1) : .5) * (Math.max(280, width) - 90);
    const y = value => 230 - value / maximum * 200;
    for (let i = 0; i <= 4; i++) {
      const value = maximum * i / 4;
      svg.append(svgNode('line', { x1: 65, x2: Math.max(280, width) - 25, y1: y(value), y2: y(value), class: 'training-gridline' }),
        svgNode('text', { x: 55, y: y(value) + 5, 'text-anchor': 'end' }, value.toFixed(0)));
    }
    [...new Set((width >= 600 ? [0, Math.floor((rows.length - 1) / 2), rows.length - 1] : [0, rows.length - 1]))].forEach(i => {
      svg.append(svgNode('text', { x: x(i), y: 260, 'text-anchor': i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle' }, rows[i].cells[0].textContent));
    });
    for (let column = 0; column < headers.length; column++) {
      let path = '', connected = false;
      series.forEach((row, i) => {
        const value = row[column];
        if (value === null) { connected = false; return; }
        path += `${connected ? 'L' : 'M'}${x(i)},${y(value)} `;
        connected = true;
        svg.append(svgNode('circle', { cx: x(i), cy: y(value), r: 4, class: `training-line-${column}` }));
      });
      svg.append(svgNode('path', { d: path.trim(), fill: 'none', class: `training-line-${column}`, 'data-series': headers[column] }));
    }
    }
    draw();
    new ResizeObserver(draw).observe(plot);
    const legend = document.createElement('p'); legend.className = 'training-legend';
    headers.forEach((header, i) => {
      const label = document.createElement('span'); label.className = `training-key-${i}`; label.textContent = `${header}${i === 0 && headers.length > 1 ? ' · solid' : i === 1 ? ' · dashed' : ''}`; legend.append(label);
    });
    const label = document.createElement('label'); label.className = 'training-inspector';
    const title = figure.querySelector('figcaption').textContent;
    label.append(document.createTextNode(`Inspect ${title}`));
    const select = document.createElement('select'), output = document.createElement('output');
    rows.forEach(row => select.append(new Option(row.cells[0].textContent)));
    const update = () => {
      const i = select.selectedIndex;
      output.value = `${rows[i].cells[0].textContent} · ${rows[i].cells[1].textContent} · ${headers.map((header, j) => `${header}: ${series[i][j] === null ? 'unknown' : series[i][j].toFixed(1) + ' mi'}`).join(' / ')}`;
    };
    select.addEventListener('change', update); label.append(select); update();
    const fallback = figure.querySelector('.training-chart-fallback'); fallback.hidden = true;
    figure.querySelector('.training-plot').after(legend, label, output);
  }
  for (const group of document.querySelectorAll('[data-training-switcher]')) {
    for (const chart of group.querySelectorAll('[data-training-chart]')) enhance(chart);
    const controls = group.querySelector('[data-training-controls]');
    const views = [...group.querySelectorAll('[data-training-view]')];
    const show = () => {
      const selected = controls.querySelector('input:checked').value;
      for (const view of views) view.hidden = view.dataset.trainingView !== selected;
    };
    controls.hidden = false; controls.addEventListener('change', show); show();
  }
})();
