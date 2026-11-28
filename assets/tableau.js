(() => {
  const button = document.querySelector('[data-tableau-button]');
  const link = document.querySelector('[data-tableau-link]');
  const status = document.querySelector('[data-tableau-status]');
  const container = document.querySelector('[data-tableau-container]');
  const compact = window.matchMedia('(max-width: 1247px)');
  let frame = null;

  function dashboardUrl() {
    const url = new URL(link.href);
    url.searchParams.set(':embed', 'yes');
    url.searchParams.set(':showVizHome', 'no');
    url.searchParams.set(':tabs', 'no');
    url.searchParams.set('device', compact.matches ? 'phone' : 'desktop');
    return url.href;
  }

  button.addEventListener('click', () => {
    if (frame) {
      frame.remove();
      frame = null;
      container.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      button.textContent = 'Load Tableau dashboard';
      status.textContent = 'The embedded dashboard is hidden.';
      return;
    }

    frame = document.createElement('iframe');
    frame.id = 'celtics-dashboard';
    frame.className = 'dashboard-frame';
    frame.title = 'Celtics Championship Analysis — four interactive Tableau charts';
    frame.src = dashboardUrl();
    container.hidden = false;
    container.append(frame);
    button.setAttribute('aria-expanded', 'true');
    button.textContent = 'Hide Tableau dashboard';
    status.textContent = 'Tableau dashboard requested. If it is unavailable here, use the Tableau Public link.';
  });

  compact.addEventListener('change', () => {
    if (frame) frame.src = dashboardUrl();
  });
  button.hidden = false;
})();
