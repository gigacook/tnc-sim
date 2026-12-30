/** The width a row of tiles needs for its longest text, so that all stand in one row or all under each other. Shared by <Choice> and the static pages. */
export const choiceWidth = (texts: readonly string[]): string => `${texts.length * (Math.max(...texts.map((t) => t.length)) * 8 + 46)}px`;
