import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'healthmate_access_token';

export type TokenStorageOperation = 'save' | 'read' | 'delete';

export class TokenStorageError extends Error {
  readonly operation: TokenStorageOperation;

  constructor(operation: TokenStorageOperation) {
    super(`Unable to ${operation} the access token securely`);
    this.name = 'TokenStorageError';
    this.operation = operation;
  }
}

export const saveToken = async (token: string): Promise<void> => {
  if (!token.trim()) {
    throw new TokenStorageError('save');
  }

  try {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
  } catch {
    throw new TokenStorageError('save');
  }
};

export const getToken = async (): Promise<string | null> => {
  try {
    return await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  } catch {
    throw new TokenStorageError('read');
  }
};

export const deleteToken = async (): Promise<void> => {
  try {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  } catch {
    throw new TokenStorageError('delete');
  }
};
