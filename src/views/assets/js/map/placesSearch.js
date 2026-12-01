import metaphone from "metaphonebr";

export function searchPlaces(entries, query) {
  if (!query) {
    return entries;
  }

  // Step 1: the text exactly as typed, which is the search that already existed
  const typed = query.toLowerCase();
  const exact = entries.filter((entry) => entry.toLowerCase().includes(typed));

  if (exact.length > 0) {
    return exact;
  }

  // Step 2: the same substring, ignoring accents and case on both sides
  const folded = fold(query);
  const unaccented = entries.filter((entry) => fold(entry).includes(folded));

  if (unaccented.length > 0) {
    return unaccented;
  }

  // Step 3: nothing matched as text, so compare the sound instead of letters
  return bySound(entries, query);
}

const bySound = (entries, query) => {
  const words = wordsOf(streetOf(query));

  // With no letter and no digit there is nothing to encode
  if (words.length === 0) {
    return [];
  }

  const codes = words.map((word) => metaphone(word));
  const finished = codes.slice(0, -1);
  const lastCode = codes[codes.length - 1];
  const lastWord = words[words.length - 1];

  // The last word may still be half typed, so it can also match against the
  // prefixes, as long as it already says something: a short word, or a code
  // with two characters. Without this the list goes empty for several
  // keystrokes in the middle of a name
  const byStart = lastWord.length <= 3 || lastCode.length >= 2;

  const matched = entries.filter((entry) => {
    const { wordCodes, prefixCodes } = codesOf(entry);
    const hasCode = (code) =>
      wordCodes.some((other) => soundsLike(code, other));

    if (!finished.every(hasCode)) {
      return false;
    }

    if (hasCode(lastCode)) {
      return true;
    }

    return byStart && prefixCodes.has(lastCode);
  });

  // A match on the first words comes first. The * 100 makes the number of
  // words the tiebreaker, so the shorter name wins
  const rank = (entry) => {
    const { wordCodes } = codesOf(entry);
    const sum = codes.reduce((total, code) => {
      const idx = wordCodes.findIndex((other) => soundsLike(code, other));
      return total + (idx < 0 ? wordCodes.length : idx);
    }, 0);

    return sum * 100 + wordCodes.length;
  };

  return matched.sort((a, b) => rank(a) - rank(b));
};

// NFD splits the letter from its accent, and then the accent is a plain
// character that can be removed
const fold = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Each entry is "name, number, year" and only the name matters here
const streetOf = (entry) => entry.split(",", 1)[0];

// After the fold the text is lowercase with no accents, so letters and
// digits are enough
const wordsOf = (street) => fold(street).match(/[a-z0-9]+/g) || [];

const soundsLike = (code, other) => {
  if (code === other) {
    return true;
  }

  // On a short code one character is half the word, so the tolerance only
  // applies from 4 characters up
  if (code.length < 4 || other.length < 4) {
    return false;
  }

  return withinOneEdit(code, other);
};

const withinOneEdit = (a, b) => {
  if (a.length === b.length) {
    return [...a].filter((char, idx) => char !== b[idx]).length <= 1;
  }

  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];

  if (longer.length - shorter.length > 1) {
    return false;
  }

  // Removing one character from the longer one must give exactly the shorter
  return [...longer].some(
    (_, idx) => longer.slice(0, idx) + longer.slice(idx + 1) === shorter,
  );
};

const prefixCodesOf = (word) =>
  [...word].map((_, idx) => metaphone(word.slice(0, idx + 1)));

const cache = new Map();

const codesOf = (entry) => {
  const street = streetOf(entry);

  if (!cache.has(street)) {
    const words = wordsOf(street);
    cache.set(street, {
      wordCodes: words.map((word) => metaphone(word)),
      prefixCodes: new Set(words.flatMap((word) => prefixCodesOf(word))),
    });
  }

  return cache.get(street);
};
