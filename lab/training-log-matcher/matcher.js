import { matchTraining } from './logic.js';

const form = document.getElementById('matcher-form');
const feedback = document.getElementById('feedback');
const error = document.getElementById('input-error');
const results = document.getElementById('results');
let revision = 0;

function inputs() {
  const data = new FormData(form);
  const activities = [...form.querySelectorAll('[data-activity]')].map(record => {
    const index = record.querySelector('input').name.split('-').pop();
    return {
      started: data.get('start-' + index), type: data.get('type-' + index),
      miles: Number(data.get('miles-' + index)), elapsed: Number(data.get('elapsed-' + index)),
    };
  });
  const plans = [...form.querySelectorAll('[data-plan]')].map((record, index) => ({
    date: data.get('date-' + index), miles: Number(data.get('planned-' + index)), done: data.get('done-' + index),
  }));
  return { activities, plans, raceDate: data.get('race-date') };
}

function resultCard(title, reason) {
  const card = document.createElement('div');
  card.className = 'lab-result';
  const heading = document.createElement('h4');
  heading.textContent = title;
  const description = document.createElement('p');
  description.textContent = reason;
  card.append(heading, description);
  return card;
}

function run() {
  error.textContent = '';
  try {
    const { activities, plans, raceDate } = inputs();
    const result = matchTraining(activities, plans, raceDate);
    document.getElementById('run-count').textContent = result.training_runs;
    document.getElementById('total-miles').textContent = result.training_miles.toFixed(1);
    document.getElementById('race-miles').textContent = result.race_miles.toFixed(1);
    const cards = result.matches.map(match => resultCard(match.status + ' / ' + match.date,
      match.reason + (match.candidates.length ? ' Candidates: ' + match.candidates.join(', ') + '.' : '')));
    cards.push(resultCard('Unmatched training activities', result.unmatched.length
      ? result.unmatched.join(', ') + ' have no eligible plan candidate.' : 'Every pre-race run is a plan candidate.'));
    cards.push(resultCard('Excluded from training', 'Rides, race-day runs and runs after race day are excluded from training totals.'));
    results.replaceChildren(...cards);
    document.getElementById('result-context').textContent = 'Calculated from the inputs at the last run.';
    feedback.textContent = 'Matching complete. ' + result.possible_overnight_plan_matches.length + ' planned session(s) need overnight review.';
    results.hidden = false;
  } catch (cause) {
    error.textContent = cause.message;
    feedback.textContent = 'Matching could not run. Correct the inputs and try again.';
    document.getElementById('result-context').textContent = 'Previous successful result; inputs did not produce a new result.';
  }
}

form.addEventListener('submit', event => { event.preventDefault(); run(); });
form.addEventListener('input', () => {
  revision++;
  feedback.textContent = 'Inputs changed. Run matching to update the results.';
});
form.addEventListener('invalid', event => {
  const disclosure = event.target.closest('details');
  if (disclosure) disclosure.open = true;
  feedback.textContent = 'Correct the highlighted input and run matching again.';
}, true);
form.addEventListener('reset', () => {
  const resetRevision = ++revision;
  setTimeout(() => {
    if (resetRevision !== revision) return;
    form.querySelectorAll('details').forEach(disclosure => { disclosure.open = false; });
    run();
    feedback.textContent = 'Original synthetic example restored.';
  }, 0);
});
document.getElementById('run').disabled = false;
document.getElementById('reset').disabled = false;
document.getElementById('script-note').hidden = true;
run();
