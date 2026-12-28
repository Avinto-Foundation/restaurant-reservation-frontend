import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { ApiError, toApiError } from '../api/errors'
import { PICTURE_TYPES, pictureProblem } from '../api/pictures'
import { restaurantsApi, type RestaurantInput } from '../api/restaurants'
import type { ManagedRestaurant } from '../api/types'
import { Button, ButtonLink } from '../components/Button'
import { Chip } from '../components/Chip'
import { Field } from '../components/Field'
import { FormAlert } from '../components/FormAlert'
import { MessagePage } from '../components/MessagePage'
import { PageShell } from '../components/PageShell'
import { RestaurantCard } from '../components/RestaurantCard'
import { useFocusFirstError } from './useFocusFirstError'
import './forms.css'
import './RestaurantSetupPage.css'

function startValues(restaurant: ManagedRestaurant | null): RestaurantInput {
  return {
    name: restaurant?.name ?? '',
    description: restaurant?.description ?? '',
    city: restaurant?.city ?? '',
    address: restaurant?.address ?? '',
    cuisine: restaurant?.cuisine ?? '',
    primary_color: restaurant?.primary_color ?? '#f4a9be',
    secondary_color: restaurant?.secondary_color ?? '#7fa35a',
    is_published: restaurant?.is_published ?? false,
    logo: null,
  }
}

function RestaurantForm({ initial }: { initial: ManagedRestaurant | null }) {
  const [saved, setSaved] = useState(initial)
  const [values, setValues] = useState(() => startValues(initial))
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  // A new key gives an empty file input after saving.
  const [fileKey, setFileKey] = useState(0)
  const formRef = useFocusFirstError(error)

  // Free the memory of an old preview picture.
  useEffect(() => {
    if (!logoPreview) return
    return () => URL.revokeObjectURL(logoPreview)
  }, [logoPreview])

  function change<K extends keyof RestaurantInput>(name: K, value: RestaurantInput[K]) {
    setValues((old) => ({ ...old, [name]: value }))
    setMessage('')
  }

  function chooseLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    const problem = file ? pictureProblem(file) : ''
    setError(problem ? new ApiError(0, 'Please check the marked fields.', { logo: problem }) : null)
    if (problem) event.target.value = ''
    const accepted = problem ? null : file
    change('logo', accepted)
    setLogoPreview(accepted && URL.createObjectURL(accepted))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    setMessage('')
    try {
      const answer = saved
        ? await restaurantsApi.update(values)
        : await restaurantsApi.create(values)
      setSaved(answer)
      setValues(startValues(answer))
      setLogoPreview(null)
      setFileKey((key) => key + 1)
      setMessage(
        answer.is_published
          ? 'Saved. Guests can see your restaurant on the home page.'
          : 'Saved. Your restaurant is still hidden from guests.',
      )
    } catch (caught) {
      setError(toApiError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="setup">
      <form className="form" onSubmit={submit} ref={formRef}>
        <div className="setup-title">
          <h1>{saved ? 'Your restaurant' : 'Set up your restaurant'}</h1>
          {saved && (
            <Chip tone={saved.is_published ? 'sage' : 'butter'}>
              {saved.is_published ? 'Guests can see it' : 'Hidden from guests'}
            </Chip>
          )}
        </div>

        <Field
          label="Restaurant name"
          required
          maxLength={100}
          value={values.name}
          onChange={(e) => change('name', e.target.value)}
          error={error?.fields.name}
        />
        <Field
          label="Description (optional)"
          multiline
          maxLength={2000}
          hint="What do you cook, and what is it like to sit there?"
          value={values.description}
          onChange={(e) => change('description', e.target.value)}
          error={error?.fields.description}
        />
        <div className="setup-place">
          <Field
            label="City (optional)"
            maxLength={100}
            hint="Guests can search by city."
            value={values.city}
            onChange={(e) => change('city', e.target.value)}
            error={error?.fields.city}
          />
          <Field
            label="Address (optional)"
            maxLength={255}
            hint="Street or area, without the city."
            value={values.address}
            onChange={(e) => change('address', e.target.value)}
            error={error?.fields.address}
          />
        </div>
        <Field
          label="Cuisine (optional)"
          maxLength={100}
          hint="For example Newari, or Bakery and coffee."
          value={values.cuisine}
          onChange={(e) => change('cuisine', e.target.value)}
          error={error?.fields.cuisine}
        />
        <Field
          key={fileKey}
          label={saved?.logo ? 'Change logo (optional)' : 'Logo (optional)'}
          type="file"
          accept={PICTURE_TYPES.join(',')}
          hint="JPG, PNG or WebP, up to 5 MB."
          onChange={chooseLogo}
          error={error?.fields.logo}
        />
        <div className="setup-colors">
          <Field
            label="Main colour"
            type="color"
            hint={`Walls, ${values.primary_color}`}
            value={values.primary_color}
            onChange={(e) => change('primary_color', e.target.value)}
            error={error?.fields.primary_color}
          />
          <Field
            label="Second colour"
            type="color"
            hint={`Awning, ${values.secondary_color}`}
            value={values.secondary_color}
            onChange={(e) => change('secondary_color', e.target.value)}
            error={error?.fields.secondary_color}
          />
        </div>

        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={values.is_published}
            onChange={(e) => change('is_published', e.target.checked)}
            aria-describedby="publish-hint"
          />
          <span className="switch-track" aria-hidden="true" />
          <span>
            <strong>Show my restaurant to guests</strong>
            <span id="publish-hint" className="small muted">
              Puts it on the home page after you save. You can turn this off again. Your
              floor plan stays hidden until you publish the layout.
            </span>
          </span>
        </label>

        {error && <FormAlert tone="error">{error.message}</FormAlert>}
        {message && <FormAlert tone="success">{message}</FormAlert>}
        <Button type="submit" size="large" busy={busy}>
          {busy ? 'Saving…' : saved ? 'Save changes' : 'Create restaurant'}
        </Button>
        {saved && (
          <ButtonLink to="/manage/layout" variant="light" size="large">
            {saved.layout_status === 'published' ? 'See your floor plan' : 'Build your floor plan'}
          </ButtonLink>
        )}
      </form>

      <section className="setup-preview" aria-label="Live preview">
        <p className="setup-preview-title">What guests will see</p>
        <RestaurantCard
          restaurant={{
            ...values,
            name: values.name || 'Your restaurant',
            logo: logoPreview ?? saved?.logo ?? null,
          }}
        />
      </section>
    </div>
  )
}

export function RestaurantSetupPage() {
  // undefined: still loading. null: the manager has no restaurant yet.
  const [restaurant, setRestaurant] = useState<ManagedRestaurant | null>()
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(1)

  useEffect(() => {
    const controller = new AbortController()
    restaurantsApi
      .mine(controller.signal)
      .then(setRestaurant)
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setError(toApiError(caught))
      })
    return () => controller.abort()
  }, [attempt])

  if (error) {
    return (
      <MessagePage title="We could not load your restaurant" text={error.message} sticker="booked">
        <Button
          onClick={() => {
            setError(null)
            setAttempt((n) => n + 1)
          }}
        >
          Try again
        </Button>
      </MessagePage>
    )
  }
  if (restaurant === undefined) {
    return <MessagePage title="One moment" text="Loading your restaurant." sticker="held" />
  }
  return (
    <PageShell title="Your restaurant" width="wide">
      <RestaurantForm initial={restaurant} />
    </PageShell>
  )
}
