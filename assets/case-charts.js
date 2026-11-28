// The visible HTML tables remain available without JavaScript and supply every plotted value.
function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function chartPoints(table) {
  return [...(table?.tBodies[0]?.rows ?? [])].flatMap(row => {
    const label = row.querySelector('th[scope="row"]');
    const value = row.querySelector('td[data-value]');
    const number = Number(value?.dataset.value);
    if (!label || !value || !Number.isFinite(number) || number < 0) return [];
    return [{
      label: label.textContent.trim(),
      shortLabel: label.dataset.short || label.textContent.trim(),
      display: value.textContent.trim(),
      number,
      highlight: row.hasAttribute('data-highlight'),
    }];
  });
}

function verticalChart(points, maximum) {
  const chart = element('div', 'case-vertical-chart');
  const axis = element('div', 'case-chart-axis');
  const series = element('div', 'case-vertical-series');
  series.style.setProperty('--point-count', points.length);
  const step = Number((maximum / 3.5).toPrecision(1));

  for (let value = 0; value <= maximum; value += step) {
    const label = element('span', '', String(value));
    const line = element('span', 'case-chart-gridline');
    for (const mark of [label, line]) mark.style.setProperty('--position', (value / maximum) * 100 + '%');
    axis.append(label);
    series.append(line);
  }

  let lastMonth;
  const marks = points.map(point => {
    const column = element('span', 'case-vertical-point');
    const month = point.shortLabel.split(' ')[0].slice(0, 3);
    if (month !== lastMonth) column.append(element('span', 'case-month-label', month));
    lastMonth = month;
    series.append(column);
    return column;
  });

  chart.append(axis, series);
  return { chart, marks };
}

function horizontalChart(points) {
  const chart = element('div', 'case-horizontal-chart');
  const marks = points.map(point => {
    const row = element('div', 'case-horizontal-point');
    const label = element('div', 'case-horizontal-label');
    label.append(element('span', '', point.shortLabel), element('strong', '', point.display));
    row.append(label);
    chart.append(row);
    return row;
  });
  return { chart, marks };
}

function enhancePlot(view) {
  const plot = view.querySelector('[data-table-chart]');
  if (plot?.dataset.chartReady) return true;
  const points = chartPoints(view.querySelector('[data-chart-table]'));
  if (!plot || points.length === 0) return false;

  const maximum = Math.max(1, Number(plot.dataset.max) || 0, ...points.map(point => point.number));
  const unit = plot.dataset.unit ? ' ' + plot.dataset.unit : '';
  const { chart, marks } = plot.dataset.direction === 'vertical'
    ? verticalChart(points, maximum)
    : horizontalChart(points);

  // A native select provides a full-size keyboard and touch equivalent to inspecting the bars.
  const inspector = element('div', 'case-chart-inspector');
  const label = element('label', '', plot.dataset.pointLabel || 'Inspect a data point');
  const select = element('select', '');
  const readout = element('output', '');
  const describe = point => point.label + ' · ' + point.display + unit;

  const selectPoint = index => {
    select.selectedIndex = index;
    readout.value = describe(points[index]);
    marks.forEach((mark, position) => mark.toggleAttribute('data-active', position === index));
  };

  chart.setAttribute('aria-hidden', 'true');
  points.forEach((point, index) => {
    const bar = element('span', 'case-chart-mark');
    bar.toggleAttribute('data-highlight', point.highlight);
    bar.style.setProperty('--position', (point.number / maximum) * 100 + '%');
    marks[index].setAttribute('data-chart-point', '');
    marks[index].title = describe(point);
    marks[index].append(bar);
    marks[index].addEventListener('click', () => selectPoint(index));
    select.append(new Option(point.label));
  });

  select.addEventListener('change', () => selectPoint(select.selectedIndex));
  const featured = points.findIndex(point => point.highlight);
  selectPoint(Math.max(0, featured));
  label.append(select);
  inspector.append(label, readout);
  plot.append(chart, inspector);
  plot.dataset.chartReady = 'true';
  return true;
}

// Local analytical previews can supply tables after optional artifacts load.
document.addEventListener('case-charts:refresh', () => {
  for (const view of document.querySelectorAll('[data-chart-view]')) enhancePlot(view);
});

for (const switcher of document.querySelectorAll('[data-chart-switcher]')) {
  const controls = switcher.querySelector('[data-chart-controls]');
  const views = [...switcher.querySelectorAll('[data-chart-view]')];
  const ready = views.map(enhancePlot).every(Boolean);
  if (!ready || !controls || views.length < 2) continue;

  const showSelection = () => {
    const selection = controls.querySelector('input:checked')?.value;
    if (!views.some(view => view.dataset.chartView === selection)) return;
    for (const view of views) view.hidden = view.dataset.chartView !== selection;
  };

  const showLinkedView = () => {
    const target = document.getElementById(location.hash.slice(1));
    const view = target?.closest('[data-chart-view]');
    if (!views.includes(view)) return false;
    const option = [...controls.querySelectorAll('input[type="radio"]')]
      .find(input => input.value === view.dataset.chartView);
    if (!option) return false;
    option.checked = true;
    showSelection();
    target.scrollIntoView({ behavior: 'instant' });
    return true;
  };

  controls.addEventListener('change', showSelection);
  controls.hidden = false;
  if (!showLinkedView()) showSelection();
  window.addEventListener('hashchange', showLinkedView);
}
