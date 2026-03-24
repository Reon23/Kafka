export const colors = {
  softBlue: '#A7C7E7',
  calmGreen: '#B7DFC2',
  mutedTeal: '#8BC4B3',
  lightLilac: '#CAB8E7',
  warmBeige: '#EFE6DD',
  gentleYellow: '#FFF1A6',
  coolGray: '#DEE2E6',
  earthyTan: '#E6D6B8',
  buttonPrimary: '#aee865',
  gradientStart: '#154b97',
  gradientEnd: '#2951b8',
} as const;

export type AppColors = typeof colors;

export const theme = {
  colors,
};

export type Theme = typeof theme;


