/** Explicit loading state. Removes the "empty array or still loading?" ambiguity. */
export type RemoteData<T> =
  | { readonly state: 'loading' }
  | { readonly state: 'loaded'; readonly value: T }
  | { readonly state: 'failed'; readonly message: string };

export const loading = <T>(): RemoteData<T> => ({ state: 'loading' });
export const loaded = <T>(value: T): RemoteData<T> => ({ state: 'loaded', value });
export const failed = <T>(message: string): RemoteData<T> => ({ state: 'failed', message });
