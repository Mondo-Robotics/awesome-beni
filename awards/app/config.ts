// Public OAuth metadata. No client secret or GitHub token belongs in this bundle.
export const clientId = 'Ov23liQDUIG8h11Pdxp6';
export const site = 'https://mondo-robotics.github.io/awesome-beni/awards/2026/';
export const round = 'abas-2026-official';

// The first instant of 2027 in UTC-12 (the end of Dec 31 Anywhere on Earth).
export const closesAt = '2027-01-01T12:00:00.000Z';
export const deadline = Date.parse(closesAt);
export const isClosed = (now: number) => now >= deadline;
