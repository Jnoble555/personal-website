// Calendar strings deliberately retain local clock time, matching Python's naive datetime input.
export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function nextDay(value) {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function matchTraining(activities, plans, raceDate) {
  if (!validDate(raceDate)) throw new Error('Enter a valid race date.');
  for (const [index, activity] of activities.entries()) {
    const [date, time] = activity.started.split('T');
    if (!validDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
      || !['Run', 'Ride'].includes(activity.type)
      || !Number.isFinite(activity.miles) || activity.miles <= 0 || activity.miles > 1000
      || !Number.isFinite(activity.elapsed) || activity.elapsed <= 0 || activity.elapsed > 100000) {
      throw new Error('Check the date, time and positive measurements for activity ' + (index + 1) + '.');
    }
  }
  for (const [index, plan] of plans.entries()) {
    if (!validDate(plan.date) || !Number.isFinite(plan.miles) || plan.miles <= 0 || plan.miles > 1000
      || !['yes', 'no'].includes(plan.done)) throw new Error('Check planned session ' + (index + 1) + '.');
  }
  const runs = activities.filter(activity => activity.type === 'Run');
  const training = runs.filter(run => run.started.slice(0, 10) < raceDate);
  const race = runs.filter(run => run.started.slice(0, 10) === raceDate);
  if (!race.length) throw new Error('No run found on the selected race date. Adjust the race date or a run date.');
  const used = new Set();
  const matches = plans.map(plan => {
    if (plan.done !== 'yes') return { date: plan.date, status: 'Unmatched', reason: 'Plan is not marked done.', candidates: [] };
    const sameDate = runs.filter(run => run.started.slice(0, 10) === plan.date);
    const overnight = runs.filter(run => run.started.slice(0, 10) === nextDay(plan.date) && Number(run.started.slice(11, 13)) < 4);
    const candidates = sameDate.length ? sameDate : overnight;
    candidates.forEach(run => used.add(run));
    return {
      date: plan.date,
      status: sameDate.length ? 'Matched' : overnight.length ? 'Uncertain' : 'Unmatched',
      reason: sameDate.length ? 'Run exists on the planned date; mileage similarity is not checked.'
        : overnight.length ? 'Next-day run before 04:00; confirm the intended plan date.'
          : 'No same-date run or next-day run before 04:00.',
      candidates: candidates.map(run => run.started),
    };
  });
  return {
    training_runs: training.length,
    training_miles: Number(training.reduce((sum, run) => sum + run.miles, 0).toFixed(1)),
    race_miles: Number(Math.max(...race.map(run => run.miles)).toFixed(1)),
    possible_overnight_plan_matches: matches.filter(match => match.status === 'Uncertain').map(match => match.date),
    matches,
    unmatched: training.filter(run => !used.has(run)).map(run => run.started),
  };
}
