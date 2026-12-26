import type { Layout } from '../editor/layout'
import { request } from './client'
import type { Floor, FloorLayout, ManagedRestaurant, TablePhoto } from './types'

export type FloorInput = Partial<Pick<Floor, 'name' | 'width' | 'height'>>

const FLOORS = '/manage/floors/'

export const layoutsApi = {
  floors: (signal?: AbortSignal) => request<Floor[]>(FLOORS, { auth: true, signal }),

  addFloor: (input: FloorInput) =>
    request<Floor>(FLOORS, { method: 'POST', body: input, auth: true }),

  updateFloor: (id: number, input: FloorInput) =>
    request<Floor>(`${FLOORS}${id}/`, { method: 'PATCH', body: input, auth: true }),

  deleteFloor: (id: number) =>
    request<null>(`${FLOORS}${id}/`, { method: 'DELETE', auth: true }),

  copyFloor: (id: number) =>
    request<Floor>(`${FLOORS}${id}/duplicate/`, { method: 'POST', auth: true }),

  load: (id: number, signal?: AbortSignal) =>
    request<FloorLayout>(`${FLOORS}${id}/layout/`, { auth: true, signal }),

  /** Sends every field. Anything left out would be deleted or reset. */
  save: (id: number, version: number, { zones, tables, items }: Layout) =>
    request<FloorLayout>(`${FLOORS}${id}/layout/`, {
      method: 'PUT',
      auth: true,
      body: {
        version,
        zones: zones.map(({ id, name, kind, x, y, width, height }) => ({
          id, name, kind, x, y, width, height,
        })),
        // The server works out the zone, and photos have their own address.
        tables: tables.map((t) => ({
          id: t.id,
          number: t.number,
          shape: t.shape,
          min_guests: t.min_guests,
          max_guests: t.max_guests,
          features: t.features,
          is_joinable: t.is_joinable,
          is_premium: t.is_premium,
          deposit: t.deposit,
          x: t.x,
          y: t.y,
          width: t.width,
          height: t.height,
          rotation: t.rotation,
        })),
        items: items.map(({ id, kind, label, x, y, width, height, rotation }) => ({
          id, kind, label, x, y, width, height, rotation,
        })),
      },
    }),

  /** Cannot be undone. */
  publish: () =>
    request<ManagedRestaurant>('/manage/layout/publish/', {
      method: 'POST',
      body: { confirm: true },
      auth: true,
    }),

  addPhoto(tableId: string, image: File) {
    const form = new FormData()
    form.append('image', image)
    return request<TablePhoto>(`/manage/tables/${tableId}/photos/`, {
      method: 'POST',
      body: form,
      auth: true,
    })
  },

  deletePhoto: (tableId: string, photoId: number) =>
    request<null>(`/manage/tables/${tableId}/photos/${photoId}/`, {
      method: 'DELETE',
      auth: true,
    }),
}
