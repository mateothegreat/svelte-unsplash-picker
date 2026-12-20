export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Parses a JSON body, returning `null` when it is empty or malformed.
 */
export const readJson = async (body: Body): Promise<unknown> => {
  try {
    return await body.json();
  } catch {
    return null;
  }
};
