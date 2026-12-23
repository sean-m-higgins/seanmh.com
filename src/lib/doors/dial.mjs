// Numerals, and PH for the penthouse, drawn for the dial, as centre lines in a 20 x 30 box. They are
// stroked several times to look cut from brass sheet. Shares the door
// letters' habits: low waists, full round bowls, flat ends.
const DIGIT = {
  0: "M10,2C15.4,2 18,7.6 18,15S15.4,28 10,28S2,22.4 2,15S4.6,2 10,2Z",
  1: "M4.5,7.5L11,2.4V28",
  2: "M2.6,9.4A7.5,7.5 0 1 1 16,14L2.8,28H18",
  3: "M3.2,2H16.4L9.4,11.2A8.4,8.4 0 1 1 2.2,23",
  4: "M13.6,28V2.4L2,21.4H18.6",
  5: "M16.8,2H5L4.2,13.2A8.3,8.3 0 1 1 2.2,23.6",
  6: "M13.6,2L4,15.6A8,8 0 1 0 10,11.7A8,8 0 0 0 4,15",
  7: "M2.2,2H17.6L7.6,28",
  8: "M10,2A5.9,5.9 0 1 1 9.99,2ZM10,13.8A7.1,7.1 0 1 1 9.99,13.8Z",
  9: "M6.4,28L16,14.4A8,8 0 1 0 10,18.3A8,8 0 0 0 16,15",
  P: "M3,28V2H9.4A8.2,8.2 0 0 1 9.4,18.4H3",
  H: "M3,2V28M17,2V28M3,17H17",
};

/** Centre-line path and width of a number. */
export function numeral(value) {
  const digits = String(value).split("");
  const w = digits.length * 25 - 5;
  return { w, glyphs: digits.map((d, i) => ({ d: DIGIT[d], x: i * 25 })) };
}

/** What a floor is called: the top one is always the penthouse. */
export const floorName = (floor, floors) => (floor === floors ? "PH" : String(floor));
export const spokenFloor = (floor, floors) => (floor === floors ? "Penthouse" : `Floor ${floor}`);

/** Where the needle points for a floor: 0 is straight up. */
export const angleFor = (floor, floors) => -90 + ((floor - 0.5) * 180) / floors;
