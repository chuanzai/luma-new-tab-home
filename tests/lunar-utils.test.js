const test = require("node:test");
const assert = require("node:assert/strict");
const Lunar = require("../lunar-utils.js");

function date(year, month, day) {
  return new Date(year, month - 1, day, 12);
}

test("converts solar dates to lunar dates including leap months", () => {
  assert.deepEqual(Lunar.fromSolar(date(2026, 2, 17)), {
    year: 2026,
    month: 1,
    day: 1,
    isLeap: false,
    text: "正月初一"
  });
  assert.deepEqual(Lunar.fromSolar(date(2025, 7, 25)), {
    year: 2025,
    month: 6,
    day: 1,
    isLeap: true,
    text: "闰六月初一"
  });
  assert.equal(Lunar.fromSolar(date(2026, 12, 31)).text, "冬月廿三");
  assert.equal(Lunar.fromSolar(date(1899, 12, 31)), null);
});

test("identifies new year's eve and major lunar festivals", () => {
  const eve = Lunar.getDayInfo(date(2027, 2, 5));
  assert.equal(eve.lunar, "腊月廿九");
  assert.ok(eve.festivals.includes("除夕"));
  assert.equal(Lunar.getDayInfo(date(2027, 2, 6)).holiday, "春节");
  assert.equal(Lunar.getDayInfo(date(2027, 6, 9)).holiday, "端午节");
  assert.equal(Lunar.getDayInfo(date(2027, 9, 15)).holiday, "中秋节");
});

test("marks official holiday ranges and Qingming dates", () => {
  const cases = [
    [2026, 2, 15, "春节假期"],
    [2026, 2, 17, "春节"],
    [2027, 4, 4, "清明节假期"],
    [2027, 4, 5, "清明节"],
    [2027, 5, 2, "劳动节假期"],
    [2027, 6, 9, "端午节"],
    [2027, 9, 15, "中秋节"],
    [2027, 10, 2, "国庆节假期"],
    [2028, 4, 4, "清明节"]
  ];
  for (const [year, month, day, expected] of cases) {
    assert.equal(Lunar.getDayInfo(date(year, month, day)).holiday, expected, `${year}-${month}-${day}`);
  }
});

test("keeps fixed holidays available outside the lunar data range", () => {
  const info = Lunar.getDayInfo(date(2101, 1, 1));
  assert.equal(info.lunar, "");
  assert.equal(info.holiday, "元旦");
  assert.deepEqual(info.festivals, ["元旦"]);
});
