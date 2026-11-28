const countdown = document.getElementById('countdown');
const targetDay = Date.UTC(2027, 3, 3);
const dayLength = 86400000;
const calendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});

function updateCountdown() {
  const parts = Object.fromEntries(calendar.formatToParts(new Date()).map(part => [part.type, part.value]));
  const today = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  const days = Math.round((targetDay - today) / dayLength);
  countdown.textContent = days > 0 ? days + (days === 1 ? ' day to go' : ' days to go')
    : days === 0 ? 'Goal date is today' : 'Goal date has passed';
}

updateCountdown();
setInterval(updateCountdown, 60000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateCountdown();
});

const miles = [...document.querySelectorAll('[data-chart-view="weekly"] td[data-value]')]
  .map(cell => Number(cell.dataset.value));
const summaries = {
  weeks: String(miles.length),
  mean: (miles.reduce((sum, miles) => sum + miles, 0) / miles.length).toFixed(1) + ' mi',
  peak: Math.max(...miles).toFixed(1) + ' mi',
  zero: String(miles.filter(miles => miles === 0).length),
};
for (const node of document.querySelectorAll('[data-summary]')) {
  node.textContent = summaries[node.dataset.summary];
}
