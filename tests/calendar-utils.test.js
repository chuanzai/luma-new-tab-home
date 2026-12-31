const test = require("node:test");
const assert = require("node:assert/strict");
const Calendar = require("../calendar-utils.js");

test("dateKey uses local calendar fields", () => {
  assert.equal(Calendar.dateKey(new Date(2026, 0, 5, 12)), "2026-01-05");
  assert.equal(Calendar.dateKey(new Date(2026, 11, 31, 12)), "2026-12-31");
});

test("calendar always renders six weeks starting on Monday", () => {
  const days = Calendar.getCalendarDays(
    new Date(2026, 0, 1, 12),
    new Date(2026, 0, 15, 12)
  );
  assert.equal(days.length, 42);
  assert.equal(days[0].key, "2025-12-29");
  assert.equal(days[41].key, "2026-02-08");
  assert.equal(days.filter((day) => day.inMonth).length, 31);
  assert.equal(days.find((day) => day.isToday).key, "2026-01-15");
});

test("month navigation handles year boundaries", () => {
  assert.equal(Calendar.dateKey(Calendar.shiftMonth(new Date(2026, 0, 31, 12), 1)), "2026-02-01");
  assert.equal(Calendar.dateKey(Calendar.shiftMonth(new Date(2026, 11, 1, 12), 1)), "2027-01-01");
  assert.equal(Calendar.dateKey(Calendar.shiftMonth(new Date(2026, 0, 1, 12), -1)), "2025-12-01");
});

test("sameDate compares days rather than timestamps", () => {
  assert.equal(Calendar.sameDate(new Date(2026, 4, 10, 1), new Date(2026, 4, 10, 23)), true);
  assert.equal(Calendar.sameDate(new Date(2026, 4, 10, 23), new Date(2026, 4, 11, 1)), false);
});
