import type { SpeakerId } from '../content/speakers';
export const color = {
  bg: '#10201f', surface: '#1a302e', raised: '#24403d', line: '#3a5a55', text: '#f5f0e3', sub: '#b4c4bd',
  sound: '#f3a85c', soundInk: '#2a1a08', good: '#86d6a8', bad: '#f58d7c', dim: 'rgba(8,16,16,0.82)',
};
export const wear: Record<SpeakerId, string> = {
  red: '#e2584e', green: '#5cb06c', blue: '#5b9ddb', yellow: '#edc54a', staffF: '#e9eef0', staffM: '#c5d0d6', child: '#f0914d', grandma: '#b894c9', grandpa: '#a8896a',
};
export const space = (n: number) => n * 4;
