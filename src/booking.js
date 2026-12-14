// Business rules shared by the form and the unit tests.
export const rates = { weekday: 230, weekend: 280, discount: 15 };
export const extras = { '': 0, 'Баня': 150, 'Купель': 150, 'Баня и купель': 250 };

function calendarDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

export function estimateStay(checkin, checkout, service = '') {
  const start = calendarDay(checkin);
  const end = calendarDay(checkout);
  if (!start || !end || end <= start || !Object.hasOwn(extras, service)) return null;

  // ISO calendar dates in UTC avoid daylight-saving shifts. Departure is not charged.
  const nights = (end - start) / 86400000;
  let weekend = Math.floor(nights / 7) * 3;
  for (let offset = 0; offset < nights % 7; offset++) {
    const day = (start.getUTCDay() + offset) % 7;
    if (day === 0 || day >= 5) weekend++;
  }
  const weekdays = nights - weekend;
  const rent = weekdays * rates.weekday + weekend * rates.weekend;
  const discount = nights >= 2 ? rates.discount : 0;
  const extra = extras[service];
  const total = rent * (100 - discount) / 100 + extra;
  return { nights, weekdays, weekend, discount, extra, total };
}

export function validGuestCount(adults, children) {
  return Number.isInteger(adults) && Number.isInteger(children)
    && adults >= 1 && children >= 0 && adults + children <= 8;
}

export const plural = (number, forms) => {
  const mod100 = number % 100;
  const mod10 = number % 10;
  if (mod100 >= 11 && mod100 <= 14) return forms[2];
  if (mod10 === 1) return forms[0];
  if (mod10 >= 2 && mod10 <= 4) return forms[1];
  return forms[2];
};
export const formatAge = age => Number(age) === 0 ? 'до 1 года' : `${age} ${plural(Number(age), ['год', 'года', 'лет'])}`;
