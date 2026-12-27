export const placeHref = (key: string) => `/places/${key}`;

/** The page with every figure of a town. */
export const placeFiguresHref = (key: string) => `${placeHref(key)}/figures`;
