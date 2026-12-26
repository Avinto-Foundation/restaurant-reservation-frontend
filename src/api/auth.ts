import { request } from './client'
import type { RegisterInput, Tokens, User } from './types'

export const authApi = {
  register: (input: RegisterInput) =>
    request<User>('/auth/register/', { method: 'POST', body: input }),
  login: (email: string, password: string) =>
    request<Tokens>('/auth/login/', {
      method: 'POST',
      body: { email, password },
    }),
  me: (signal?: AbortSignal) =>
    request<User>('/auth/me/', { auth: true, signal }),
}
