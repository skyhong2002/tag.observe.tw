/** Counts as readers see them everywhere on the site: 1,965. Same on the server and in every browser. */
export const count = (value: number | null | undefined) => (value == null ? '—' : value.toLocaleString('zh-TW'));
