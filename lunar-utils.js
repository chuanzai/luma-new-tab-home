(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.LunarUtils = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Compact lunar data for 1900–2100. See THIRD_PARTY_NOTICES.md for sources.
  const LUNAR_INFO = [
    19416, 19168, 42352, 21717, 53856, 55632, 91476, 22176, 39632, 21970,
    19168, 42422, 42192, 53840, 119381, 46400, 54944, 44450, 38320, 84343,
    18800, 42160, 46261, 27216, 27968, 109396, 11104, 38256, 21234, 18800,
    25958, 54432, 59984, 28309, 23248, 11104, 100067, 37600, 116951, 51536,
    54432, 120998, 46416, 22176, 107956, 9680, 37584, 53938, 43344, 46423,
    27808, 46416, 86869, 19872, 42416, 83315, 21168, 43432, 59728, 27296,
    44710, 43856, 19296, 43748, 42352, 21088, 62051, 55632, 23383, 22176,
    38608, 19925, 19152, 42192, 54484, 53840, 54616, 46400, 46496, 103846,
    38320, 18864, 43380, 42160, 45690, 27216, 27968, 44870, 43872, 38256,
    19189, 18800, 25776, 29859, 59984, 27480, 21952, 43872, 38613, 37600,
    51552, 55636, 54432, 55888, 30034, 22176, 43959, 9680, 37584, 51893,
    43344, 46240, 47780, 44368, 21977, 19360, 42416, 86390, 21168, 43312,
    31060, 27296, 44368, 23378, 19296, 42726, 42208, 53856, 60005, 54576,
    23200, 30371, 38608, 19195, 19152, 42192, 118966, 53840, 54560, 56645,
    46496, 22224, 21938, 18864, 42359, 42160, 43600, 111189, 27936, 44448,
    84835, 37744, 18936, 18800, 25776, 92326, 59984, 27424, 108228, 43744,
    41696, 53987, 51552, 54615, 54432, 55888, 23893, 22176, 42704, 21972,
    21200, 43448, 43344, 46240, 46758, 44368, 21920, 43940, 42416, 21168,
    45683, 26928, 29495, 27296, 44368, 84821, 19296, 42352, 21732, 53600,
    59752, 54560, 55968, 92838, 22224, 19168, 43476, 41680, 53584, 62034,
    54560
  ];
  // One digit per year from 1900 through 2100: the April day of Qingming.
  const QINGMING_DAYS = "556655665566555655565556555655565556555655565555555555555555555555555555555545554555455545554555455545554555445544554455445544554455445544554445444544454445444544454445444544444444444444444444444444445";
  const MONTH_NAMES = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
  const DAY_NAMES = [
    "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"
  ];
  const SOLAR_FESTIVALS = {
    "01-01": "元旦",
    "05-01": "劳动节",
    "10-01": "国庆节"
  };
  const LUNAR_FESTIVALS = {
    "1-1": "春节",
    "1-15": "元宵节",
    "5-5": "端午节",
    "7-7": "七夕",
    "8-15": "中秋节",
    "9-9": "重阳节",
    "12-8": "腊八节"
  };

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function dateNumber(year, month, day) {
    return year * 10000 + month * 100 + day;
  }

  function makeRange(year, name, startMonth, startDay, endMonth, endDay) {
    return {
      name,
      start: dateNumber(year, startMonth, startDay),
      end: dateNumber(year, endMonth, endDay)
    };
  }

  // Official holiday ranges published by the State Council for 2026 and 2027.
  const OFFICIAL_HOLIDAY_RANGES = [
    makeRange(2026, "元旦假期", 1, 1, 1, 3),
    makeRange(2026, "春节假期", 2, 15, 2, 23),
    makeRange(2026, "清明节假期", 4, 4, 4, 6),
    makeRange(2026, "劳动节假期", 5, 1, 5, 5),
    makeRange(2026, "端午节假期", 6, 19, 6, 21),
    makeRange(2026, "中秋节假期", 9, 25, 9, 27),
    makeRange(2026, "国庆节假期", 10, 1, 10, 7),
    makeRange(2027, "元旦假期", 1, 1, 1, 3),
    makeRange(2027, "春节假期", 2, 5, 2, 13),
    makeRange(2027, "清明节假期", 4, 3, 4, 5),
    makeRange(2027, "劳动节假期", 5, 1, 5, 5),
    makeRange(2027, "端午节假期", 6, 9, 6, 9),
    makeRange(2027, "中秋节假期", 9, 15, 9, 15),
    makeRange(2027, "国庆节假期", 10, 1, 10, 7)
  ];

  function getLeapMonth(year) {
    return LUNAR_INFO[year - 1900] & 0xf;
  }

  function getLeapDays(year) {
    if (!getLeapMonth(year)) return 0;
    return LUNAR_INFO[year - 1900] & 0x10000 ? 30 : 29;
  }

  function getMonthDays(year, month) {
    return LUNAR_INFO[year - 1900] & (0x10000 >> month) ? 30 : 29;
  }

  function getYearDays(year) {
    const info = LUNAR_INFO[year - 1900];
    let days = 348;
    for (let mask = 0x8000; mask > 0x8; mask >>= 1) {
      if (info & mask) days += 1;
    }
    return days + getLeapDays(year);
  }

  function fromSolar(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    const solarYear = date.getFullYear();
    if (solarYear < 1900 || solarYear > 2100) return null;

    let offset = Math.round(
      (Date.UTC(solarYear, date.getMonth(), date.getDate()) - Date.UTC(1900, 0, 31)) / 86400000
    );
    if (offset < 0) return null;

    let year = 1900;
    while (year <= 2100) {
      const days = getYearDays(year);
      if (offset < days) break;
      offset -= days;
      year += 1;
    }
    if (year > 2100) return null;

    const leapMonth = getLeapMonth(year);
    const months = [];
    for (let month = 1; month <= 12; month += 1) {
      months.push({ month, isLeap: false, days: getMonthDays(year, month) });
      if (leapMonth === month) {
        months.push({ month, isLeap: true, days: getLeapDays(year) });
      }
    }

    for (const entry of months) {
      if (offset < entry.days) {
        return {
          year,
          month: entry.month,
          day: offset + 1,
          isLeap: entry.isLeap,
          text: `${entry.isLeap ? "闰" : ""}${MONTH_NAMES[entry.month - 1]}月${DAY_NAMES[offset]}`
        };
      }
      offset -= entry.days;
    }
    return null;
  }

  function isNewYearsEve(date, lunar) {
    if (!lunar || lunar.isLeap || lunar.month !== 12) return false;
    const nextDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 12);
    const nextLunar = fromSolar(nextDate);
    return Boolean(nextLunar && !nextLunar.isLeap && nextLunar.month === 1 && nextLunar.day === 1);
  }

  function getFestivalNames(date, lunar) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const festivals = [];
    const solarKey = `${pad(month)}-${pad(day)}`;
    if (SOLAR_FESTIVALS[solarKey]) festivals.push(SOLAR_FESTIVALS[solarKey]);

    if (lunar && !lunar.isLeap) {
      const lunarKey = `${lunar.month}-${lunar.day}`;
      if (LUNAR_FESTIVALS[lunarKey]) festivals.push(LUNAR_FESTIVALS[lunarKey]);
    }

    const qingmingDay = Number(QINGMING_DAYS[year - 1900]);
    if (month === 4 && day === qingmingDay) festivals.push("清明节");
    if (isNewYearsEve(date, lunar)) festivals.push("除夕");
    return festivals;
  }

  function getDayInfo(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      return { lunar: "", festivals: [], holiday: "", holidays: [] };
    }

    const lunar = fromSolar(date);
    const festivals = getFestivalNames(date, lunar);
    const current = dateNumber(date.getFullYear(), date.getMonth() + 1, date.getDate());
    const official = OFFICIAL_HOLIDAY_RANGES.find((range) => current >= range.start && current <= range.end);
    const holidays = [...festivals];
    if (official && !holidays.includes(official.name)) holidays.push(official.name);

    return {
      lunar: lunar ? lunar.text : "",
      festivals,
      holiday: festivals[0] || (official ? official.name : ""),
      holidays
    };
  }

  return {
    fromSolar,
    getDayInfo,
    getFestivalNames
  };
});
