/** A JSON value of an app: its state or one of its actions. */
export type AppJson =
  null | boolean | number | string | readonly AppJson[] | { readonly [key: string]: AppJson };
