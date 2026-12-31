(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.NewTabCalendar = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function dateKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function sameDate(first, second) {
    return dateKey(first) === dateKey(second);
  }

  function shiftMonth(date, amount) {
    return new Date(date.getFullYear(), date.getMonth() + amount, 1, 12);
  }

  function getCalendarDays(viewDate, today) {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstOfMonth = new Date(year, month, 1, 12);
    // Monday is the first day of the week in this calendar.
    const mondayOffset = (firstOfMonth.getDay() + 6) % 7;
    const start = new Date(year, month, 1 - mondayOffset, 12);
    const currentDay = today || new Date();

    return Array.from({ length: 42 }, (_value, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return {
        date,
        key: dateKey(date),
        inMonth: date.getMonth() === month,
        isToday: sameDate(date, currentDay)
      };
    });
  }

  return {
    dateKey,
    sameDate,
    shiftMonth,
    getCalendarDays
  };
});
